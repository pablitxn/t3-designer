import { Box3, BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three'
import type { LightSource } from '@t3-designer/scene-schema'
import { Parts } from '../components/visit/parts.ts'

export type XYZ = [number, number, number]
export type Envelope = [number, number, number, number, number, number]
export type ActionKind = 'drawer' | 'lift' | 'cabinet' | 'fridge' | 'freezer' | 'oven' | 'microwave' | 'washer' | 'detergent'
  | 'light' | 'spread' | 'stack' | 'measure' | 'mirror' | 'setTable' | 'coffee' | 'chair' | 'swivel' | 'tray' | 'lid' | 'tap' | 'rug'
  | 'fold' | 'hood' | 'cover' | 'circuit' | 'towel' | 'make' | 'unmake' | 'bolsters' | 'moveTable' | 'separate'
  | 'books' | 'cushions' | 'scarf' | 'flowers' | 'fruit' | 'picture' | 'plant' | 'burner' | 'valve' | 'shower' | 'stool'

export type FixtureAction = {
  id: string
  kind: ActionKind
  /** Swept volume beyond the resting footprint, in model metres. */
  extension?: Envelope
  /** If the whole footprint changes, release the vacated floor at rest. */
  deployed?: Envelope
  returnSpace?: Envelope
  duration?: number
  sample?: (progress: number) => void
}

export const ease = (t: number) => t * t * (3 - 2 * t)

/** The catalog combines separate solids by finish. Recover their boundaries
 * across UV and normal seams, without cutting any triangles or rebaking PBR. */
function islands(geometry: BufferGeometry) {
  const pos = geometry.getAttribute('position')
  const index = geometry.getIndex()
  const corners = index?.array ?? Uint32Array.from({ length: pos.count }, (_, i) => i)
  const parent = new Uint32Array(pos.count)
  const vertices = new Map<string, number>()
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(n => Math.round(n * 1e6)).join(',')
    parent[i] = vertices.get(key) ?? i
    vertices.set(key, parent[i])
  }
  function root(i: number) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  for (let i = 0; i < corners.length; i += 3) {
    const a = root(corners[i])
    parent[root(corners[i + 1])] = a
    parent[root(corners[i + 2])] = a
  }
  const groups = new Map<number, { bounds: Box3; indices: number[] }>()
  const point = new Vector3()
  for (const i of corners) {
    const id = root(i)
    let group = groups.get(id)
    if (!group) {
      group = { bounds: new Box3(), indices: [] }
      groups.set(id, group)
    }
    group.indices.push(i)
    group.bounds.expandByPoint(point.fromBufferAttribute(pos, i))
  }
  return groups.values()
}

/** One disposable assembly per placed clone. The preview, editor and other
 * instances keep the original buffers, materials and animation tracks. */
export class FixtureRig {
  model: Object3D
  size: XYZ
  actions: FixtureAction[] = []
  couchie?: { pads: FixtureAction; backs: FixtureAction; spread: boolean; bare: boolean }
  light?: LightSource
  aimHeight?: number
  private targets = new Map<Object3D, FixtureAction>()
  private cleanup: (() => void)[] = []
  private additions = new Group()
  private batches = new Map<Object3D, Parts>()
  fallback?: (point: Vector3) => FixtureAction | undefined

  constructor(model: Object3D, size: XYZ) {
    this.model = model
    this.size = size
    this.additions.name = 'Walkthrough mechanisms'
    model.add(this.additions)
  }

  release(fn: () => void) { this.cleanup.push(fn) }
  dispose() {
    this.additions.removeFromParent()
    for (const reset of this.cleanup.reverse()) reset()
  }

  action(action: FixtureAction, ...nodes: Object3D[]) {
    this.actions.push(action)
    for (const node of nodes) this.targets.set(node, action)
    return action
  }

  pick(object: Object3D, point: Vector3) {
    for (let node: Object3D | null = object; node; node = node.parent) {
      const match = this.targets.get(node)
      if (match) return match
    }
    return this.fallback?.(point) ?? this.actions[0]
  }

