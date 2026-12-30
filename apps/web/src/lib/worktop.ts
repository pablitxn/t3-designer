import type { Apartment, Fixture, ProjectSnapshot, SurveyKey } from '@t3-designer/scene-schema'
import type { BufferGeometry } from 'three'

// On the catalog boiler the connectors occupy the first 93 mm. The
// surveyed height and the clearance refer to the painted casing itself.
export const casingScale = .75 / (.75 - .093)
export const casingY = (y: number) => (y - .093) * casingScale

export function boilerBacking(apartment: Apartment) {
  const wall = apartment.walls.find(w => w.id === 'kitchen-return')
  if (!wall) return
  const half = wall.thickness / 2
  return { west: wall.from[0] - half, front: wall.from[0] + half, north: wall.from[1], shoulder: wall.to[1], height: wall.height }
}

// The drainboard can extend over the blind corner. The bowl and tap stay
// over the sink cabinet. Positive local X faces the cooking side.
export function sinkOffset(cabinet: number, width: number, returnLength: number, side: number, boiler: number, gap: number) {
  return (cabinet - width) / 2 + returnLength - side - boiler - gap
}

export type WorktopInset = [width: number, depth: number, offsetMetres?: number]

/** Inset footprint in the unscaled GLB's coordinates. The parent group sizes
 * the cabinet only. The insert keeps its own surveyed span across layouts. */
export function worktopInset(scene: ProjectSnapshot, item: Fixture): WorktopInset | undefined {
  if (!item.dimensions || (item.id !== 'k-sink' && item.id !== 'k-oven')) return
  const survey = scene.editor?.architectures.find(arch => arch.id === scene.editor?.activeArchitectureId)?.survey
  if (!survey) return
  const size = (key: SurveyKey) => {
    for (let i = survey.corrections.length - 1; i >= 0; i--) if (survey.corrections[i].key === key) return survey.corrections[i].cm / 100
    return (survey.inputs[key]?.cm ?? 0) / 100
  }
  const w = item.dimensions[0], d = item.dimensions[2]
  if (item.assetId === 'sink-cabinet') {
    const inset: WorktopInset = [.9 * size('sinkWidth') / w, .6 * size('sinkDepth') / d]
    if (survey.inputs.boilerReturnLength) {
      inset[2] = sinkOffset(w, size('sinkWidth'), size('boilerReturnLength'), size('boilerSide'), size('boilerWidth'), size('boilerSinkGap'))
    }
    return inset
  }
  if (item.assetId === 'oven-cooktop') return [.6 * size('cooktopWidth') / w, .6 * size('cooktopDepth') / d]
}

/** The shipped kitchen GLBs merge parts by material. Remap just the bowl,
 * cutout and tap, or the hob and its printed zones, on a private geometry
 * clone. Dimensions correspond to the authored joinery and appliance meshes. */
export function fitInsert(source: BufferGeometry, url: string, material: string, width: number, depth: number, flush = false) {
  const sink = url === '/models/current/sink-cabinet.glb'
  const hob = url === '/models/current/oven-cooktop.glb'
  const finish = material.split(' · ').at(-1)
  if (sink ? !['satin', 'chrome', 'metal', 'stone'].includes(finish ?? '') :
    !hob || !(flush && finish === 'stone') && !['hob', 'burner', 'ink'].includes(finish ?? '')) return
  const geometry = source.clone()
  const position = geometry.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    if (hob && finish === 'stone') {
      // The free-standing oven ends at the glass. Between two flush
      // cabinets the stone continues to the adjacent front and top edges.
      position.setXYZ(i, x, y + Math.max(0, y - .824594) * .010401 / .045005, (z + .3) * .6 / .567089 - .3)
    } else if (hob) {
      // Keep the glass on the stone slab, slightly behind the cabinet centre.
      const centre = -.01443
      position.setXYZ(i, x * width / .579, y + (flush ? .010401 : 0), (z - centre) * depth / .5195 + (flush ? 0 : centre))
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
