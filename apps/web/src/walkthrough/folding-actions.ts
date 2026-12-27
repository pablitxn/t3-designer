import { Mesh, Vector3 } from 'three'
import { ease, hinge, type FixtureRig } from './fixture-rig.ts'

/** PS 2026 has crossed pairs in two parallel planes. The front rail carries
 * the folding top. The rear rail carries the bow and handle sockets. */
export function foldingTable(rig: FixtureRig) {
  const top = rig.group('Folding top'), pins = rig.group('Axles')
  const sets = [-1, 1].map(side => ({
    side, legs: rig.group('Legs'), feet: rig.group('Glides'), rail: rig.group('Crossbar'),
  }))
  rig.split(({ min, max }) => {
    const z = (min.z + max.z) / 2
    if (min.y > .489) return top
    if (min.y > .22 && max.y < .27) return pins
    if (max.y < .01) return sets[Number(z < 0)].feet
    if (min.y < .01) return sets[Number(Math.abs(min.x + max.x) > .36)].legs
    return sets[Number(z > 0)].rail
  })
  const axis = new Vector3(0, .2445, 0)
  const angle = Math.atan2(.165, .2365)
  const radius = Math.hypot(.165, .2365)
  const lift = hinge(top, [0, .48, .165], 1.52, 'x')
  rig.action({ id: 'frame', kind: 'fold', duration: 1.1, extension: [-.25, .71, -.2, .25, .94, .2],
    sample(t) {
      const turn = ease(Math.max(0, (t - .36) / .64)) * (angle - .105)
      const rise = radius * Math.cos(angle - turn) - .2365
      const slide = .165 - radius * Math.sin(angle - turn)
      pins.position.y = rise
      lift(Math.min(1, t / .52))
      top.position.y += rise * 2
      top.position.z -= slide
      for (const { side, legs, feet, rail } of sets) {
        legs.rotation.x = -side * turn
        legs.position.copy(axis).applyQuaternion(legs.quaternion).negate().add(axis)
        legs.position.y += rise
        rail.position.set(0, rise * 2, -side * slide)
        feet.position.z = side * slide
      }
    },
  })
}

/** The fabric and its six sewn ribs gather around the side caps. Compress
 * in angular space to keep the hood on the curved shell as the seat turns. */
export function swivel(rig: FixtureRig, junior: boolean) {
  const seat = rig.group('Swivel')
  const hood = junior ? rig.group('Canopy') : null
  rig.split(({ min }, mesh) => {
    if (hood && mesh.name.endsWith('lomsk-linen')) return hood
    return min.y > (junior ? .065 : .16) ? seat : undefined
  })
  const centre = junior ? .025 : 0
  rig.action({ id: 'swivel', kind: 'swivel', sample: hinge(seat, [0, 0, centre], Math.PI / 2) }, seat)
  if (!hood?.children.length) return
  seat.add(hood)
  const folds = hood.children.flatMap(node => {
    if (!(node instanceof Mesh)) return []
    const { position, normal } = node.geometry.attributes
    const points = position.clone(), normals = normal.clone()
    const offsetY = .454, offsetZ = .057
    return [(u: number) => {
      for (let i = 0; i < points.count; i++) {
        const y = points.getY(i) - offsetY, z = points.getZ(i) - offsetZ
        const turn = -(Math.atan2(z, y) + .71) * .81 * u
        const c = Math.cos(turn), s = Math.sin(turn)
        position.setY(i, offsetY + y * c - z * s)
        position.setZ(i, offsetZ + y * s + z * c)
        normal.setY(i, normals.getY(i) * c - normals.getZ(i) * s)
        normal.setZ(i, normals.getY(i) * s + normals.getZ(i) * c)
      }
      position.needsUpdate = normal.needsUpdate = true
      node.geometry.computeBoundingSphere()
    }]
  })
  rig.action({ id: 'canopy', kind: 'hood', duration: .56, sample(t) {
    for (const fold of folds) fold(ease(t))
  } }, hood)
}
