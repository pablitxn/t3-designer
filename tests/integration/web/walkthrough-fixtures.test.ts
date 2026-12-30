import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { AnimationClip, BoxGeometry, Group, Mesh, MeshStandardMaterial, VectorKeyframeTrack, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { couchieDimensions, couchieModes, monsteraUrl, twinsUrl } from '@t3-designer/asset-schema'
import { demoAssets } from '../../../apps/web/src/data/demo-catalog.ts'
import { fittedParts } from '../../../apps/web/src/components/visit/fitted-parts.ts'
import { buildWalkWorld, isWalkPositionFree, type WalkFoundationContext } from '../../../apps/web/src/walkthrough/navigation.ts'
import { buildFixtureRig } from '../../../apps/web/src/walkthrough/fixture-actions.ts'
import { bakeInteriorLight } from '../../../apps/web/src/walkthrough/interior-light.ts'
import { findFixtureTarget, fixtureContacts, withFixtureStates } from '../../../apps/web/src/walkthrough/fixture-target.ts'
import { walkLighting } from '../../../apps/web/src/walkthrough/fixture-lights.ts'
import type { FixtureAction, FixtureRig, XYZ } from '../../../apps/web/src/walkthrough/fixture-rig.ts'

const original = buildProjectSnapshot()

function sample(size: XYZ = [1.86, .47, 2.06], rotation = 0) {
  const snapshot = structuredClone(original)
  snapshot.apartment.walls = []
  snapshot.apartment.doors = []
  snapshot.apartment.perimeter = [[0, 0], [8, 0], [8, 8], [0, 8]]
  snapshot.geometry.floor.polygon = snapshot.apartment.perimeter
  snapshot.geometry.ceiling.polygon = snapshot.apartment.perimeter
  snapshot.geometry.floor.elevation = 0
  snapshot.fixtures = [{ ...snapshot.fixtures[0], id: 'item', assetId: 'private', position: [4, 0, 4], rotation }]
  snapshot.assets = [{ ...snapshot.assets[0], id: 'private', dimensions: size, url: '/models/test.glb' }]
  return snapshot
}

const pose = { x: 5.85, z: 4.5, eyeHeight: 1.65, yaw: Math.PI / 2, pitch: -Math.PI / 4, feetOffset: 0 }

function bed(rotation = 0) {
  const fixture = sample(undefined, rotation)
  const frame = new Group()
  frame.userData = { t3Storage: 'drawers', t3Bedding: 'brimnes-180x200' }
  const tracks = []
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const drawer = new Mesh(new BoxGeometry(.04, .30, .98).translate(.91 * side, .16, end * .50))
    drawer.name = 'Brimnes' + (side < 0 ? 'Left' : 'Right') + (end < 0 ? 'Head' : 'Foot')
    frame.add(drawer)
    tracks.push(new VectorKeyframeTrack(drawer.name + '.position', [0, .3, 1, 1.2], [0, 0, 0, 0, 0, 0, side * .41, 0, 0, side * .41, 0, 0]))
  }
  const source = frame.clone(true)
  const parent = new Group()
  parent.add(frame, new Mesh(new BoxGeometry(1.8, .22, 2).translate(0, .51, 0)))
  parent.position.set(4, 0, 4)
  parent.rotation.y = rotation
  const rig = buildFixtureRig(frame, fixture.fixtures[0], fixture.assets[0], new AnimationClip('open', 1.2, tracks))
  return { rig, source, world: buildWalkWorld(fixture), rigs: new Map([['item', rig]]) }
}