  group(name: string) {
    const group = new Group()
    group.name = name
    this.additions.add(group)
    return group
  }

  /** Fill a small gap in an open shelf or a fixture whose operating handle
   * belongs to a separately batched service. Never render or cast a shadow. */
  hitArea(at: XYZ, size: XYZ) {
    const area = this.mesh(this.additions, new BoxGeometry(...size), '#ffffff')
    area.position.set(...at)
    area.material.visible = area.castShadow = area.receiveShadow = false
    this.aimHeight = Math.max(this.aimHeight ?? this.size[1], at[1] + size[1] / 2)
    return area
  }

  /** Only baked, origin-centred models with known recipes use this path.
   * Each movable part owns its bounds and buffers. Leave React's children
   * in place and never dispose buffers shared with the gallery. */
  split(select: (bounds: Box3, mesh: Mesh) => Group | 'omit' | undefined) {
    const originals: Mesh[] = []
    this.model.traverse(node => { if (node instanceof Mesh && node.visible) originals.push(node) })
    for (const mesh of originals) {
      if (Array.isArray(mesh.material)) continue
      const geometry = mesh.geometry
      const buckets = new Map<Group | undefined, number[]>()
      let changed = false
      for (const { bounds, indices } of islands(geometry)) {
        const part = select(bounds, mesh)
        if (part) changed = true
        if (part === 'omit') continue
        const batch = buckets.get(part) ?? []
        for (const i of indices) batch.push(i)
        buckets.set(part, batch)
      }
      if (!changed) continue
      mesh.visible = false
      this.release(() => { mesh.visible = true })
      for (const [part, indices] of buckets) {
        const slice = new BufferGeometry()
        const remap = new Map<number, number>()
        slice.setIndex(indices.map(index => {
          if (!remap.has(index)) remap.set(index, remap.size)
          return remap.get(index)!
        }))
        for (const key of Object.keys(geometry.attributes)) {
          const attr = geometry.getAttribute(key)
          const copy = new Float32BufferAttribute(remap.size * attr.itemSize, attr.itemSize)
          for (const [index, to] of remap) for (let i = 0; i < attr.itemSize; i++) copy.setComponent(to, i, attr.getComponent(index, i))
          slice.setAttribute(key, copy)
        }
        const piece = new Mesh(slice, mesh.material)
        piece.castShadow = mesh.castShadow
        piece.receiveShadow = mesh.receiveShadow
        piece.name = mesh.name
        const owner = part ?? this.additions
        owner.add(piece)
        this.release(() => slice.dispose())
      }
    }
  }

  mesh(parent: Object3D, geometry: BufferGeometry, color: string, metalness = 0) {
    const material = new MeshStandardMaterial({ color, roughness: metalness ? .31 : .62, metalness })
    const mesh = new Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    this.release(() => { geometry.dispose(); material.dispose() })
    return mesh
  }

  parts(parent: Object3D) {
    let batch = this.batches.get(parent)
    if (!batch) { batch = new Parts(); this.batches.set(parent, batch) }
    return batch
  }

  box(parent: Object3D, at: XYZ, size: XYZ, color: string, metalness = 0) {
    this.parts(parent).box(at, size, color, metalness ? 'satin' : 'paint')
  }

  /** One draw per added finish and moving assembly, including all rails. */
  finish() {
    for (const [parent, parts] of this.batches) for (const { surface, geometry } of parts.finish()) {
      const mesh = this.mesh(parent, geometry, '#ffffff', surface === 'satin' ? .74 : 0)
      mesh.material.vertexColors = true
    }
    this.batches.clear()
    return this
  }
}

/** Geometry is baked around the common origin. Rotate rigidly about the
 * hinge, including handles and trim, without rebasing shared vertices. */
export function hinge(group: Group, pivot: XYZ, angle: number, axis: 'x' | 'y' = 'y') {
  const origin = new Vector3(...pivot)
  return (t: number) => {
    group.rotation[axis] = angle * ease(t)
    group.position.copy(origin).applyQuaternion(group.quaternion).negate().add(origin)
  }
}
