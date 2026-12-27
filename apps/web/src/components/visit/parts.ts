import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color,
  CylinderGeometry, Quaternion, SphereGeometry, TubeGeometry, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Fixture } from '@t3-designer/scene-schema'
import { projectTerrazzo } from './terrazzo.ts'

export type XYZ = [number, number, number]
export type Finish = 'paint' | 'enamel' | 'chrome' | 'satin' | 'glass' | 'frost' | 'timber' | 'oak' | 'stone' | 'terrazzo' | 'glaze' | 'opal' | 'joint'
export const white = '#f1f0e9', shadow = '#444340', chrome = '#e0e1dc'
const up = new Vector3(0, 1, 0)

/** Build in local metres. The finished batches share a draw for each surface
 * finish, independent of the number of fittings, tiles or shutter slats. */
export class Parts {
  groups = new Map<Finish, BufferGeometry[]>()
  batches?: { surface: Finish; geometry: BufferGeometry }[]
  private fixture?: Fixture

  constructor(fixture?: Fixture) {
    this.fixture = fixture
  }

  add(geometry: BufferGeometry, tint: string, finish: Finish = 'paint') {
    const mesh = geometry.index ? geometry.toNonIndexed() : geometry
    const position = mesh.getAttribute('position')
    const color = new Color(tint), baked = mesh.getAttribute('color')
    const rgb = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) color.toArray(rgb, i * 3)
    if (baked) for (let i = 0; i < rgb.length; i++) rgb[i] *= baked.array[i]
    mesh.setAttribute('color', new BufferAttribute(rgb, 3))
    if (finish === 'terrazzo') projectTerrazzo(mesh, this.fixture)
    else if (finish === 'timber' || finish === 'oak' || finish === 'stone' || finish === 'glaze') {
      // Project continuously across adjacent boards and counter returns.
      const uv = mesh.getAttribute('uv'), normal = mesh.getAttribute('normal')
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
        const top = Math.abs(normal.getY(i)) > .7
        const side = Math.abs(normal.getX(i)) > .7
        const u = side ? z : x, v = top ? z : y
        if (finish === 'oak') uv.setXY(i, v * .67, u * .48)
        else uv.setXY(i, u, v)
      }
    } else mesh.deleteAttribute('uv')
    const group = this.groups.get(finish) ?? []
    group.push(mesh)
    this.groups.set(finish, group)
  }

  box(at: XYZ, size: XYZ, tint = white, finish: Finish = 'paint', radius = 0) {
    if (size.some(d => d <= 0)) return
    const geometry = radius ? new RoundedBoxGeometry(...size, 1, Math.min(radius, Math.min(...size) * .49)) : new BoxGeometry(...size)
    this.add(geometry.translate(...at), tint, finish)
  }

  ball(at: XYZ, radii: XYZ, tint = white, finish: Finish = 'paint') {
    const small = Math.max(...radii) < .01
    this.add(new SphereGeometry(1, small ? 8 : 16, small ? 5 : 10).scale(...radii).translate(...at), tint, finish)
  }

  rod(start: XYZ, end: XYZ, radius: number, tint = white, finish: Finish = 'paint', sides = 12) {
    const a = new Vector3(...start), b = new Vector3(...end)
    const direction = b.clone().sub(a), length = direction.length()
    if (length < 1e-6) return
    const geometry = new CylinderGeometry(radius, radius, length, sides)
    geometry.applyQuaternion(new Quaternion().setFromUnitVectors(up, direction.normalize()))
    this.add(geometry.translate(...a.lerp(b, .5).toArray()), tint, finish)
  }

  curve(points: XYZ[], radius: number, tint = white, finish: Finish = 'paint', steps = 24, sides = 8) {
    const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)))
    this.add(new TubeGeometry(path, steps, radius, sides), tint, finish)
  }

  /** Constant-radius elbows between straight runs. Keep long runs straight
   * even when a short connection turns immediately before a wall. */
  pipe(points: XYZ[], radius: number, tint = white, finish: Finish = 'paint', bend = .035) {
    let start = points[0]
    for (let i = 1; i < points.length - 1; i++) {
      const p = new Vector3(...points[i]), a = new Vector3(...start).sub(p), b = new Vector3(...points[i + 1]).sub(p)
      const r = Math.min(bend, a.length() * .45, b.length() * .45)
      if (r < 1e-5) continue
      a.setLength(r)
      b.setLength(r)
      const enter = p.clone().add(a).toArray(), exit = p.clone().add(b).toArray()
      this.rod(start, enter, radius, tint, finish, 8)
      this.curve([enter, p.clone().addScaledVector(a, .28).addScaledVector(b, .28).toArray(), exit], radius, tint, finish, 6)
      start = exit
    }
    this.rod(start, points[points.length - 1], radius, tint, finish, 8)
  }

  finish() {
    if (this.batches) return this.batches
    this.batches = Array.from(this.groups, ([surface, pieces]) => {
      const geometry = mergeGeometries(pieces)
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      return { surface, geometry }
    })
    this.groups.clear()
    return this.batches
  }
}