test('the four BRIMNES quadrants work independently from either side, with a reversible stroke and untouched source', () => {
  const { rig, world, rigs, source } = bed()
  assert.equal(rig.actions.length, 4)
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const name = 'Brimnes' + (side < 0 ? 'Left' : 'Right') + (end < 0 ? 'Head' : 'Foot')
    const view = { ...pose, x: 4 + 1.85 * side, yaw: side * Math.PI / 2, z: 4 + end * .5 }
    const hit = findFixtureTarget(world, rigs, new Map(), view)!
    assert.equal(hit.action.id, name)
    assert.equal(hit.blocked, null)
    const drawer = rig.model.getObjectByName(name)!
    hit.action.sample!(.5)
    assert.ok(Math.abs(drawer.position.x - side * .205) < 1e-5)
    hit.action.sample!(1)
    assert.ok(Math.abs(drawer.position.x - side * .41) < 1e-5)
    for (const other of rig.model.children) if (other !== drawer) assert.equal(other.position.x, 0)
    assert.equal(source.getObjectByName(name)!.position.x, 0)
    const opened = new Map([[hit.action, true]])
    const expanded = withFixtureStates(world, rigs, opened)
    const close = findFixtureTarget(expanded, rigs, opened, { ...view, pitch: -1.19 })!
    assert.equal(close.action, hit.action)
    assert.equal(close.open, true)
    hit.action.sample!(0)
    assert.equal(drawer.position.x, 0)
  }
  rig.dispose()
})

test('the eye ray respects walls, levels and reach, and cannot pull a drawer into a person or furniture', () => {
  const { world, rigs } = bed()
  const at = (x: number) => ({ ...pose, x, pitch: Math.atan2(-1.5, x - 4.9) })
  assert.equal(findFixtureTarget(world, rigs, new Map(), at(7.7)), null)
  assert.equal(findFixtureTarget(world, rigs, new Map(), { ...pose, levelId: 'upstairs' }), null)
  assert.equal(findFixtureTarget(world, rigs, new Map(), at(5.41))?.blocked, 'visitor')
  const barrier = { center: [5.2, 4.5] as [number, number], halfWidth: .04, halfDepth: .35, cos: 1, sin: 0, bottom: 0, top: 2 }
  world.blockers.push(barrier)
  assert.equal(findFixtureTarget(world, rigs, new Map(), pose), null)
  barrier.top = .22
  assert.equal(findFixtureTarget(world, rigs, new Map(), pose)?.blocked, 'obstacle')
})

test('extended drawers block only the moving quadrant in the rotated level frame through the closing stroke', () => {
  const { rig, world, rigs } = bed(Math.PI / 2)
  const action = rig.actions.find(item => item.id === 'BrimnesRightFoot')!
  const point: [number, number] = [4.5, 2.73]
  assert.ok(isWalkPositionFree(world, point))
  for (const open of [true, false]) {
    const expanded = withFixtureStates(world, rigs, new Map([[action, open]]))
    assert.ok(!isWalkPositionFree(expanded, point))
    assert.ok(isWalkPositionFree(expanded, [3.5, 2.73]))
  }
  assert.equal(withFixtureStates(world, rigs, new Map()), world)
  assert.ok(isWalkPositionFree(world, point))
})

test('Cameron carries the mattress on the moving deck and restores the clone when unbound', () => {
  const scene = sample([1.535, 1.02, 2.06])
  const model = new Group(), deck = new Group(), mattress = new Mesh()
  model.userData.t3Bedding = 'cameron-140x190'
  deck.name = 'CameronDeck'
  model.add(deck)
  deck.add(mattress)
  const clip = new AnimationClip('lift', 1, [new VectorKeyframeTrack('CameronDeck.position', [0, 1], [0, 0, 0, 0, .7, .15])])
  const rig = buildFixtureRig(model, scene.fixtures[0], scene.assets[0], clip)
  assert.equal(rig.actions[0].kind, 'lift')
  rig.actions[0].sample!(1)
  assert.ok(mattress.getWorldPosition(new Vector3()).distanceTo(new Vector3(0, .7, .15)) < .0001)
  rig.dispose()
  assert.equal(mattress.getWorldPosition(new Vector3()).length(), 0)
})

test('a replaced fixture loses old controls and a named-only impostor gets a measurement overlay', () => {
  const scene = sample()
  scene.fixtures[0].id = 'k-drawers'
  scene.fixtures[0].label = 'Cameron'
  const model = new Group()
  const rig = buildFixtureRig(model, scene.fixtures[0], scene.assets[0])
  assert.deepEqual(rig.actions.map(a => a.kind), ['measure'])
  rig.actions[0].sample!(1)
  assert.equal(model.children.at(-1)?.visible, true)
  rig.dispose()
  assert.equal(model.children.length, 0)
})

