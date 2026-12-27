import { BoxGeometry, CurvePath, LineCurve3, Mesh, TubeGeometry, Vector3, type Group, type MeshStandardMaterial } from 'three'
import type { FixtureRig } from './fixture-rig.ts'

// The two bed exports contain only the pads. Recreate the removable pieces
// from scripts/blender/couchie_recipe.py on the placed clone, without loading
// another library file or requiring access to the owner's other assets.
const turn = Math.PI * .211 / 4
const half = .604 + turn
const edge = .041

function samples(radius: number, count: number) {
  const centre = radius - edge
  const rim = [.45, .78, 1].map(t => centre + edge * t)
  const grid = Array.from({ length: count + 1 }, (_, i) => centre * (2 * i / count - 1))
  return [...rim.map(t => -t).reverse(), ...grid, ...rim]
}

function cushion(side: number) {
  const along = samples(half, 40).filter(s => Math.abs(s) > turn + .012)
  along.push(...Array.from({ length: 19 }, (_, i) => turn * (i / 9 - 1)))
  along.sort((a, b) => a - b)
  const height = samples(.165, 10), depth = samples(.166, 10)
  const geometry = new BoxGeometry(1, 1, 1, along.length - 1, height.length - 1, depth.length - 1)
  const { position, normal, uv } = geometry.attributes
  const core = new Vector3(half - edge, .165 - edge, .166 - edge)
  const low = core.clone().negate(), centre = new Vector3(), point = new Vector3()
  for (let i = 0; i < position.count; i++) {
    const s = along[Math.round((position.getX(i) + .5) * (along.length - 1))]
    const h = height[Math.round((position.getY(i) + .5) * (height.length - 1))]
    const q = depth[Math.round((position.getZ(i) + .5) * (depth.length - 1))]
    // Unroll before bending so the direction and pitch of the corduroy
    // match the other two exports. GLTFLoader uses top-left UVs.
    const u = normal.getZ(i) < 0 ? s + 1.1 * Math.max(-turn, Math.min(turn, s)) : normal.getZ(i) ? h : q
    const v = normal.getY(i) || normal.getZ(i) > 0 ? s : h
    uv.setXY(i, u / .216, 1 - v / .216)
    point.set(s, h, q)
    centre.copy(point).clamp(low, core)
    point.sub(centre).setLength(edge).add(centre)
    shape(point, side)
    position.setXYZ(i, point.x, point.y, point.z)
  }
  // Match the half-metre corner and the 36 cm rise after shaping the foam.
  // The Blender exporter normalizes the entire assembly at the same stage.
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  geometry.scale(1, .36 / max.y, Math.min(1, .5 / Math.max(-min.z, max.z)))
  geometry.computeVertexNormals()
  // The six panels keep independent UVs but share a smooth rolled seam.
  const seams = new Map<string, number[]>()
  for (let i = 0; i < position.count; i++) {
    const key = point.fromBufferAttribute(position, i).toArray().join(',')
    const vertices = seams.get(key) ?? []
    vertices.push(i)
    seams.set(key, vertices)
  }
  for (const vertices of seams.values()) {
    if (vertices.length === 1) continue
    centre.set(0, 0, 0)
    for (const i of vertices) centre.add(point.fromBufferAttribute(normal, i))
    centre.normalize()
    for (const i of vertices) normal.setXYZ(i, centre.x, centre.y, centre.z)
  }
  return geometry
}

function shape(p: Vector3, side: number) {
  const { x: s, y: h, z: q } = p
  const a = h / .165, b = q / .166, end = half - Math.abs(s)
  const fold = Math.exp(-(((end - .055) / .021) ** 2)), seam = Math.exp(-end / .085)
  const roll = Math.sin(10 * s + side) + .48 * Math.sin(24 * s + .7)
  const wrinkle = Math.sin(48 * s + 9 * q + side) + .45 * Math.sin(83 * s - 19 * h)
  const depth = q + b * ((1 - a * a) * (.019 + .005 * roll) - .006 * fold + .0028 * wrinkle)
    + seam * (.006 * Math.sin(21 * h + side) + .003 * Math.sin(44 * h + 26 * s)) + .005 * b * Math.sin(22 * h + 7 * s)
  const height = h + a * (1 - b * b) * (.009 + .004 * roll) - Math.abs(a) * .0035 * fold
    + .0038 * a * roll + .0013 * wrinkle * (a + b) + .003 * Math.sin(7 * s - 5 * depth)
    + seam * (.008 * Math.cos(31 * depth + side) + .004 * a * Math.sin(67 * depth + 21 * s))
  if (s < -turn) p.set(.604 + s + turn, height, -.314 + depth)
  else if (s > turn) p.set(.815 - depth, height, -.103 + s - turn)
  else {
    const t = (s + turn) / .211, x = Math.sin(t), z = Math.max(0, Math.cos(t))
    const power = 2 + 5 * Math.max(0, (.10 - depth) / .285)
    const r = (.211 - depth) / (x ** power + z ** power) ** (1 / power)
    p.set(.604 + r * x, height, -.103 - r * z)
  }
  if (p.x > .962) p.x = .962 + .0235 * Math.tanh((p.x - .962) / .0235)
  p.y = Math.max(-.002, height + .170)
  p.z *= .983
}

function rail() {
  const path = new CurvePath<Vector3>()
  const points = [new Vector3(.805, .0075, -.227)]
  for (const sign of [-1, 1]) {
    const feet = [], arch = []
    for (let i = 0; i <= 7; i++) {
      const t = Math.PI * i / 14, offset = .036 * Math.sin(t), rise = .036 * (1 - Math.cos(t))
      feet.push(new Vector3(.9565 + offset, .0075 + rise, sign * .227))
      arch.push(new Vector3(.9925, .407 + offset, sign * (.227 - rise)))
    }
    const corner = feet.concat(arch)
    points.push(...(sign < 0 ? corner : corner.reverse()))
  }
  points.push(new Vector3(.805, .0075, .227))
  for (let i = 1; i < points.length; i++) path.add(new LineCurve3(points[i - 1], points[i]))
  return new TubeGeometry(path, 116, .0075, 12)
}

export function addCouchieSupports(rig: FixtureRig, velour: MeshStandardMaterial, spread: boolean, left: Group, right: Group, retainer: Group, fixed: Group) {
  const cloth = velour.clone()
  cloth.aoMap = null
  rig.release(() => cloth.dispose())
  for (const side of [-1, 1]) {
    const bolster = new Mesh(cushion(side), cloth)
    bolster.castShadow = bolster.receiveShadow = true
    rig.release(() => bolster.geometry.dispose())
    const support = rig.mesh(side < 0 ? retainer : fixed, rail(), '#b9b7b4', .81)
    for (const mesh of [bolster, support]) {
      mesh.scale.x = side
      if (spread && side < 0) {
        mesh.position.x = -.5
        mesh.rotation.y = Math.PI / 2
      } else if (spread) mesh.position.z = -.5
    }
    bolster.position.y = spread ? .18 : .36
    const corner = side < 0 ? left : right
    corner.add(bolster)
  }
}
