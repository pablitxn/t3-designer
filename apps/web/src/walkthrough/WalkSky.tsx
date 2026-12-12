import { BackSide, Color, Vector3 } from 'three'
import type { SolarPosition } from '../lib/solar'

const vertexShader = /* glsl */ `
  varying vec3 direction;
  void main() {
    direction = position;
    vec4 projected = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = projected.xyww;
  }
`
const fragmentShader = /* glsl */ `
  varying vec3 direction;
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 sunDirection;
  uniform vec3 sunlight;
  void main() {
    vec3 ray = normalize(direction);
    float facing = max(0., dot(ray, sunDirection));
    float height = pow(smoothstep(0., .9, ray.y), .29);
    vec3 sky = mix(horizon, zenith, height);
    sky += sunlight * smoothstep(0., .06, ray.y) * (.28 * pow(facing, 8.) + 1.6 * pow(facing, 260.) + 12. * smoothstep(.99998, .999997, facing));
    gl_FragColor = vec4(sky, 1.);
    #include <colorspace_fragment>
  }
`

export function WalkSky({ sun, direction }: { sun: SolarPosition; direction: [number, number, number] }) {
  const day = Math.max(0, Math.min(1, (sun.altitude + 6) / 18))
  const twilight = Math.max(0, 1 - Math.abs(sun.altitude) / 9)
  const horizon = new Color('#18283e').lerp(new Color('#fffaf0'), day)
    .lerp(new Color('#ffc88f'), twilight * .8)
  const zenith = new Color('#091a38').lerp(new Color('#76afea'), day)
  const sunlight = new Color('#ffb87a').lerp(new Color('#fff7e2'), day).multiplyScalar(day)
  return <>
    <fog attach="fog" args={[horizon, 8, 118]} />
    <mesh frustumCulled={false} renderOrder={100} raycast={() => null}>
      <sphereGeometry args={[1, 24, 12]} />
      <shaderMaterial side={BackSide} depthWrite={false} toneMapped={false} vertexShader={vertexShader} fragmentShader={fragmentShader}
        uniforms={{ horizon: { value: horizon }, zenith: { value: zenith }, sunlight: { value: sunlight }, sunDirection: { value: new Vector3(...direction) } }} />
    </mesh>
  </>
}