test('floor and pendant overrides work independently across levels under the light budget without writes', () => {
  const lower = sample(), upper = sample()
  const levels: WalkFoundationContext = { activeLevelId: 'a', connections: [], levels: [
    { id: 'a', elevation: 0, name: 'Lower', scene: lower }, { id: 'b', elevation: 3, name: 'Upper', scene: upper },
  ] }
  const rigs = new Map<string, FixtureRig>()
  for (const { id, scene } of levels.levels) {
    const model = new Group()
    model.userData = id === 'a' ? { t3FloorLamp: 'hm-1277534002' } : { t3Pendant: 'orane-78' }
    rigs.set(id + ':item', buildFixtureRig(model, scene.fixtures[0], scene.assets[0]))
  }
  const before = structuredClone(levels)
  const action = rigs.get('b:item')!.actions[0]
  assert.equal(action.kind, 'light')
  const dark = walkLighting(lower, levels, false, rigs, new Map([[action, true]]))
  assert.deepEqual([...dark.lit.keys()], ['b:item'])
  const day = walkLighting(lower, levels, true, rigs, new Map([[action, false]]))
  assert.deepEqual([...day.lit.keys()], ['a:item'])
  assert.deepEqual(levels, before)
  assert.deepEqual(buildWalkWorld(lower, {}, levels).staticBlockers.map(box => box.fixtureId), ['a:item', 'b:item'])
})

test('a tucked stool uses the free side, releases the floor and cannot be pushed through the visitor', () => {
  const scene = sample([.4, .45, .4])
  const stool = demoAssets.find(a => a.id === 'marius-v2')!
  const model = new Group()
  model.position.set(4, 0, 4)
  model.add(new Mesh(new BoxGeometry(.4, .45, .4).translate(0, .225, 0)))
  const rig = buildFixtureRig(model, scene.fixtures[0], stool)
  const rigs = new Map([['item', rig]])
  const world = buildWalkWorld(scene)
  const desk = { center: [4, 3.48] as [number, number], halfWidth: .55, halfDepth: .24, cos: 1, sin: 0, bottom: 0, top: .75 }
  world.blockers.push(desk)
  world.staticBlockers.push(desk)
  const aim = { ...pose, x: 4, z: 5.4, yaw: 0, pitch: -.76 }
  const move = findFixtureTarget(world, rigs, new Map(), aim)!
  assert.equal(move.action.id, 'stool')
  assert.equal(move.blocked, null)
  move.action.sample!(1)
  const changes = new Map([[move.action, true]])
  const moving = withFixtureStates(world, rigs, changes)
  const deployed = withFixtureStates(world, rigs, changes, new Set([move.action]))
  const vacancy: [number, number] = [4, 3.94]
  assert.equal(isWalkPositionFree(moving, vacancy), false)
  assert.equal(isWalkPositionFree(deployed, vacancy), true)
  assert.equal(isWalkPositionFree(deployed, [4, 4.65]), false)
  const behind = { ...aim, x: vacancy[0], z: vacancy[1], yaw: Math.PI, pitch: -1.26 }
  const back = findFixtureTarget(deployed, rigs, changes, behind)!
  assert.equal(back.action, move.action)
  assert.equal(back.open, true)
  assert.equal(back.blocked, 'visitor')
  rig.dispose()
})

