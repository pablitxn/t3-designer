import { CylinderGeometry, type Group } from 'three'
import { vanityFaceInset } from '../lib/fixture-sizing.ts'
import { ease, hinge, type FixtureRig, type XYZ } from './fixture-rig.ts'

const wood = '#c99f72', white = '#e5e3d9'

function tray(rig: FixtureRig, part: Group, [x, y, front]: XYZ, w: number, h: number, d: number, color: string) {
  const edge = Math.min(.012, h / 5)
  rig.box(part, [x, y, front - d / 2], [w, edge, d], color)
  for (const sign of [-1, 1]) {
    const side = x + sign * (w - edge) / 2
    rig.box(part, [side, y + h / 2, front - d / 2], [edge, h, d], color)
    rig.box(part, [side + sign * edge / 2, y + edge, front - d / 2], [.005, edge, d * .95], '#9b9c9b', .68)
  }
  rig.box(part, [x, y + h / 2, front - d + edge / 2], [w - 2 * edge, h, edge], color)
}

function slide(rig: FixtureRig, part: Group, travel: number, left: number, right: number, low: number, high: number) {
  const front = rig.size[2] / 2
  return rig.action({ id: part.name, kind: 'drawer', extension: [left, low, front, right, high, front + travel],
    sample(t) { part.position.z = travel * ease(t) } }, part)
}

export function hemnes(rig: FixtureRig) {
  const drawer = rig.group('Drawer')
  rig.hitArea([0, .58, .12], [.28, .076, .05])
  // Replace the solid pine insert behind the original painted front and knob.
  rig.split(({ min, max }) => {
    if (min.y < .603 || max.y > .681) return
    if (min.z > .138) return drawer
    if (min.z < 0 && max.z > .135) return 'omit'
  })
  tray(rig, drawer, [0, .61, .139], .28, .064, .246, '#c5905d')
  slide(rig, drawer, .194, -.151, .151, .605, .68)
}

export function micke(rig: FixtureRig) {
  const narrow = rig.group('Small drawer'), wide = rig.group('Desk drawer'), door = rig.group('Desk cupboard')
  rig.split(({ min, max }) => {
    if (min.y > .599 && max.y < .716 && min.z > -.125 && max.x < .491) return max.x < -.19 ? narrow : wide
    if (min.y > .04 && max.y < .59 && min.z > .226 && max.x < -.20) return door
  })
  const a = slide(rig, narrow, .28, -.487, -.211, .599, .715)
  const b = slide(rig, wide, .28, -.171, .488, .599, .715)
  const c = rig.action({ id: door.name, kind: 'cabinet', sample: hinge(door, [-.486, 0, .241], -1.51),
    extension: [-.49, .04, .25, -.211, .582, .52] }, door)
  rig.fallback = p => p.x > -.19 ? b : p.y > .59 ? a : c
}

/** Sides and shelves replace the solid backing of a closed preview. */
export function shell(rig: FixtureRig, [x, low, front]: XYZ, w: number, h: number, d: number, tint: string, shelves: number, thickness = .016) {
  const box = rig.group('Interior')
  const y = low + h / 2, z = front - d / 2, inner = w - thickness * 2
  rig.box(box, [x, y, front - d + thickness / 2], [inner, h, thickness], tint)
  for (const side of [-1, 1]) {
    rig.box(box, [x + (w - thickness) / 2 * side, y, z], [thickness, h, d], tint)
    rig.box(box, [x, y + (h - thickness) / 2 * side, z], [inner, thickness, d - .001], tint)
  }
  for (let i = 1; i <= shelves; i++) {
    rig.box(box, [x, low + h * i / (shelves + 1), z - .008], [inner, .012, d - .036], tint)
  }
  return box
}

