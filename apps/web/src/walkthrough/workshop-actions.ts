import { AnimationClip, AnimationMixer, BoxGeometry, CylinderGeometry, LoopOnce, Mesh, TorusGeometry, type Material } from 'three'
import { couchieMode } from '@t3-designer/asset-schema'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { addCouchieSupports } from './couchie-supports.ts'
import { ease, type FixtureRig } from './fixture-rig.ts'

function sampler(rig: FixtureRig, clip: AnimationClip, start = 0, end = clip.duration) {
  const mixer = new AnimationMixer(rig.model)
  const action = mixer.clipAction(clip).setLoop(LoopOnce, 1).play()
  action.clampWhenFinished = true
  action.paused = true
  rig.release(() => { mixer.stopAllAction(); mixer.uncacheRoot(rig.model) })
  return (t: number) => {
    action.time = start + (end - start) * t
    mixer.update(0)
  }
}

export function storage(rig: FixtureRig, clip: AnimationClip) {
  const { model } = rig
  if (model.userData.t3Bedding === 'cameron-140x190' && model.getObjectByName('CameronDeck')) {
    rig.action({ id: 'deck', kind: 'lift', sample: sampler(rig, clip), duration: clip.duration,
      extension: [-.70, 1.02, -.1, .70, 1.58, 1.01] })
  } else if (model.userData.t3Storage === 'drawer' && model.getObjectByName('SeljeDrawer')) {
    rig.action({ id: 'drawer', kind: 'drawer', sample: sampler(rig, clip), duration: clip.duration,
      extension: [-.18, .365, .185, .18, .53, .405] })
  } else if (model.userData.t3Storage === 'drawers') {
    // The gallery clip staggers the pairs. Isolate the moving interval of
    // each rail so an individual handle responds immediately in both directions.
    const name = (x: number, z: number) => 'Brimnes' + (x < 0 ? 'Left' : 'Right') + (z < 0 ? 'Head' : 'Foot')
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      const id = name(x, z)
      const drawer = model.getObjectByName(id)
      const track = clip.tracks.find(track => track.name === id + '.position')
      if (!track || !drawer) continue
      const { times, values } = track
      let first = 0, last = times.length - 1
      while (first < last && values[(first + 1) * 3] === values[0]) first++
      while (last > first && values[(last - 1) * 3] === values[last * 3]) last--
      const single = new AnimationClip(id, clip.duration, [track])
      rig.action({ id, kind: 'drawer', duration: times[last] - times[first],
        sample: sampler(rig, single, times[first], times[last]),
        extension: [x < 0 ? -1.34 : .93, .013, z < 0 ? -1.003 : .003,
          x < 0 ? -.93 : 1.34, .313, z < 0 ? -.003 : 1.003] }, drawer)
    }
    // A standing visitor often sees the quilt above the recessed handle.
    rig.fallback = p => rig.actions.find(action => action.id === name(p.x, p.z))
  }
}