test('the floor-level Monstera remains walkable until its real tip curls, with no change to the shared mesh', () => {
  const scene = sample([1.2, .015, 1.6])
  scene.assets[0].url = '/api/projects/b2379350-2b44-44d9-a647-99ec83deb706/assets/4d58c288-26d9-4ad2-afd1-049936f713ba/files/model.glb'
  scene.assets[0].evidence = monsteraUrl
  const model = new Group()
  model.position.set(4, 0, 4)
  const geometry = new BoxGeometry(1.2, .015, 1.6, 8, 1, 24).translate(0, .0075, 0)
  const leaf = new Mesh(geometry)
  leaf.name = 'MonsteraLeaf'
  model.add(leaf)
  const rig = buildFixtureRig(model, scene.fixtures[0], scene.assets[0])
  const rigs = new Map([['item', rig]])
  const world = buildWalkWorld(scene)
  assert.equal(world.staticBlockers.length, 0)
  assert.equal(world.floorFixtures?.length, 1)
  const hit = findFixtureTarget(world, rigs, new Map(), { ...pose, x: 4, z: 5.26, yaw: 0, pitch: -.95 })!
  assert.equal(hit.action.kind, 'rug')
  assert.equal(hit.blocked, null)
  hit.action.sample!(1)
  assert.ok(leaf.geometry.boundingBox!.max.y > .22)
  const curled = withFixtureStates(world, rigs, new Map([[hit.action, true]]))
  assert.ok(isWalkPositionFree(world, [4, 4.7]))
  assert.ok(!isWalkPositionFree(curled, [4, 4.7]))
  assert.ok(isWalkPositionFree(curled, [4, 3.5]))
  hit.action.sample!(0)
  assert.deepEqual(leaf.geometry.attributes.position.array, geometry.attributes.position.array)
  rig.dispose()
  assert.equal(leaf.geometry, geometry)
})

test('a rotated Couchie can clear its nested tables, remove both backrests, unfold, and return without stale shadows', () => {
  const scene = sample([2, .72, 1], -Math.PI / 2)
  const sofa = scene.fixtures[0]
  sofa.position = [5, 0, 4]
  scene.assets[0].evidence = 'https://couchies.eu/products/couchie?variant=52495204876626'
  const model = new Group()
  const cloth = new MeshStandardMaterial({ name: 'Wine ribbed velour', aoMapIntensity: .8 })
  const fabric = new Mesh(mergeGeometries([
    new BoxGeometry(1.98, .178, .98).translate(0, .09, 0),
    new BoxGeometry(1.98, .178, .98).translate(0, .27, 0),
    ...[-1, 1].map(side => new BoxGeometry(.94, .36, .2).translate(side * .5, .54, -.39)),
  ]), cloth)
  fabric.name = 'Upholstery'
  model.add(fabric)
  const rigs = new Map<string, FixtureRig>()
  function place(object: Group, index: number) {
    const f = scene.fixtures[index], parent = new Group()
    parent.add(object)
    parent.position.set(...f.position)
    parent.rotation.y = f.rotation
    const rig = buildFixtureRig(object, f, scene.assets[index], undefined, false, scene)
    rigs.set(f.id, rig)
    return rig
  }
  for (const [id, width, height, z] of [['large', .5, .45, 4.16], ['small', .4, .4, 3.766]] as const) {
    scene.assets.push({ ...scene.assets[0], id, dimensions: [width, height, width], evidence: twinsUrl })
    scene.fixtures.push({ ...sofa, id, assetId: id, position: [3.84, 0, z] })
  }
  const before = structuredClone(scene)
  const couch = place(model, 0)
  const [pads, backs] = couch.actions
  assert.deepEqual([pads.kind, backs.kind], ['spread', 'bolsters'])
  assert.equal(couch.pick(model.getObjectByName('Left cushion')!, new Vector3()), backs)
  for (const index of [1, 2]) {
    const table = new Group()
    const [w, h] = scene.assets[index].dimensions
    const top = new Mesh(new BoxGeometry(w, .014, w).translate(0, h - .007, 0))
    top.name = 'Marble'
    table.add(top, Object.assign(new Group(), { name: 'Oak' }), Object.assign(new Group(), { name: 'Pads' }))
    const rig = place(table, index)
    assert.equal(rig.pick(top, new Vector3(w * .43, h, 0)).kind, 'coffee')
  }
  const base = buildWalkWorld(scene)
  const changes = new Map<FixtureAction, boolean>()
  const current = () => withFixtureStates(base, rigs, changes, new Set(changes.keys()))
  const aim = (x: number, z: number, height: number, toward: number) =>
    findFixtureTarget(current(), rigs, changes, { ...pose, x, z, yaw: -Math.PI / 2, pitch: Math.atan2(height - pose.eyeHeight, toward - x) })!
  const bedTarget = () => aim(3.14, 3.56, .36, 4.83)
  function toggle(action: FixtureAction) {
    if (changes.has(action)) changes.delete(action)
    else changes.set(action, true)
    action.sample!(Number(changes.has(action)))
  }
  assert.equal(bedTarget().blocked, 'table')
  const small = aim(2.77, 3.766, .4, 3.84)
  assert.equal(small.action.kind, 'separate')
  assert.equal(small.blocked, null)
  toggle(small.action)
  assert.equal(bedTarget().blocked, 'table')
  const large = aim(2.73, 4.16, .45, 3.84)
  assert.equal(large.action.kind, 'moveTable')
  assert.equal(large.blocked, null)
  toggle(large.action)
  assert.equal(bedTarget().action, pads)
  assert.equal(bedTarget().blocked, null)
  toggle(backs)
  assert.equal(couch.pick(model, new Vector3(-.84, .36, 0)), backs)
  assert.equal(model.getObjectByName('Backrests')!.visible, false)
  assert.equal(fabric.material.aoMapIntensity, 0)
  toggle(pads)
  assert.equal(isWalkPositionFree(current(), [4, 3.56]), false)
  assert.equal(model.getObjectByName('Second mattress')!.position.z, 1)
  toggle(backs)
  assert.equal(fabric.material.aoMapIntensity, 0)
  toggle(pads)
  assert.equal(fabric.material.aoMapIntensity, .8)
  toggle(large.action)
  toggle(small.action)
  assert.equal(current(), base)
  for (const rig of rigs.values()) rig.dispose()
  assert.equal(fabric.material, cloth)
  assert.equal(fabric.visible, true)
  assert.deepEqual(scene, before)
})