export function joinery(rig: FixtureRig, assetId: string, fitted: boolean, bottom: number, drawers: boolean, single?: 'left' | 'right') {
  const [w, h, d] = rig.size
  const upper = assetId === 'wall-cabinet', vanity = assetId === 'bathroom-vanity', sink = assetId === 'sink-cabinet'
  const low = upper || (vanity && fitted) ? 0 : fitted ? .091 : .098
  const high = fitted ? (vanity ? .91 - bottom - .037 : upper ? h : (sink ? h * .90 / 1.05 : h) - .028)
    : vanity ? .729 : upper ? .7 : .864
  const face = d / 2 - (fitted ? vanity ? vanityFaceInset : .028 : .0325)
  const worktop = fitted ? (vanity ? .91 - bottom : high + .028) : vanity ? .765 : .9
  const nozzle = worktop + (fitted ? (vanity ? .064 : .118) : (vanity ? .05 : .085))
  let outlet: XYZ | undefined
  const rows = drawers ? vanity ? 2 : 3 : 1
  const parts = Array.from({ length: drawers ? rows : single ? 1 : 2 }, (_, index) =>
    rig.group(drawers ? 'Drawer ' + (index + 1) : index || single === 'right' ? 'Right door' : 'Left door'))
  const levels = fitted ? Array.from({ length: rows + 1 }, (_, i) => low + i * (high - low) / rows)
    : vanity ? [.104, .498, .724] : [.102, .382, .661, .858]
  function index(x: number, y: number) {
    return drawers ? levels.slice(1, -1).filter(boundary => y >= boundary).length : Number(!single && x > 0)
  }
  rig.split(({ min, max }) => {
    // The survey can stretch the insert independently of its host. Locate
    // the aerator after fitting instead of guessing its position from width.
    if ((sink || vanity) && Math.abs(min.y - nozzle) < .0005 && max.x - min.x < .04 && max.z - min.z < .04) {
      outlet = [(min.x + max.x) / 2, min.y, (min.z + max.z) / 2]
    }
    if (max.y > high + .001 || min.y < low - .002) return
    if (min.z >= face - (fitted ? .011 : .0242) && (!upper || min.y > .003)) {
      return parts[index((min.x + max.x) / 2, (min.y + max.y) / 2)]
    }
    const span = max.x - min.x
    if (span > w * .9 && (min.z > face - .032 || ((fitted || upper) && max.y - min.y > (high - low) * .55))) return 'omit'
  })
  if (fitted || upper) {
    // Keep the tap and bowl clear of the upper stretcher.
    const inset = sink || vanity ? .16 : 0
    shell(rig, [0, low, face - .013], w - .004, high - low - inset, d - .055, vanity ? white : wood, !drawers && !vanity && !sink ? 1 : 0)
  }
  const actions = parts.map((part, i) => {
    if (drawers) {
      const y = levels[i] + .027, usable = levels[i + 1] - y - .021
      tray(rig, part, [0, y, face - (fitted ? .01 : .024)], w - .072, Math.min(usable, vanity ? .085 : .185), d * .77, vanity ? white : '#dbb58c')
      return slide(rig, part, d * .62, -.49 * w, .49 * w, levels[i] + .002, levels[i + 1] - .002)
    }
    const sign = i || single === 'right' ? 1 : -1
    return rig.action({ id: part.name, kind: 'cabinet', sample: hinge(part, [sign * (w / 2 - .007), 0, face], sign * 1.49),
      extension: [i ? .001 : -.5 * w, low, d / 2, i || single ? .5 * w : -.001, high, face + (single ? w : w / 2)] }, part)
  })
  rig.fallback = p => actions[index(p.x, p.y)]
  if (outlet) {
    const [x, y, z] = outlet
    const length = y - worktop + (vanity ? fitted ? .145 : .109 : .15)
    const flow = rig.group('Water')
    const stream = rig.mesh(flow, new CylinderGeometry(.006, .004, length, 12).translate(0, -length / 2, 0), '#a3d8e6')
    stream.material.transparent = true
    stream.material.opacity = .68
    stream.material.depthWrite = false
    stream.castShadow = false
    stream.position.set(x, y, z)
    flow.visible = false
    const tap = rig.action({ id: 'tap', kind: 'tap', duration: .18, sample(t) {
      flow.visible = t > 0
      stream.scale.y = ease(t)
      stream.scale.x = stream.scale.z = t
    } }, flow)
    rig.fallback = p => p.y > high && Math.abs(p.x - x) < .24 ? tap : actions[index(p.x, p.y)]
  }
}
