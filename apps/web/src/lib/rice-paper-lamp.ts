import { hmRiceLampUrl, type Asset as LibraryAsset } from '@t3-designer/asset-schema'
import type { Asset, LightSource } from '@t3-designer/scene-schema'
import { Mesh, MeshStandardMaterial, ShaderChunk, Vector3, type Object3D } from 'three'
import { kelvinColor } from './design-lighting.ts'

// One movable point represents the three diffused bulbs within T3's light
// budget. Its preview flux is an illustrative setting.
const previewLumens = 32
export const ricePaperSource: LightSource = { enabled: true, kelvin: 2700, lumens: previewLumens, offset: [0, .612, 0] }

export function riceLampDefaults(asset?: Pick<LibraryAsset, 'kind' | 'source'>) {
  if (asset?.kind !== 'floor-lamp' || asset.source.url !== hmRiceLampUrl) return
  const light = structuredClone(ricePaperSource)
  return { evidence: `H&M HOME · 1277534002 · ${hmRiceLampUrl}`, light }
}

/** A project attachment retains provenance and dimensions after a rename. */
export function isRiceLamp(asset?: Pick<Asset, 'dimensions' | 'evidence' | 'url'>) {
  if (!asset?.url?.startsWith('/api/projects/') || !asset.evidence?.split(/\s+/).includes(hmRiceLampUrl)) return false
  const [width, height, depth] = asset.dimensions
  return width === .369 && height === 1.214 && depth === .369
}

// The point source lights the room. Applying it again to the creases in
// the paper would draw hard stripes over the baked diffusion. Filter just
// this instance's point in view space and keep light from other fixtures.
function diffuseShade(material: MeshStandardMaterial, offset: LightSource['offset']) {
  material.onBeforeCompile = shader => {
    shader.uniforms.lampOffset = { value: new Vector3(...offset) }
    const varying = 'varying vec3 vLampPosition;\n'
    shader.vertexShader = varying + 'uniform vec3 lampOffset;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvLampPosition = (modelViewMatrix * vec4(lampOffset, 1.)).xyz;',
    )
    const lights = ShaderChunk.lights_fragment_begin.replace(
      /getPointLightInfo\s*\(\s*pointLight,\s*geometryPosition,\s*directLight\s*\);/,
      '$&\nif (distance(pointLight.position, vLampPosition) < .001) directLight.color = vec3(0.);',
    )
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <lights_fragment_begin>', lights)
  }
}

/** Adjust a single GLTF instance without changing the cached gallery material.
 * The shade's second UV set carries the three pools of diffused light. */
export function lightRicePaper(model: Object3D, light?: LightSource) {
  if (model.userData.t3FloorLamp !== 'hm-1277534002') return
  const restore: (() => void)[] = []
  const level = light?.enabled && light.lumens > 0 ? Math.min(2, Math.sqrt(light.lumens / previewLumens)) : 0
  if (level) {
    // A pin light would project the internal mast and socket onto the wall.
    // The full paper surface diffuses their shadows in the actual lantern.
    for (const name of ['BlackSteel', 'Binding', 'SwitchAndCable']) {
      const fitting = model.getObjectByName(name)
      if (!fitting?.castShadow) continue
      fitting.castShadow = false
      restore.push(() => { fitting.castShadow = true })
    }
  }
  for (const name of ['RicePaper', 'OpalBulbs']) {
    const node = model.getObjectByName(name)
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) continue
    const original = node.material, cast = node.castShadow
    const material = original.clone()
    // Opaque shadow maps would otherwise trap the source inside the glass.
    node.castShadow = cast && !level
    material.emissiveIntensity = level * (name === 'RicePaper' ? 1.65 : 3)
    if (level && light) {
      material.emissive.set(kelvinColor(light.kelvin))
      if (name === 'RicePaper') diffuseShade(material, light.offset)
    }
    node.material = material
    restore.push(() => {
      node.castShadow = cast
      node.material = original
      material.dispose()
    })
  }
  return () => { for (const reset of restore) reset() }
}