for (const initial of couchieModes) test(`one interaction cycles every Couchie mode from ${initial} and releases the floor on return`, () => {
  const size: XYZ = [...couchieDimensions[initial]]
  const scene = sample(size)
  const before = structuredClone(scene)
  const model = new Group(), parent = new Group()
  parent.add(model)
  parent.position.set(...scene.fixtures[0].position)
  const spread = size[2] === 2, bare = size[1] <= .36
  const cloth = new MeshStandardMaterial({ name: 'Wine ribbed velour', aoMapIntensity: .85 })
  const pad = (front: boolean) => new BoxGeometry(1.98, .178, .98)
    .translate(0, !spread && front ? .27 : .09, spread ? front ? .5 : -.5 : 0)
  const fabric = new Mesh(mergeGeometries([pad(false), pad(true), ...bare ? [] : [-1, 1].map(side =>
    new BoxGeometry(.94, .36, .2).translate(side * .5, size[1] - .18, spread ? side * -.88 : -.39))]), cloth)
  fabric.name = 'Upholstery'
  model.add(fabric)
  const rig = buildFixtureRig(model, scene.fixtures[0], scene.assets[0])
  const rigs = new Map([['item', rig]])
  const changes = new Map<FixtureAction, boolean>()
  const base = buildWalkWorld(scene)
  const aim = { ...pose, z: 4 - size[2] / 2 + .5 }
  const current = () => withFixtureStates(base, rigs, changes, new Set(changes.keys()))
  const backrests = model.getObjectByName('Backrests')!
  assert.equal(backrests.visible, !bare)
  for (let i = 0; i < 8; i++) {
    const mode = couchieModes[(couchieModes.indexOf(initial) + i) % 4]
    const next = couchieModes[(couchieModes.indexOf(mode) + 1) % 4]
    const result = findFixtureTarget(current(), rigs, changes, aim, i % 2 ? 'item' : undefined)!
    assert.equal(result.mode, mode)
    assert.equal(result.nextMode, next)
    assert.equal(result.blocked, null)
    if (mode === 'sofa') {
      const obstruction = findFixtureTarget(current(), rigs, changes, { ...aim, x: 4, z: aim.z + 1.1 }, 'item')
      assert.equal(obstruction?.blocked, 'visitor')
    }
    const { action, open } = result
    changes.set(action, !open)
    action.sample!(.5)
    const moving = withFixtureStates(base, rigs, changes, new Set([...changes.keys()].filter(a => a !== action)))
    assert.equal(isWalkPositionFree(moving, [4, aim.z + 1]), mode === 'single')
    action.sample!(Number(!open))
    if (open) changes.delete(action)
    const [, height, depth] = couchieDimensions[next]
    const box = current().staticBlockers.find(box => box.fixtureId === 'item')!
    assert.ok(Math.abs(box.top - height) < 1e-6)
    assert.equal(box.halfDepth * 2, depth)
    assert.equal(box.center[1] - box.halfDepth, 4 - size[2] / 2)
    assert.equal(backrests.visible, height > .36)
    assert.equal(isWalkPositionFree(current(), [4, aim.z + 1]), depth === 1)
    if (i < 4) {
      const field = bakeInteriorLight(scene, {}, fixtureContacts(rigs, new Set(changes.keys())))
      const index = Math.floor((aim.z + 1 - field.top) * field.scale) * field.width + Math.floor((4 - field.left) * field.scale)
      assert.equal(field.pixels[index * 4] > 100, depth === 2, 'The contact shadow must follow the unfolded pad')
    }
    assert.equal(fabric.material.aoMapIntensity, next === initial ? .85 : 0)
  }
  assert.equal(current(), base)
  rig.dispose()
  assert.deepEqual(model.children, [fabric])
  assert.equal(fabric.material, cloth)
  assert.equal(fabric.visible, true)
  assert.deepEqual(scene, before)
})