export function couchie(rig: FixtureRig) {
  const cloth = rig.model.getObjectByName('Upholstery')
  if (!(cloth instanceof Mesh) || cloth.material.name !== 'Wine ribbed velour') return
  const mode = couchieMode(rig.size)
  if (!mode) return
  const spread = mode === 'lounge' || mode === 'double', bare = mode === 'double' || mode === 'single'
  // Contact occlusion was baked with the other pad and bolsters in place.
  // Fade that map out as the contacts break, keeping the woven PBR maps.
  const original = cloth.material
  const velour = original.clone()
  cloth.material = velour
  rig.release(() => { cloth.material = original; velour.dispose() })
  let displaced = 0, removed = 0
  function contacts() {
    velour.aoMapIntensity = original.aoMapIntensity * (1 - ease(Math.min(1, Math.max(displaced, bare ? 1 - removed : removed) * 5)))
  }
  const mattress = rig.group('Second mattress')
  const left = rig.group('Left cushion'), right = rig.group('Right cushion')
  const retainer = rig.group('Left retainer'), fixed = rig.group('Right retainer')
  rig.split(({ min, max }, mesh) => {
    if (mesh.name === 'Retainers') return max.x < 0 ? retainer : fixed
    if (mesh !== cloth) return
    if (max.y - min.y > .26) return min.x < -.1 ? left : right
    if (spread ? min.z > 0 : min.y > .1) return mattress
  })
  // Keep the rear edge fixed. Slide the second mattress clear before
  // lowering it. Carry the left corner and its support to the opposite end.
  const pads = rig.action({ id: 'pads', kind: spread ? 'stack' : 'spread', duration: 1.45,
    extension: spread ? [-1, rig.size[1], -1, 1, rig.size[1] + .18, 0] : [-1, 0, .5, 1, rig.size[1] - .18, 1.5],
    deployed: spread ? [-1, 0, -1, 1, rig.size[1] + .18, 0] : [-1, 0, -.5, 1, rig.size[1] - .18, 1.5],
    returnSpace: spread ? [-1, 0, 0, 1, rig.size[1], 1] : [-1, rig.size[1] - .18, -.5, 1, rig.size[1], .5],
    sample(t) {
      displaced = t
      contacts()
      const u = spread ? 1 - t : t
      const shift = ease(Math.min(1, u / .76))
      const lower = ease(Math.max(0, (u - .76) / .24))
      const carried = Math.sin(Math.PI * u)
      mattress.position.set(0, .025 * carried - .18 * (lower - Number(spread)), shift - Number(spread))
      right.position.y = .07 * carried - .18 * (lower - Number(spread))
      const theta = (ease(u) - Number(spread)) * Math.PI / 2
      const travel = ease(u) - Number(spread)
      // The lounge mesh was baked around the centre of both pads.
      for (const part of [left, retainer]) {
        part.rotation.y = theta
        part.position.set(-.5 * travel - (spread ? .5 : 0), 0, spread ? -.5 : 0)
        if (spread) {
          part.position.x += .5 * Math.cos(theta)
          part.position.z -= .5 * Math.sin(theta)
        }
        part.position.z += spread ? .5 * ease(u) : .5 * travel
        part.position.y = part === left ? .30 * carried - .18 * (lower - Number(spread)) : .47 * carried
      }
    },
  })
  if (bare && !left.children.length && !right.children.length) {
    addCouchieSupports(rig, velour, spread, left, right, retainer, fixed)
  }
  if (!left.children.length || !right.children.length) return
  // The cushions and clips are removable in either configuration. Their
  // carrier is independent of the transforms used to rearrange the pads.
  const backs = rig.group('Backrests')
  backs.add(left, right, retainer, fixed)
  const finishes = new Map<Material, Material>()
  backs.traverse(node => {
    if (!(node instanceof Mesh)) return
    if (!finishes.has(node.material)) {
      const copy = node.material.clone()
      finishes.set(node.material, copy)
      rig.release(() => copy.dispose())
    }
    node.material = finishes.get(node.material)
  })
  const remove = rig.action({ id: 'backs', kind: 'bolsters', sample(t) {
    removed = bare ? 1 - t : t
    contacts()
    backs.position.y = .2 * ease(removed)
    backs.visible = removed < 1
    for (const material of finishes.values()) {
      material.opacity = 1 - ease(removed)
      if (material.transparent !== (removed > 0)) {
        material.transparent = removed > 0
        material.needsUpdate = true
      }
    }
  } }, backs)
  rig.couchie = { pads, backs: remove, spread, bare }
  if (bare) remove.sample!(0)
  // The ends remain a target for putting the cushions back after looking away.
  rig.fallback = p => !backs.visible && Math.abs(p.x) > .72 ? remove : pads
}

/** Curl pile and backing around the same arc. Preserve the length of the
 * neutral layer and tip up just the free corner on the rectangular rug. */
