import { useEffect, useLayoutEffect, useMemo, type RefObject } from 'react'
import {
  Box3, DataTexture, Frustum, LinearFilter, LinearMipmapLinearFilter, Matrix4, RepeatWrapping,
  ShapeGeometry, UniformsLib, Vector3, type Group, type ShaderMaterial,
} from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { viewerSite } from '../lib/viewer-site'
import { siteRandom } from '../lib/site-trees'
import type { SolarPosition } from '@t3-designer/scene-model/solar'
import { polygonShape } from './site-geometry'

const level = -1.65
const shader = {
  name: 'Odet',
  uniforms: {
    ...UniformsLib.fog, tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null },
    field: { value: null }, daylight: { value: 1 }, sunDirection: { value: new Vector3() },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 world;
    #include <fog_pars_vertex>
    void main() {
      world = (modelMatrix * vec4(position, 1.)).xyz;
      projected = textureMatrix * vec4(position, 1.);
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D field, tDiffuse;
    uniform vec3 sunDirection;
    uniform float daylight;
    varying vec4 projected;
    varying vec3 world;
    #include <fog_pars_fragment>
    void main() {
      // Filter the small waves in world space. Keep the surface still when
      // idle and let orbit, daylight and the actual reflected scene drive it.
      vec2 p = mat2(.88, -.47, .47, .88) * world.xz;
      vec2 ripple = texture2D(field, p / vec2(49., 19.)).rg - .5;
      ripple += .68 * (texture2D(field, p / vec2(14., 6.)).gr - .5);
      ripple += .35 * (texture2D(field, p / vec2(5., 3.)).rg - .5);
      vec3 eye = normalize(cameraPosition - world);
      vec3 normal = normalize(vec3(ripple.x * .15, 1., ripple.y * .21));
      float fresnel = pow(1. - clamp(dot(eye, normal), 0., 1.), 4.);
      vec2 uv = projected.xy / projected.w;
      vec3 image = texture2D(tDiffuse, clamp(uv + ripple * vec2(.016, .038), .002, .998)).rgb;
      vec3 base = mix(vec3(.006, .021, .039), vec3(.027, .090, .080), daylight);
      float glitter = pow(max(dot(reflect(-eye, normal), sunDirection), 0.), 280.);
      vec3 water = mix(base * (1. + ripple.y * .35), image, .18 + .67 * fresnel);
      water += vec3(2., 1.65, 1.2) * glitter * daylight;
      gl_FragColor = vec4(water, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `,
}

function riverSurface(foreground: RefObject<Group | null>) {
  const geometry = new ShapeGeometry(polygonShape(viewerSite.channel, viewerSite.islands))
  const mirror = new Reflector(geometry, { textureWidth: 640, textureHeight: 384, multisample: 0, shader })
  mirror.rotation.x = -Math.PI / 2
  mirror.position.y = level
  const material = mirror.material as ShaderMaterial
  material.fog = true
  const random = siteRandom(195)
  const field = new DataTexture(Uint8Array.from({ length: 128 * 128 * 4 }, () => random() * 256), 128, 128)
  field.wrapS = field.wrapT = RepeatWrapping
  field.generateMipmaps = true
  field.minFilter = LinearMipmapLinearFilter
  field.magFilter = LinearFilter
  field.needsUpdate = true
  material.uniforms.field.value = field

  // A single bounding sphere for the long channel would render a reflection
  // even when zoomed into the apartment. Cull by reach before the extra pass.
  const reaches: Box3[] = []
  const indices = geometry.getIndex()!, vertices = geometry.getAttribute('position')
  const point = new Vector3()
  for (let i = 0; i < indices.count; i += 3) {
    const bounds = new Box3()
    for (let j = 0; j < 3; j++) {
      const index = indices.getX(i + j)
      bounds.expandByPoint(point.set(vertices.getX(index), level, -vertices.getY(index)))
    }
    reaches.push(bounds)
  }
  const frustum = new Frustum(), matrix = new Matrix4()
  const render = mirror.onBeforeRender
  mirror.onBeforeRender = function (renderer, scene, camera, ...args) {
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    if (scene.overrideMaterial || !reaches.some(box => frustum.intersectsBox(box))) return
    const interior = foreground.current
    const visible = interior?.visible
    if (interior) interior.visible = false
    try { render.call(this, renderer, scene, camera, ...args) }
    finally { if (interior) interior.visible = Boolean(visible) }
  }
  return { mirror, material, field }
}

export function RiverWater({ sun, foreground }: { sun: SolarPosition; foreground: RefObject<Group | null> }) {
  const { mirror, material, field } = useMemo(() => riverSurface(foreground), [foreground])
  useLayoutEffect(() => {
    material.uniforms.sunDirection.value.set(...sun.direction)
    material.uniforms.daylight.value = Math.max(0, Math.min(1, (sun.altitude + 6) / 16))
  }, [material, sun])
  useEffect(() => () => { mirror.geometry.dispose(); mirror.dispose(); field.dispose() }, [mirror, field])
  return <primitive name="odet-water" object={mirror} raycast={() => null} />
}