test('the visit separates fitted furniture by physical size with attached handles and true tap outlets', () => {
  const cases: [string, string, XYZ, number, number, number?][] = [
    ['k-sink', 'sink-cabinet', [1.01, 1.05, .61], .015, 2],
    ['k-sink', 'sink-cabinet', [.64, 1.05, .61], .015, 1, -.12],
    ['k-prep', 'base-cabinet', [.48, .90, .60], .015, 1],
    ['k-drawers', 'base-cabinet', [.58, .90, .60], .015, 3],
    ['k-south-cabinet', 'base-cabinet', [.72, .9, .58], .015, 2],
    ['k-upper', 'wall-cabinet', [.81, .61, .325], 1.4, 2],
    ['b-vanity', 'bathroom-vanity', [.66, .895, .52], .12, 2],
  ]
  for (const [id, assetId, dimensions, y, count, offset] of cases) {
    const fixture = { ...original.fixtures[0], assetId, id, dimensions, position: [1, y, 1] as XYZ }
    const asset = original.assets.find(a => a.id === assetId)!
    const model = new Group()
    const inset: [number, number, number?] = [.82 * asset.dimensions[0] / dimensions[0], .48 * asset.dimensions[2] / dimensions[2], offset]
    for (const { surface, geometry } of fittedParts(fixture, asset, false, inset)!.finish()) {
      const mesh = new Mesh(geometry)
      mesh.name = surface
      model.add(mesh)
    }
    const scene = structuredClone(original)
    if (offset !== undefined) scene.apartment.walls.push({ ...scene.apartment.walls[0], id: 'kitchen-return' })
    const rig = buildFixtureRig(model, fixture, asset, undefined, true, scene)
    assert.deepEqual(rig.size, dimensions)
    const fronts = rig.actions.filter(a => a.kind === 'drawer' || a.kind === 'cabinet')
    assert.equal(fronts.length, count)
    if (count === 1) assert.equal(fronts[0].id, id === 'k-sink' ? 'Left door' : 'Right door')
    for (const front of fronts) {
      const group = model.getObjectByName(front.id)!
      assert.ok(group.getObjectByName('satin'), id + ' ' + front.id + ' handle')
      assert.ok(group.getObjectByName(id === 'b-vanity' ? 'enamel' : 'oak'))
      front.sample!(1)
      assert.ok(group.position.length() > .1)
      front.sample!(0)
    }
    if (id === 'k-sink' || id === 'b-vanity') {
      const outlet = model.getObjectByName('Water')!.children[0].position
      const target = id === 'k-sink' ? new Vector3((offset ?? 0) + .82 * .248, 1.018, -.48 * .38 + .108) : new Vector3(0, .854, -.086)
      assert.ok(outlet.distanceTo(target) < .0001, id)
    }
    rig.dispose()
    assert.ok(model.children.every(child => child.visible))
  }
})

