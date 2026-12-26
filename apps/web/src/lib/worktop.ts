import type { Fixture, ProjectSnapshot, SurveyKey } from '@t3-designer/scene-schema'
import type { BufferGeometry } from 'three'

/** Inset footprint in the unscaled GLB's coordinates. The parent group sizes
 * the cabinet only. The insert keeps its own surveyed span across layouts. */
export function worktopInset(scene: ProjectSnapshot, item: Fixture): [number, number] | undefined {
  if (!item.dimensions || (item.id !== 'k-sink' && item.id !== 'k-oven')) return
  const survey = scene.editor?.architectures.find(arch => arch.id === scene.editor?.activeArchitectureId)?.survey
  if (!survey) return
  const size = (key: SurveyKey) => {
    for (let i = survey.corrections.length - 1; i >= 0; i--) if (survey.corrections[i].key === key) return survey.corrections[i].cm / 100
    return (survey.inputs[key]?.cm ?? 0) / 100
  }
  const w = item.dimensions[0], d = item.dimensions[2]
  if (item.assetId === 'sink-cabinet') return [.9 * size('sinkWidth') / w, .6 * size('sinkDepth') / d]
  if (item.assetId === 'oven-cooktop') return [.6 * size('cooktopWidth') / w, .6 * size('cooktopDepth') / d]
}

/** The shipped kitchen GLBs merge parts by material. Remap just the bowl,
 * cutout and tap, or the hob and its printed zones, on a private geometry
 * clone. Dimensions correspond to the authored joinery and appliance meshes. */
export function fitInsert(source: BufferGeometry, url: string, material: string, width: number, depth: number) {
  const sink = url === '/models/current/sink-cabinet.glb'
  const hob = url === '/models/current/oven-cooktop.glb'
  const finish = material.split(' · ').at(-1)
  if (sink ? !['satin', 'chrome', 'metal', 'stone'].includes(finish ?? '') :
    !hob || !['hob', 'burner', 'ink'].includes(finish ?? '')) return
  const geometry = source.clone()
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    if (hob) {
      // Keep the glass on the stone slab, slightly behind the cabinet centre.
      const centre = -.01443
      position.setXYZ(i, x * width / .579, y, (z - centre) * depth / .5195 + centre)
    } else {
      // The stone has a fixed outer edge and a separate opening under the bowl.
      if (y < .735 || (finish === 'stone' && (Math.abs(x) > .40 || Math.abs(z) > .21))) continue
      const rim = .207, half = depth / 2
      const zFit = Math.abs(z) <= rim ? z * half / rim :
        Math.sign(z) * (half + (Math.abs(z) - rim) * (.3 - half) / (.3 - rim))
      position.setXYZ(i, x * width / .814, y, zFit)
    }
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}
