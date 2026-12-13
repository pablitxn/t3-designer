import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { BackSide, Color, DataTexture, Fog, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, Vector3 } from 'three'
import { siteRandom } from '../lib/site-trees'
import type { SolarPosition } from '@t3-designer/scene-model/solar'

const vertexShader = /* glsl */ `
  varying vec3 direction;
  void main() {
    direction = position;
    vec4 projected = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.);
    gl_Position = projected.xyww;
  }
`
const fragmentShader = /* glsl */ `
  varying vec3 direction;
  uniform vec3 zenith, horizon, sunDirection, sunlight, haze;
  uniform float day, elevatedView;
  uniform sampler2D field;

  float noiseAt(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    return texture2D(field, (i + f*f*(3.-2.*f) + .5) / 128.).r;
  }

  void main() {
    vec3 ray = normalize(direction);
    float facing = max(0., dot(ray, sunDirection));
    float height = pow(smoothstep(0., .9, ray.y), .29);
    vec3 sky = mix(horizon, zenith, height);
    // View rays meet a horizontal cloud layer. Sample in direction space so
    // orbiting, resizing and changing the solar time do not move the clouds.
    vec2 p = ray.xz * vec2(1.7, 2.8) / max(.065, ray.y + .055);
    float cloud = .49*noiseAt(p) + .26*noiseAt(2.1*p) + .14*noiseAt(4.5*p)
                + .075*noiseAt(9.*p) + .035*noiseAt(18.*p);
    float cover = smoothstep(.49, .72, cloud) * smoothstep(.01, .16, ray.y);
    vec3 vapor = mix(horizon, sunlight, .42) * (1.14 - .45*cloud + .19*facing);
    sky = mix(sky, vapor, cover * .88);
    sky += sunlight * smoothstep(0., .06, ray.y) * (.12 * pow(facing, 8.) +
      (1. - .86*cover) * (.35 * pow(facing, 260.) + .65 * pow(facing, 3200.) +
      12. * smoothstep(.99998, .999997, facing)));

    // Two distant wooded ridges, below the cloud deck. Blend the base into
    // the same haze as the site geometry at the camera's far distance.
    vec2 bearing = ray.xz / max(.001, length(ray.xz));
    float ridge = .022 + .05*noiseAt(bearing*4.) + .011*noiseAt(bearing*26.) + .003*noiseAt(bearing*77.);
    float trees = .006 + .029*noiseAt(bearing*8.+19.) + .005*noiseAt(bearing*140.) + .002*noiseAt(bearing*428.);
    float edge = max(.001, fwidth(ray.y));
    sky = mix(haze * (1.25 + .22*cloud), sky, smoothstep(ridge-2.*edge, ridge+2.*edge, ray.y));
    sky = mix(haze * mix(.88, .75 + .2*cloud, day), sky, smoothstep(trees-edge, trees+edge, ray.y));
    sky = mix(haze, sky, smoothstep(0., .022, ray.y));
    // At neighborhood height the wooded valley extends below the horizontal.
    // Vary the depression of each ridge with its distance from the observer.
    float altitude = elevatedView * cameraPosition.y;
    if (altitude > 40. && ray.y < .025) {
      float distant = smoothstep(ridge - .006, ridge + .006, ray.y + altitude / 715.);
      float treeline = smoothstep(trees - .005, trees + .005, ray.y + altitude / 752.);
      vec3 hill = haze * mix(vec3(.70, .83, .78), vec3(.93, 1., .99), cloud);
      vec3 valley = mix(mix(haze, hill, treeline), mix(haze, horizon, .56), distant);
      float fade = smoothstep(-altitude / 775., -altitude / 915., ray.y) * (1. - smoothstep(-.04, .025, ray.y));
      sky = mix(sky, valley, fade * smoothstep(40., 95., altitude));
    }
    gl_FragColor = vec4(sky, 1.);
    #include <colorspace_fragment>
  }
`

function skyNoise() {
  const random = siteRandom(902)
  const texture = new DataTexture(Uint8Array.from({ length: 128 ** 2 }, () => random() * 256), 128, 128, RedFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  texture.magFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}

/** Shared by tours and orbit views. Rotate the whole sky into the local
 * plan frame so the sun, ridges and cloud field keep their site bearings. */
export function WalkSky({ sun, rotationY = 0, fogRange = 107, elevatedView = false }: { sun: SolarPosition; rotationY?: number; fogRange?: number; elevatedView?: boolean }) {
  const field = useMemo(skyNoise, [])
  useEffect(() => () => field.dispose(), [field])
  const day = Math.max(0, Math.min(1, (sun.altitude + 6) / 19))
  const twilight = Math.max(0, 1 - Math.abs(sun.altitude) / 9)
  const horizon = new Color('#21344d').lerp(new Color('#f4f4ed'), day).lerp(new Color('#ffbb86'), twilight * .8)
  const haze = new Color('#15243b').lerp(new Color('#96afba'), day).lerp(new Color('#b48a7d'), twilight * .5)
  const zenith = new Color('#07152f').lerp(new Color('#2f78bc'), day)
  const sunlight = new Color('#ffab63').lerp(new Color('#fff6de'), day).multiplyScalar(day)
  useFrame(({ scene, camera, controls }) => {
    // Orbit distances vary greatly between a portrait overview and a room.
    // Always keep the focus plane clear. First-person views have no target.
    if (!(scene.fog instanceof Fog)) return
    const distance = controls && 'target' in controls && controls.target instanceof Vector3
      ? camera.position.distanceTo(controls.target) : 0
    scene.fog.near = Math.max(12, distance + 2)
    scene.fog.far = scene.fog.near + fogRange
  })
  return <>
    <fog attach="fog" args={[haze, 12, 119]} />
    <mesh name="site-sky" rotation={[0, -rotationY, 0]} frustumCulled={false} renderOrder={100} raycast={() => null}>
      <sphereGeometry args={[1, 24, 12]} />
      <shaderMaterial side={BackSide} depthWrite={false} toneMapped={false} vertexShader={vertexShader} fragmentShader={fragmentShader}
        uniforms={{ field: { value: field }, day: { value: day }, elevatedView: { value: Number(elevatedView) }, haze: { value: haze }, horizon: { value: horizon },
          zenith: { value: zenith }, sunlight: { value: sunlight }, sunDirection: { value: new Vector3(...sun.direction) } }} />
    </mesh>
  </>
}