test('every shipped GLB has visit actions, with all clone changes released on exit', async () => {
  const expected = {
    'base-cabinet': 3, 'sink-cabinet': 3, 'wall-cabinet': 2, 'bathroom-vanity': 3,
    'fridge-freezer': 2, 'oven-cooktop': 5, microwave: 1, 'washing-machine': 2, toilet: 1,
    'micke-v2': 3, 'hemnes-v2': 1, 'gladom-v2': 1, 'lomsk-v1': 2, 'ps2026-v1': 1,
    'dyvlinge-v3': 1, 'fagelfjallet-v2': 1, 'towel-rail': 1, boiler: 1, 'electrical-panel': 1, 'extractor-hood': 1,
    radiator: 1, 'glass-block-screen': 1, 'shower-tray': 1, 'low-table': 1, 'wall-mirror': 1, 'strandmon-v2': 1,
    'klippan-v2': 1, 'lisabo-v2': 1, 'kallax-v2': 1, 'marius-v2': 2, 'ekrar-v2': 1, 'mammut-v1': 2,
    'monstera-v1': 1, 'sansevieria-v1': 1, 'rodalm-v1': 1, 'fiskbo-v1': 1, 'elsystem-v1': 1, 'lohals-v1': 1,
    'varmblixt-v1': 1, 'parlhagg-v1': 1, 'konstrunda-v1': 1,
  }
  assert.deepEqual(Object.keys(expected).sort(), demoAssets.map(a => a.id).sort())
  const demo = sample()
  demo.apartment.id = 'demo-t3'
  for (const [id, count] of Object.entries(expected)) {
    const asset = demoAssets.find(a => a.id === id)!
    const file = await readFile(new URL('../../../apps/web/public' + asset.url, import.meta.url))
    const loader = new GLTFLoader()
    loader.register(({ json }) => ({ name: 'GeometryOnly', async beforeRoot() {
      json.materials = json.materials.map(({ name }: { name: string }) => ({ name }))
    } }))
    const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
    const model = scene.clone(true), nodes = model.children.length
    const originalGeometry = new Map()
    model.traverse(node => { if (node instanceof Mesh) originalGeometry.set(node, node.geometry) })
    const fixture = { ...demo.fixtures[0], id: id === 'shower-tray' ? 'b-shower' : 'demo-' + id, assetId: id }
    const rig = buildFixtureRig(model, fixture, asset, undefined, false, demo)
    assert.equal(rig.actions.length, count, id)
    assert.equal(new Set(rig.actions.map(a => a.id)).size, count, id)
    if (id === 'oven-cooktop') {
      for (const x of [-.143, .141]) for (const z of [-.137, .09]) {
        const zone = rig.pick(model, new Vector3(x, .88, z))
        assert.equal(zone.id, 'burner-' + (Number(x > 0) + 2 * Number(z > 0)))
        zone.sample!(1)
      }
      assert.equal(rig.pick(model, new Vector3(0, .6, .25)).kind, 'oven')
      assert.equal(model.children.filter(m => m instanceof Mesh && m.material.emissiveIntensity > 2).length, 4)
    }
    for (const action of rig.actions) {
      assert.equal(action.kind === 'measure', id === 'glass-block-screen', id)
      if (!action.sample) assert.ok(action.kind === 'mirror' || action.kind === 'picture', id)
      action.sample?.(1)
      const part = model.getObjectByName(action.id)
      if (part && part instanceof Group) assert.ok(part.children.some(node => node instanceof Mesh && node.geometry.index?.count), id + ' ' + action.id)
      if (id === 'ps2026-v1') {
        assert.ok(model.getObjectByName('Folding top')!.rotation.x > 1.5)
        assert.ok(model.getObjectByName('Axles')!.position.y > .04)
      }
      if (action.kind === 'hood') assert.ok(model.getObjectByName('Canopy')!.parent?.name === 'Swivel')
      if (action.kind === 'rug') {
        assert.ok([...originalGeometry.keys()].some(mesh => mesh.geometry.boundingBox?.max.y > .18), id)
      }
      action.sample?.(0)
    }
    rig.dispose()
    assert.equal(model.children.length, nodes, id)
    for (const [node, geometry] of originalGeometry) {
      assert.equal(node.geometry, geometry)
      assert.equal(node.visible, true)
    }
    assert.equal(scene.children.length, nodes, id)
  }
})