export function liftRug(rig: FixtureRig, style: 'leaf' | 'elsystem' | 'lohals' = 'leaf') {
  const bends: Array<(curvature: number) => void> = []
  const diagonal = style === 'elsystem'
  const nx = diagonal ? -Math.SQRT1_2 : 0, nz = diagonal ? -Math.SQRT1_2 : 1
  const tip = diagonal ? (.665 + .975) * Math.SQRT1_2 - .30 : style === 'leaf' ? .435 : .83
  const model = style === 'leaf' ? rig.model.getObjectByName('MonsteraLeaf') : rig.model
  model?.traverse(node => {
    if (!(node instanceof Mesh)) return
    const source = node.geometry
    // The catalog rugs have large planar triangles. Subdivide only these
    // two models, interpolating their UVs before bending the edge.
    const flat = style === 'leaf' ? source : new TessellateModifier(.065, 9).modify(source)
    const copy = flat.clone()
    const { position, normal } = flat.attributes
    const points = copy.attributes.position, normals = copy.attributes.normal
    const distance = (i: number) => position.getX(i) * nx + position.getZ(i) * nz - tip
    const indices: number[] = []
    for (let i = 0; i < position.count; i++) if (distance(i) > 0) indices.push(i)
    rig.release(() => { node.geometry = source; copy.dispose() })
    bends.push(k => {
      node.geometry = k ? copy : source
      if (!k) return
      for (const i of indices) {
        const s = distance(i), y = position.getY(i)
        const sin = Math.sin(k * s), cos = Math.cos(k * s)
        const shift = sin / k - s - y * sin
        points.setXYZ(i, position.getX(i) + shift * nx, (1 - cos) / k + y * cos, position.getZ(i) + shift * nz)
        const along = normal.getX(i) * nx + normal.getZ(i) * nz
        const delta = along * (cos - 1) - normal.getY(i) * sin
        normals.setXYZ(i, normal.getX(i) + delta * nx, normal.getY(i) * cos + along * sin, normal.getZ(i) + delta * nz)
      }
      points.needsUpdate = normals.needsUpdate = true
      copy.computeBoundingSphere()
      copy.computeBoundingBox()
    })
  })
  if (bends.length) rig.action({ id: style, kind: 'rug', duration: .68,
    extension: diagonal ? [-.665, 0, -.975, -.24, .26, -.55] : style === 'leaf'
      ? [-.52, 0, .435, .5, .28, .8] : [-.8, 0, .83, .8, .26, 1.15],
    sample(t) { for (const bend of bends) bend(8 * ease(t)) } })
}

/** A temporary place setting is worked in the table's own metre frame. */
export function setTable(rig: FixtureRig) {
  const [width, height, depth] = rig.size
  const setting = rig.group('Place settings')
  const dishes = rig.parts(setting)
  const dining = width >= 1
  const roundedTriangle = !!rig.model.getObjectByName('GAIA_·_White_tabletop')
  const count = dining ? 4 : 1
  for (let i = 0; i < count; i++) {
    const sign = i < 2 ? 1 : -1
    // Angle the two rear places into GAIA's curved edge and leave its
    // centre clear for the vase shared by both four-chair arrangements.
    const narrow = roundedTriangle && sign < 0
    const x = dining ? (i % 2 ? 1 : -1) * (narrow ? .17 : width * .184) : 0
    const z = dining ? (narrow ? -.117 : sign * depth * .245) : 0
    const radius = dining ? .107 : .077
    dishes.add(new CylinderGeometry(radius, radius * .70, .013, 40).translate(x, .007, z), '#e9e3d6')
    dishes.add(new TorusGeometry(radius * .94, .002, 6, 40).rotateX(Math.PI / 2).translate(x, .014, z), '#928159', 'satin')
    if (dining) {
      const cutlery = (px: number, pz: number, w: number, d: number) => dishes.add(
        new BoxGeometry(w, .003, d).translate(px, .003, sign * pz)
          .rotateY(narrow ? -Math.sign(x) * .31 : 0).translate(x, 0, z), '#deddd6', 'satin')
      for (const side of [-1, 1]) {
        const px = sign * .13 * side
        cutlery(px, .021, .009, .114)
        if (side > 0) cutlery(px, -.062, .014, .075)
        else for (let j = -1; j <= 1; j++) cutlery(px + j * .006, -.061, .003, .053)
      }
    } else {
      dishes.add(new CylinderGeometry(.032, .027, .063, 30).translate(0, .046, 0), '#f2eadc')
      dishes.add(new CylinderGeometry(.029, .029, .002, 30).translate(0, .077, 0), '#522b1d')
      dishes.add(new TorusGeometry(.016, .004, 8, 24).translate(.033, .045, 0), '#f2eadc')
    }
  }
  setting.visible = false
  setting.position.y = height
  rig.action({ id: 'setting', kind: dining ? 'setTable' : 'coffee', duration: .3, sample(t) {
    setting.visible = t > 0
    setting.position.y = height + (1 - ease(t)) * .07
    setting.scale.setScalar(ease(t))
  } }, setting)
}
