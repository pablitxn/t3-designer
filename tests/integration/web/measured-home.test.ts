import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { defaultDesignCustomization, doorLeafSpan, HomeSurveySchema, ProjectSnapshotSchema, type HomeSurvey } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { demoAssets, defaultDemoFixtures } from '../../../apps/web/src/data/demo-catalog.ts'
import { previewLayout } from '../../../apps/web/src/data/demo-preview.ts'
import { addPartition, duplicateArchitecture, duplicateLayout, getActiveArchitecture, getActiveLayout, removeFixture, selectArchitecture, selectLayout, tryModelInCopy, updateCustomization, updateFixture } from '../../../apps/web/src/editor/model.ts'
import { applyRenovation, availableRenovations } from '../../../apps/web/src/editor/renovations.ts'
import { wardrobeSlot } from '../../../apps/web/src/lib/wardrobe-slot.ts'
import { fixtureBounds, fixtureScale, floorFinishOffset, showerLanding } from '../../../apps/web/src/lib/fixture-sizing.ts'
import { visitProfile, roomMode } from '../../../apps/web/src/components/visit/context.ts'
import { fittedParts, slots } from '../../../apps/web/src/components/visit/fitted-parts.ts'
import { beddingGeometry } from '../../../apps/web/src/components/visit/bedding.ts'
import { bathroom, bathroomCounter, installedSlot, kitchenReturns, toilet } from '../../../apps/web/src/components/visit/services.ts'
import { Parts } from '../../../apps/web/src/components/visit/parts.ts'
import { boilerBacking, fitInsert, worktopInset } from '../../../apps/web/src/lib/worktop.ts'
import { roomEdges } from '../../../apps/web/src/private/survey/furnish.ts'
import { areaComparisons, clearances, comparisons, confirmReading, estimated, fridgeGap, readings, revisedSurvey, roomReadings, type Spans } from '../../../apps/web/src/private/survey/measurements.ts'
import { starterSurvey } from '../../../apps/web/src/private/survey/starter.ts'
import { applySurvey, furnishedTemplate } from '../../../apps/web/src/private/survey/model.ts'
import { checkedNote, remaining } from '../../../apps/web/src/private/survey/projections.ts'
import { buildWalkWorld, findWalkSpawn, frameWalkRoom, initialWalkDoorStates, isWalkPositionFree, openingHitsDoor } from '../../../apps/web/src/walkthrough/navigation.ts'
import { demoServiceView, renovationView, withShowerStep } from '../../../apps/web/src/walkthrough/demo-service-view.ts'
import { dimensions } from '../../../apps/web/src/private/studio/spatial.ts'
import { planWalkRoute } from '../../../apps/web/src/walkthrough/route.ts'

// Synthetic clear dimensions. Keep private visit records out of the repository.
const example = {
  smallDoorRight: 145, smallRadiatorDepth: 14, smallRadiatorLeft: 81, upperHeight: 65,
  largeClearWidth: 127, largeClearHeight: 140, smallClearWidth: 120, smallClearHeight: 137,
  largeWidth: 340, largeDepth: 365, largeHeight: 275, largeFrameWidth: 150, largeFrameHeight: 160, largeSill: 76, largeLeft: 85, largeRight: 103,
  smallWidth: 260, smallDepth: 360, smallHeight: 265, smallFrameWidth: 140, smallFrameHeight: 160, smallSill: 75, smallLeft: 60, smallRight: 60,
  smallDoorWidth: 77, smallDoorHeight: 205, smallRadiatorWidth: 90, smallRadiatorHeight: 52, smallRadiatorBase: 12,
  closetWidth: 100, closetDepth: 115, closetHeight: 225, closetLeaf: 67,
  livingWidth: 335, livingMinimum: 300, livingDepth: 555, livingHeight: 268, balconyFrameWidth: 180, balconyFrameHeight: 220, balconySill: 10, balconySide: 74, balconyHead: 38,
  livingRadiatorWidth: 120, livingRadiatorHeight: 55, livingRadiatorDepth: 15, livingRadiatorTop: 79,
  kitchenWidth: 205, kitchenEffective: 200, kitchenLength: 240, kitchenHeight: 271, kitchenFrameWidth: 84, kitchenFrameHeight: 130, kitchenSill: 110, kitchenLeft: 68,
  frameGap: 179, facadeSpan: 590, counterWindow: 41, counterSink: 62, counterCooktop: 60, counterHeight: 90, sinkWidth: 82, sinkDepth: 48,
  cooktopWidth: 60, cooktopDepth: 51, boilerWidth: 40, boilerHeight: 70, boilerDepth: 30, boilerSide: 9, boilerHead: 50,
  hallDepth: 107, wcWidth: 86, wcDepth: 114, balconyWidth: 230, balconyDepth: 65,
} satisfies Partial<Spans>
function survey(): HomeSurvey {
  return HomeSurveySchema.parse({
    version: 1, title: 'Field worksheet', unit: 'cm', sources: ['Field notes'], corrections: [],
    records: [{ section: 'Living room', label: 'Column length', value: null, source: 'Field notes', note: 'Corner unknown', kind: 'pending' }],
    inputs: Object.fromEntries(Object.entries(example).map(([key, cm]) => [key, { cm, status: 'provisional', source: 'Example' }])),
  })
}
function template() {
  const snapshot = buildProjectSnapshot()
  snapshot.apartment = { ...snapshot.apartment, id: 't3-template' }
  return furnishedTemplate(snapshot)
}
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} vs ${expected}`)

function visitTemplate() {
  const measured = applySurvey(template(), survey())
  const prior = duplicateLayout(selectLayout(measured, 'guest'), 'option', 'Guest study')
  const copy = duplicateArchitecture(prior, 'visit', 'Field visit')
  return { prior, scene: applySurvey(copy, survey(), 'visit') }
}

function serviceSurvey() {
  const values = {
    bathAisleWidth: 84, bathAisleLength: 220, showerClearance: 100, showerWidth: 90, showerDepth: 81,
    showerStep: 23, vanityWidth: 119, vanityDepth: 57, bathDoorFrame: 82, bathDoorLeaf: 68,
    wcShortDepth: 99, wcReturnWidth: 36,
  }
  const data = survey()
  Object.assign(data.inputs, Object.fromEntries(Object.entries(values).map(([key, cm]) => [
    key, { cm, status: 'measured', source: 'Example' },
  ])))
  return HomeSurveySchema.parse(data)
}

function kitchenSurvey(data = survey()) {
  const values = { boilerReturnLength: 100, boilerReturnDepth: 38, boilerSinkGap: 54, counterPrep: 46, boilerClearance: 61 }
  for (const [key, cm] of Object.entries(values)) {
    Object.assign(data.inputs, { [key]: { cm, status: key === 'counterPrep' ? 'provisional' : 'measured', source: 'Example' } })
  }
  return HomeSurveySchema.parse(data)
}

test('the boiler mounts on the finished face and the sink and hob follow both corners across all layouts', () => {
  const { prior, scene } = visitTemplate()
  for (const before of [prior, scene]) for (const base of [survey(), serviceSurvey()]) {
    const original = applySurvey(before, base)
    const data = kitchenSurvey(base)
    const fitted = applySurvey(original, data)
    const face = boilerBacking(fitted.apartment)!
    const shared = fitted.apartment.walls.find(w => w.id === 'bathroom-south')!
    close(face.north, shared.from[1] + shared.thickness / 2)
    close(face.west, .09)
    close(face.front - face.west, .38)
    close(face.shoulder - face.north, 1)
    assert.equal(fitted.apartment.rooms.find(r => r.id === 'kitchen')!.polygon.length, 6)
    assert.equal(fitted.apartment.floorRegions!.filter(r => r.id === 'kitchen-void').length, 1)
    assert.ok(!areaComparisons(fitted, data).some(row => row.id === 'kitchen'))
    assert.deepEqual(clearances(readings(data)), { aisle: 104, effective: 99, recess: 105, ledge: 24, margin: 3, projection: 35 })
    const spans = dimensions(fitted, data, 'kitchen', null, String)
    for (const key of ['boilerReturnLength', 'boilerReturnDepth'] as const) {
      const line = spans.find(l => l.key === key)!
      close(Math.hypot(line.end[0] - line.start[0], line.end[2] - line.start[2]), readings(data)[key] / 100)
      assert.equal(line.approximate, false)
    }
    for (const layout of getActiveArchitecture(original).layouts) {
      const current = selectLayout(fitted, layout.id)
      const other = (items: typeof current.fixtures) => items.filter(f => f.roomId !== 'kitchen')
      assert.deepEqual(other(current.fixtures), other(layout.fixtures))
      const item = (id: string) => current.fixtures.find(i => i.id === id)!
      const bounds = (id: string) => fixtureBounds(item(id), item(id).dimensions!)
      const sink = bounds('k-sink'), boiler = bounds('k-boiler'), oven = bounds('k-oven'), prep = bounds('k-prep')
      close(boiler.bottom - prep.top, .61)
      close(boiler.west, face.front)
      close(boiler.north - face.north, .09)
      close(boiler.east - face.front, .30)
      close(face.height - boiler.top, .50)
      close(item('k-boiler').rotation, Math.PI / 2)
      close(sink.north, face.shoulder)
      close(sink.south, bounds('k-south-cabinet').north)
      close(sink.east - face.front, .24)
      const inset = worktopInset(current, item('k-sink'))!
      const rim = item('k-sink').position[2] - inset[2]! - .82 / 2
      close(rim - boiler.south, .54)
      close(rim - face.shoulder, .03)
      close(bounds('k-upper').north - face.shoulder, .01)
      close(oven.west - sink.east, .46)
      close(prep.west, sink.east)
      close(prep.east, oven.west)
      close(oven.east, bounds('k-drawers').west)
      close(item('k-hood').position[0], item('k-oven').position[0])
      assert.ok(boiler.east < bounds('k-hood').west)
      assert.equal(current.fixtures.filter(f => f.id === 'k-prep').length, 1)
    }
    const restored = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(fitted)))
    assert.deepEqual(applySurvey(restored, data), restored)
    const profile = visitProfile(fitted.apartment, false)
    assert.equal(roomMode(profile, 'kitchen'), 'full')
    if (before === prior && !base.inputs.bathAisleWidth) assert.equal(roomMode(profile, 'bathroom'), null)
    const revised = applySurvey(restored, revisedSurvey(data, { largeHeight: 280, boilerReturnDepth: 40, counterPrep: 49 }))
    const position = (s: typeof fitted, id: string) => s.fixtures.find(f => f.id === id)!.position
    close(position(revised, 'k-boiler')[0] - position(fitted, 'k-boiler')[0], .02)
    close(position(revised, 'k-oven')[0] - position(fitted, 'k-oven')[0], .03)
    assert.deepEqual(position(revised, 'k-sink'), position(fitted, 'k-sink'))
    assert.ok(estimated(data, 'counterPrep'))
    assert.ok(!estimated(getActiveArchitecture(revised).survey!, 'counterPrep'))
  }
})

test('the boiler clearance drives the casing and a derived ceiling until a direct reading arrives', () => {
  const data = kitchenSurvey()
  data.inputs.kitchenHeight!.status = 'derived'
  const first = applySurvey(template(), data)
  const raised = revisedSurvey(data, { boilerClearance: 64, counterHeight: 91 })
  const second = applySurvey(first, raised)
  const fixture = second.fixtures.find(f => f.id === 'k-boiler')!
  close(fixture.position[1], 1.55)
  close(boilerBacking(second.apartment)!.height, 2.75)
  assert.equal(estimated(raised, 'kitchenHeight'), true)
  assert.equal(readings(confirmReading(raised, 'kitchenHeight')).kitchenHeight, 275)
  const measured = revisedSurvey(raised, { kitchenHeight: 278 })
  const final = applySurvey(second, measured)
  close(boilerBacking(final.apartment)!.height, 2.78)
  close(final.fixtures.find(f => f.id === 'k-boiler')!.position[1], 1.55)
  assert.deepEqual(comparisons(readings(measured)).boiler, [275, 278])
  assert.equal(measured.inputs.kitchenHeight!.cm, 271)
})

test('a kitchen refit keeps a missing fridge and a replacement oven without losing the stone returns', () => {
  const scene = removeFixture(visitTemplate().scene, 'k-fridge')
  const trial = tryModelInCopy(scene, 'trial', 'Cabinet', 'base-cabinet', { replaceId: 'k-oven' })
  const data = kitchenSurvey()
  const fitted = applySurvey(trial, data)
  const revised = applySurvey(fitted, revisedSurvey(data, { boilerReturnLength: 99, boilerSinkGap: 53 }))
  assert.ok(!revised.fixtures.some(f => f.id === 'k-fridge'))
  assert.equal(revised.fixtures.find(f => f.id === 'k-oven')!.assetId, 'base-cabinet')
  const counter = new Parts()
  kitchenReturns(counter, revised.fixtures, false, false, revised.apartment)
  assert.ok(counter.finish().some(b => b.surface === 'stone'))
  const source = selectLayout(revised, 'home')
  assert.equal(source.fixtures.find(f => f.id === 'k-oven')!.assetId, 'oven-cooktop')
  assert.ok(source.fixtures.some(f => f.id === 'k-fridge'))
})

test('the shallow ledge meets the backing without stone behind it in both kitchen finishes and cutaways', () => {
  const scene = applySurvey(visitTemplate().scene, kitchenSurvey())
  const { front, shoulder } = boilerBacking(scene.apartment)!
  for (const cutaway of [false, true]) for (const terrazzo of [false, true]) {
    const counter = new Parts()
    kitchenReturns(counter, scene.fixtures, cutaway, terrazzo, scene.apartment)
    const batches = counter.finish()
    const stone = new Mesh(batches.find(b => b.surface === (terrazzo ? 'terrazzo' : 'stone'))!.geometry, new MeshBasicMaterial())
    const height = (x: number) => new Raycaster(new Vector3(x, 2, shoulder - .16), new Vector3(0, -1, 0))
      .intersectObject(stone)[0]?.point.y
    assert.equal(height(front - .02), undefined)
    for (const offset of [.025, .235]) assert.ok(Math.abs(height(front + offset) - .90) < 1e-6)
    assert.equal(height(front + .25), undefined)
    stone.material.dispose()
    for (const batch of batches) checkMesh(batch.geometry)
    for (const id of ['k-sink', 'k-upper', 'k-prep']) {
      const fixture = scene.fixtures.find(f => f.id === id)!
      const asset = scene.assets.find(a => a.id === fixture.assetId)!
      const parts = fittedParts(fixture, asset, cutaway, worktopInset(scene, fixture), terrazzo, true)!
      for (const batch of parts.finish()) checkMesh(batch.geometry)
    }
  }
})

test('partial returns and incompatible cabinets, worktops and overhead appliances never replace a valid plan', () => {
  const data = kitchenSurvey()
  const partial = structuredClone(data)
  delete partial.inputs.boilerReturnDepth
  assert.ok(!HomeSurveySchema.safeParse(partial).success)
  const scene = applySurvey(template(), data)
  const original = structuredClone(scene)
  for (const edit of [{ boilerReturnLength: 59 }, { boilerReturnLength: 104 }, { boilerReturnDepth: 62 },
    { boilerSinkGap: 49 }, { boilerSinkGap: 80 }, { boilerSide: 82 }, { boilerDepth: 78 }, { counterPrep: 3 },
    { counterPrep: 90 }, { sinkDepth: 64 }, { sinkWidth: 111 }, { counterWindow: 83 }, { boilerClearance: 0 }, { boilerClearance: 8 },
    { boilerClearance: 117 }]) {
    assert.throws(() => applySurvey(scene, revisedSurvey(data, edit)), RangeError)
  }
  assert.deepEqual(scene, original)
})

test('measured service clearances survive refits, serialization and unrelated edits across layouts', () => {
  const data = serviceSurvey()
  const { prior, scene } = visitTemplate()
  for (const before of [prior, scene]) {
    const fitted = applySurvey(before, data)
    const kitchen = (items: typeof fitted.fixtures) => items.filter(f => f.roomId === 'kitchen')
    const original = getActiveArchitecture(before)
    assert.equal(getActiveArchitecture(fitted).layouts.length, original.layouts.length)
    for (const layout of original.layouts) {
      const current = selectLayout(fitted, layout.id)
      assert.deepEqual(kitchen(current.fixtures), kitchen(layout.fixtures))
      const slot = (id: string) => {
        const f = current.fixtures.find(i => i.id === id)!
        return fixtureBounds(f, f.dimensions ?? current.assets.find(a => a.id === f.assetId)!.dimensions)
      }
      const tray = slot('b-shower'), counter = slot('b-vanity'), washer = slot('b-washer'), screen = slot('b-glass')
      const wall = (id: string) => current.apartment.walls.find(w => w.id === id)!
      const east = wall('service-spine').from[0] - .05, start = wall('entrance-service').from[1] + .05
      const shared = wall('bathroom-south')
      close(shared.from[1] - shared.thickness / 2 - start, 2.20)
      close(wall('exterior-south').from[1] - .09 - shared.from[1] - shared.thickness / 2, 2.05)
      close(tray.south - tray.north, .90)
      close(tray.east - tray.west, .81)
      close(tray.top - floorFinishOffset, .23)
      close(east - tray.east, 1)
      close(east - counter.east, .84)
      close(counter.east - counter.west, .57)
      close(counter.south - washer.north, 1.19)
      close(slot('b-mirror').south - slot('b-mirror').north, 1.19)
      close(screen.north, counter.south)
      close(screen.south, tray.north)
      const slab = bathroomCounter(current.fixtures).finish()[0].geometry.boundingBox!
      assert.ok(Math.abs(slab.max.x - slab.min.x - 1.19) < 1e-6 && Math.abs(slab.max.z - slab.min.z - .57) < 1e-6)
      const projection = wall('wc-back-return')
      close(projection.from[1] - projection.thickness / 2 - start, .99)
      close(projection.to[0] - projection.from[0], .36)
      close(projection.from[1] + projection.thickness / 2 - start, 1.14)
      const door = current.apartment.doors.find(d => d.id === 'bathroom-entry')!
      close(door.frameWidth!, .82)
      close(doorLeafSpan(door).width, .68)
      const walk = buildWalkWorld(current).doors.find(d => d.id === door.id)!
      close(walk.leaf!.width, .68)
      close(walk.leaf!.hinge[0], door.offset + doorLeafSpan(door).hinge)
    }
    const restored = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(fitted)))
    assert.deepEqual(applySurvey(restored, data), restored)
    const revised = applySurvey(restored, revisedSurvey(data, { largeHeight: 280, showerStep: 25 }))
    close(revised.fixtures.find(i => i.id === 'b-shower')!.dimensions![1], .25)
    assert.deepEqual(kitchen(revised.fixtures), kitchen(before.fixtures))
    const fmt = (v: number[]) => v.map(n => Math.round(n * 100)).join(' x ')
    const labels = roomReadings(data, fmt, 'Missing', 'Aisle')
    assert.equal(labels.bathroom, 'Aisle 84 x 220')
    assert.equal(labels.wc, '≈ 86 x 99 / ≈ 114')
    assert.ok(!areaComparisons(fitted, data).some(row => row.id === 'wc'))
    for (const [room, expected] of [['bathroom', [84, 100, 220]], ['wc', [86, 99, 114]]] as const) {
      const lines = dimensions(fitted, data, room, null, String)
      assert.deepEqual(lines.map(l => Math.round(100 * Math.hypot(l.start[0] - l.end[0], l.start[2] - l.end[2]))), expected)
    }
  }
})

test('the measured bathroom reuses the visit fittings without changing the catalog kitchen or legacy finishes', () => {
  const { prior, scene } = visitTemplate()
  const measured = applySurvey(prior, serviceSurvey())
  for (const cutaway of [true, false]) {
    const mode = cutaway ? 'cutaway' : 'full'
    assert.equal(visitProfile(prior.apartment, cutaway), null)
    const profile = visitProfile(measured.apartment, cutaway)
    assert.equal(roomMode(profile, 'bathroom'), mode)
    assert.equal(roomMode(profile, 'wc'), mode)
    assert.equal(roomMode(profile, 'kitchen'), null)
    assert.equal(roomMode(profile), null)
    assert.equal(roomMode(visitProfile(scene.apartment, cutaway), 'kitchen'), mode)
  }
})

test('incomplete or incompatible service surveys fail without changing the existing scene', () => {
  const data = serviceSurvey(), { scene } = visitTemplate()
  const partial = structuredClone(data)
  delete partial.inputs.showerStep
  assert.equal(HomeSurveySchema.safeParse(partial).success, false)
  const prior = structuredClone(scene)
  for (const edit of [{ bathDoorLeaf: 87 }, { bathDoorFrame: 100 }, { wcShortDepth: 117 }, { wcReturnWidth: 90 },
    { bathAisleLength: 240 }, { vanityWidth: 133 }, { showerDepth: 185 }, { showerStep: 0 }, { showerClearance: 178 }]) {
    assert.throws(() => applySurvey(scene, revisedSurvey(data, edit)), RangeError)
  }
  assert.deepEqual(scene, prior)
})

test('a visit is isolated from the measured plan, retains extra layouts and recalibrates without duplicating installations', () => {
  const { prior, scene } = visitTemplate()
  assert.equal(scene.apartment.id, 't3-visit')
  assert.deepEqual(scene.editor.architectures.slice(0, -1), prior.editor.architectures)
  assert.deepEqual(selectArchitecture(scene, 'measured-home').fixtures, prior.fixtures)
  assert.deepEqual(getActiveArchitecture(scene).layouts.map(l => l.id), ['current', 'home', 'guest', 'option'])
  const restored = applySurvey(ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(scene))), survey())
  for (const layout of getActiveArchitecture(restored).layouts) {
    assert.deepEqual(layout.fixtures, selectLayout(scene, layout.id).fixtures)
    assert.equal(layout.fixtures.filter(f => f.roomId === 'closet').length, 2)
    assert.equal(new Set(layout.fixtures.map(f => f.id)).size, layout.fixtures.length)
  }
  const corrected = applySurvey(restored, revisedSurvey(survey(), { smallRadiatorWidth: 84, closetWidth: 108 }))
  assert.equal(corrected.apartment.id, 't3-visit')
  close(corrected.fixtures.find(f => f.id === 'bedroom-2-radiator')!.dimensions![0], .84)
  close(corrected.fixtures.find(f => f.id === 'closet-rack')!.dimensions![0], 1.08 - .048)
  assert.deepEqual(corrected.editor.architectures.slice(0, -1), prior.editor.architectures)
})

test('a renovation refits a clear projection wall and keeps the original plumbing, lighting and layouts intact', () => {
  const data = survey()
  const projected = applySurvey(template(), { ...data, projections: [{
    id: 'return', label: 'Corner return', roomId: 'bedroom-1', side: 'left', mounting: 'floor',
    depth: 30, length: 95, offset: example.largeDepth - 95, height: null, source: 'Example',
  }] }, 'visit')
  // The furnished layout puts a headboard in the proposed cabinet volume.
  assert.ok(!availableRenovations(projected).wardrobe)
  const base = defaultDesignCustomization()
  base.lighting.naturalEnabled = false
  base.floors.living = { material: 'parquet', color: '#b7a283' }
  const scene = updateCustomization(selectLayout(projected, 'current'), base)
  const prior = structuredClone(scene)
  const renovations = availableRenovations(scene)
  assert.deepEqual(renovations, { backlitMirror: true, bathroomTerrazzo: true, kitchenTerrazzo: true, wardrobe: true })
  const slot = wardrobeSlot(scene.apartment)!
  close(slot.nicheWidth, .833)
  close(slot.projectionDepth, .302)
  const proposal = { renovations, floors: { kitchen: { material: 'ivory-tile', color: '#c4b38d' } } } as const
  const copy = applyRenovation(scene, 'trial', 'Test', proposal)
  const saved = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(copy)))
  assert.deepEqual(scene, prior)
  assert.deepEqual(saved.fixtures, scene.fixtures)
  assert.deepEqual(saved.apartment, scene.apartment)
  assert.deepEqual(getActiveArchitecture(saved).layouts.slice(0, -1), getActiveArchitecture(scene).layouts)
  assert.deepEqual(saved.customization, { ...base, floors: { ...base.floors, ...proposal.floors }, renovations })
  const second = applyRenovation(saved, 'second', 'Test', { renovations: { ...renovations, wardrobe: false }, floors: {} })
  assert.equal(getActiveLayout(second).name, 'Test 2')
  assert.deepEqual(selectLayout(second, 'current').customization, base)
  const world = buildWalkWorld(saved)
  const point: [number, number] = [slot.east - .12, slot.north + 1.4]
  assert.ok(isWalkPositionFree(buildWalkWorld(second), point))
  assert.ok(!isWalkPositionFree(world, point))
  assert.ok(!isWalkPositionFree(buildWalkWorld(scene, undefined, undefined, true), point))
  for (const id of ['bedroom-1', 'bathroom', 'kitchen']) {
    const view = renovationView(world, id, saved, 1.65)!
    assert.ok(isWalkPositionFree(world, view.position))
    assert.deepEqual(renovationView(buildWalkWorld(scene), id, scene, 1.65), view)
  }
})

test('a visit compares furniture from a consistent view and reframes when a new object occupies it', () => {
  const { scene } = visitTemplate()
  for (const id of ['living', 'bedroom-1', 'bedroom-2']) {
    const views = getActiveArchitecture(scene).layouts.map(layout => {
      const design = selectLayout(scene, layout.id)
      const world = buildWalkWorld(design)
      const room = world.rooms.find(r => r.id === id)!
      const view = frameWalkRoom(world, room, design, 1.65, findWalkSpawn(world, id)!)
      assert.ok(isWalkPositionFree(world, view.position))
      assert.ok(view.pitch! < -.22)
      const box = { center: view.position, halfWidth: .16, halfDepth: .16, bottom: 0, top: 2, sin: 0, cos: 1 }
      const occupied = { ...world, blockers: [...world.blockers, box] }
      const other = frameWalkRoom(occupied, room, design, 1.65, findWalkSpawn(occupied, id)!)
      assert.notDeepEqual(other.position, view.position)
      assert.ok(isWalkPositionFree(occupied, other.position))
      return view
    })
    for (const view of views) assert.deepEqual(view, views[0])
  }
})

test('opposing doors share the hall clearance and become independent when the landing is deep enough', () => {
  const { scene } = visitTemplate()
  const data = revisedSurvey(survey(), { kitchenLength: 255, largeWidth: 306 })
  const narrow = applySurvey(scene, data), world = buildWalkWorld(narrow)
  assert.equal(narrow.apartment.doors.find(d => d.id === 'main-entry')?.wallId, 'exterior-entrance-north')
  const states = { ...initialWalkDoorStates(narrow), 'main-entry': 0, 'wc-entry': 1 }
  assert.ok(openingHitsDoor(world, states, 'main-entry'))
  assert.ok(openingHitsDoor(world, { ...states, 'main-entry': 1, 'wc-entry': 0 }, 'wc-entry'))
  assert.ok(!openingHitsDoor(world, { ...states, 'wc-entry': 0 }, 'main-entry'))
  assert.ok(!openingHitsDoor(world, { ...states, 'bedroom-2-entry': 0 }, 'bedroom-2-entry'))
  const deep = applySurvey(narrow, revisedSurvey(data, { hallDepth: 138, livingDepth: 596 }))
  assert.ok(!openingHitsDoor(buildWalkWorld(deep), states, 'main-entry'))
})

test('the raised shower and its screen share an edge and the walk surface ends at the fitted rim', () => {
  const { scene } = visitTemplate()
  const tray = scene.fixtures.find(f => f.id === 'b-shower')!
  const bounds = fixtureBounds(tray, tray.dimensions!)
  const screen = installedSlot(scene.fixtures, 'b-glass', 'glass-block-screen')!
  close(screen.east, bounds.east)
  close(screen.south, bounds.north)
  close(screen.top, scene.apartment.floorRegions!.find(r => r.id === 'bathroom')!.ceilingElevation)
  const landing = showerLanding(scene.fixtures)!
  close(landing.top, bounds.top)
  const world = withShowerStep(buildWalkWorld(scene), scene.fixtures)
  const step = world.blockers.at(-1)!
  close(step.center[0] - step.halfWidth, bounds.west)
  close(step.center[0] + step.halfWidth, bounds.east)
  close(step.center[1] + step.halfDepth, bounds.south)
  close(step.top, bounds.top)
  const storage = demoServiceView(world, 'closet', 1.65, true, true)!
  assert.ok(storage && isWalkPositionFree(world, storage.position))
  assert.ok(storage.position[0] < roomEdges(scene.apartment, 'closet').west)
  assert.equal(storage.yaw, -Math.PI / 2)
})

function checkMesh(geometry: BufferGeometry) {
  const count = geometry.getAttribute('position').count
  assert.ok(count > 0)
  for (const name of ['position', 'normal', 'color', ...geometry.hasAttribute('uv') ? ['uv'] : []]) {
    const attr = geometry.getAttribute(name)
    assert.equal(attr.count, count)
    assert.ok(attr.array.every(Number.isFinite), name)
  }
  geometry.computeBoundingBox()
  assert.ok(!geometry.boundingBox!.isEmpty())
  geometry.dispose()
}

test('bathroom trim, pulls and anti-slip ridges stay inside the finished fixture dimensions', () => {
  const scene = applySurvey(template(), serviceSurvey())
  for (const cutaway of [false, true]) {
    for (const id of ['b-vanity', 'b-shower', 'b-glass']) {
      const fixture = scene.fixtures.find(f => f.id === id)!
      const asset = scene.assets.find(a => a.id === fixture.assetId)!
      const sizes = [fixture.dimensions!]
      if (id === 'b-shower') sizes.push([.63, .18, .95], [1.12, .21, .64])
      for (const dimensions of sizes) {
        const [width, height, depth] = dimensions
        const batches = fittedParts({ ...fixture, dimensions }, asset, cutaway)!.finish()
        assert.ok(batches.length)
        const tolerance = 1e-6
        for (const { surface, geometry } of batches) {
          const { min, max } = geometry.boundingBox!
          const label = id + ' ' + surface
          assert.ok(min.x >= -width / 2 - tolerance && max.x <= width / 2 + tolerance, label + ' width')
          assert.ok(min.z >= -depth / 2 - tolerance && max.z <= depth / 2 + tolerance, label + ' depth')
          assert.ok(min.y >= -tolerance && max.y <= height + tolerance, label + ' height')
          if (id === 'b-shower' && surface === 'enamel') {
            assert.ok(Math.abs(max.y - height) < tolerance)
            assert.ok(Math.abs(max.x - min.x - width) < tolerance && Math.abs(max.z - min.z - depth) < tolerance)
          }
          checkMesh(geometry)
        }
      }
    }
  }
})

test('all fitted models produce finite meshes in full and cutaway views and group draws by finish', () => {
  const { scene } = visitTemplate()
  const stepped = applySurvey(scene, kitchenSurvey())
  for (const cutaway of [false, true]) {
    for (const [id, model] of Object.entries(slots)) {
      const current = id === 'k-prep' ? stepped : scene
      const fixture = current.fixtures.find(f => f.id === id)!
      const asset = current.assets.find(a => a.id === fixture.assetId)!
      assert.equal(asset.id, model)
      const parts = fittedParts(fixture, asset, cutaway, worktopInset(current, fixture))!
      const batches = parts.finish()
      assert.ok(batches.length > 0 && batches.length <= 6, id)
      assert.equal(new Set(batches.map(b => b.surface)).size, batches.length)
      assert.equal(parts.finish(), batches)
      for (const batch of batches) checkMesh(batch.geometry)
    }
    const room = new Parts()
    bathroom(room, scene.apartment, scene.fixtures, cutaway)
    toilet(room, scene.apartment, scene.fixtures, cutaway)
    kitchenReturns(room, scene.fixtures, cutaway)
    for (const batch of room.finish()) checkMesh(batch.geometry)
  }
  const counter = bathroomCounter(scene.fixtures).finish()
  assert.ok(counter.length > 0)
  for (const batch of counter) checkMesh(batch.geometry)
  const linen = beddingGeometry()
  checkMesh(linen)
  const { min, max } = linen.boundingBox!
  assert.ok(min.x >= -.76 && max.x <= .76 && min.z >= -1.035 && max.z <= 1.035)
  assert.ok(min.y > .32 && max.y < 1.01)
})

test('a private template retains the entire furnished walkthrough and pinned asset paths', () => {
  const source = template()
  const before = JSON.stringify(source)
  assert.deepEqual(source.fixtures, previewLayout(defaultDemoFixtures))
  assert.equal(source.assets.length, demoAssets.length)
  assert.ok(source.assets.every(asset => asset.repoPath === 'apps/web/public' + asset.url))
  const calibrated = applySurvey(source, survey())
  assert.equal(JSON.stringify(source), before)
  const copy = selectArchitecture(calibrated, 'architecture-original')
  assert.deepEqual(copy.apartment, source.apartment)
  assert.deepEqual(copy.fixtures, source.fixtures)
  assert.deepEqual(copy.placement.bounds, source.placement.bounds)
  assert.deepEqual(copy.geometry.contextSections, source.geometry.contextSections)
  assert.deepEqual(getActiveArchitecture(calibrated).layouts.map(layout => layout.id), ['current', 'home', 'guest'])
  assert.throws(() => applySurvey(copy, survey()))
})

test('a project can start measuring without another owner’s records or an import file', () => {
  const scene = template()
  const data = starterSurvey(scene.apartment, 'Worksheet', 'Estimate')
  assert.equal(data.records.length, 0)
  assert.equal(data.corrections.length, 0)
  assert.ok(Object.values(data.inputs).every(value => value.status === 'provisional'))
  const initial = applySurvey(scene, data)
  const model = roomEdges(initial.apartment, 'living'), source = roomEdges(scene.apartment, 'living')
  assert.ok(Math.abs((model.east - model.west) - (source.east - source.west)) < .0001)
  const verified = confirmReading(data, 'largeWidth', '2025-01-03')
  assert.ok(!estimated(verified, 'largeWidth'))
  assert.ok(estimated(data, 'largeWidth'))
  assert.equal(verified.corrections.length, 1)
  assert.equal(confirmReading(verified, 'largeWidth'), verified)
  const updated = applySurvey(initial, verified)
  assert.deepEqual(updated.fixtures, initial.fixtures)
  const back = selectArchitecture(updated, 'architecture-original')
  assert.deepEqual(back.fixtures, scene.fixtures)
  assert.equal(getActiveArchitecture(back).survey, undefined)
  assert.throws(() => starterSurvey(updated.apartment, 'Invalid', 'Estimate'))
})

test('wall faces, jambs, ceiling and fit-out preserve the different reading conventions', () => {
  const scene = applySurvey(template(), survey())
  const { apartment, fixtures } = scene
  const large = roomEdges(apartment, 'bedroom-1'), small = roomEdges(apartment, 'bedroom-2')
  close(large.east - large.west - .14, example.largeWidth / 100)
  close(large.south - large.north - .14, example.largeDepth / 100)
  close(small.south - small.north - .14, example.smallDepth / 100)
  close(apartment.doors.find(d => d.id === 'bedroom-2-entry')!.width - .056, example.smallDoorWidth / 100)
  const secondDoor = apartment.doors.find(d => d.id === 'bedroom-2-entry')!
  close(small.east - .09 - (small.west + secondDoor.offset + secondDoor.width - .028), example.smallDoorRight / 100)
  const radiator = fixtures.find(f => f.id === 'bedroom-2-radiator')!
  close(radiator.position[0] - radiator.dimensions![0] / 2 - small.west - .05, example.smallRadiatorLeft / 100)
  close(radiator.position[2] + radiator.dimensions![2] / 2 - small.north - .09, example.smallRadiatorDepth / 100)
  close(fixtures.find(f => f.id === 'k-upper')!.dimensions![1], example.upperHeight / 100)
  close(apartment.doors.find(d => d.id === 'closet-entry')!.width - .045, example.closetLeaf / 100)
  close(apartment.floorRegions!.find(r => r.id === 'living')!.ceilingElevation, example.livingHeight / 100)
  close(scene.geometry.ceiling.elevation, example.largeHeight / 100)
  const south = fixtures.find(f => f.id === 'k-south-cabinet')!
  const model = scene.assets.find(asset => asset.id === south.assetId)!
  close(fixtureScale(south, model)![2] * model.dimensions[2], example.counterWindow / 100)
  const blocker = buildWalkWorld(scene).blockers.find(b => b.center[0] === south.position[0] && b.center[1] === south.position[2])!
  close(blocker.halfDepth * 2, example.counterWindow / 100)
  const same = applySurvey(scene, revisedSurvey(survey(), { smallDepth: example.largeDepth }))
  assert.ok(!same.apartment.walls.some(wall => wall.id === 'north-return'))
  assert.deepEqual(comparisons(readings(survey())).large, [338, 340])
  assert.deepEqual(clearances(readings(survey())), { aisle: 104, effective: 99, sink: -7, projection: 35 })
})

test('measurement edits retain the source, user moves, removed furniture, copies and partitions', () => {
  const scene = applySurvey(template(), survey())
  const before = scene.fixtures.find(f => f.id === 'demo-klippan-v1')!
  const moved = updateFixture(scene, before.id, { position: [before.position[0] - .12, before.position[1], before.position[2]], label: 'My sofa' })
  const copy = duplicateLayout(removeFixture(moved, 'demo-gladom-v1'), 'trial', 'Trial')
  const divided = addPartition(copy, { id: 'screen', from: [2, .5], to: [2.4, .5], thickness: .07, height: 2 })
  const changes = revisedSurvey(survey(), { livingWidth: 343 }, '2025-02-01')
  const edited = applySurvey(divided, changes)
  const reopened = ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(edited)))
  assert.equal(getActiveArchitecture(reopened).activeLayoutId, 'trial')
  const sofa = reopened.fixtures.find(item => item.id === before.id)!
  close(sofa.position[0], before.position[0] - .12 + .08)
  assert.equal(sofa.label, 'My sofa')
  assert.ok(!reopened.fixtures.some(item => item.id === 'demo-gladom-v1'))
  assert.ok(selectLayout(reopened, 'guest').fixtures.some(item => item.id === 'demo-gladom-v1'))
  assert.ok(reopened.geometry.walls.some(wall => wall.wallId === 'screen'))
  assert.equal(changes.inputs.livingWidth!.cm, example.livingWidth)
  assert.equal(readings(changes).livingWidth, 343)
  assert.equal(changes.records[0].value, null)
  assert.equal(changes.corrections.length, 1)
  assert.equal(revisedSurvey(changes, { livingWidth: 343 }).corrections.length, 1)
})

test('a fitted trial follows corrected kitchen measurements without changing the model in the source layout', () => {
  const scene = applySurvey(template(), survey())
  const trial = tryModelInCopy(scene, 'cabinet-test', 'Cabinet trial', 'base-cabinet', { replaceId: 'k-oven' })
  const corrected = applySurvey(trial, revisedSurvey(survey(), { counterHeight: 92, cooktopWidth: 58 }))
  const source = selectLayout(corrected, 'home').fixtures.find(item => item.id === 'k-oven')!
  const replacement = corrected.fixtures.find(item => item.id === source.id)!
  assert.equal(source.assetId, 'oven-cooktop')
  assert.equal(replacement.assetId, 'base-cabinet')
  assert.equal(replacement.mobility, 'fixed')
  assert.deepEqual(replacement.dimensions, source.dimensions)
  assert.deepEqual(replacement.position, source.position)
})

test('invalid inputs never replace the last valid scene', () => {
  const scene = applySurvey(template(), survey()), previous = JSON.stringify(scene)
  for (const patch of [{ livingDepth: 150 }, { largeFrameWidth: 400 }, { counterWindow: 120 }, { smallHeight: 120 },
    { smallDoorRight: 0 }, { smallRadiatorLeft: 205 }, { smallRadiatorDepth: 0 }, { upperHeight: 200 }]) {
    assert.throws(() => applySurvey(scene, revisedSurvey(survey(), patch)))
  }
  assert.throws(() => applySurvey(scene, { ...survey(), unit: 'm' }))
  assert.throws(() => applySurvey(scene, { ...survey(), inputs: {} }))
  assert.equal(JSON.stringify(scene), previous)
})

test('every measured layout has routes from the entrance and free service-room viewpoints', () => {
  const measured = applySurvey(template(), survey())
  for (const layout of getActiveArchitecture(measured).layouts) {
    const scene = selectLayout(measured, layout.id)
    const world = withShowerStep(buildWalkWorld(scene), scene.fixtures)
    const [x, z] = findWalkSpawn(world, 'entrance')!.position
    for (const room of world.rooms) {
      const result = planWalkRoute(world, { x, z, eyeHeight: 1.65, feetOffset: 0 }, { roomId: room.id })
      assert.ok(result, layout.id + ' / ' + room.id)
      if (['bathroom', 'kitchen', 'wc'].includes(room.id)) {
        const view = demoServiceView(world, room.id, 1.65, true)
        assert.ok(view && isWalkPositionFree(world, view.position), layout.id + ' / ' + room.id)
      }
    }
  }
})

test('clear openings and frames are separate dimensions, including legacy worksheets without clear spans', () => {
  const data = survey()
  const source = template()
  const scene = applySurvey(source, data)
  const window = scene.apartment.windows.find(w => w.id === 'bedroom-1-window')!
  close(window.width, example.largeFrameWidth / 100)
  close(window.clearWidth!, example.largeClearWidth / 100)
  close(window.height, example.largeFrameHeight / 100)
  close(window.clearHeight!, example.largeClearHeight / 100)
  assert.throws(() => applySurvey(scene, revisedSurvey(data, { largeClearWidth: example.largeFrameWidth })))
  assert.throws(() => applySurvey(scene, revisedSurvey(data, { smallClearHeight: example.smallFrameHeight + 1 })))
  delete data.inputs.largeClearWidth
  const older = applySurvey(source, data)
  assert.equal(older.apartment.windows.find(w => w.id === window.id)?.clearWidth, undefined)
  assert.throws(() => revisedSurvey(data, { largeClearWidth: 140 }))
})

test('incomplete projections stay off the plan until the footprint and vertical mounting are known', () => {
  const data = survey()
  const projection = {
    id: 'beam', label: 'Overhead beam', roomId: 'bedroom-1', mounting: 'ceiling',
    depth: 25, side: 'right', length: 95, offset: 60, height: 20, source: 'Example',
  } as const
  const source = template()
  const shape = (patch: Record<string, unknown>) => applySurvey(source, { ...data, projections: [{ ...projection, ...patch }] })
  for (const key of ['side', 'length', 'offset', 'height']) {
    assert.ok(!shape({ [key]: null }).apartment.walls.some(w => w.id === 'projection-beam'))
  }
  const ceiling = shape({})
  const beam = ceiling.apartment.walls.find(w => w.id === 'projection-beam')!
  const room = roomEdges(ceiling.apartment, 'bedroom-1')
  close(beam.baseElevation!, (example.largeHeight - projection.height) / 100)
  close(beam.height, .20)
  close(beam.from[0], room.east - .05 - .125)
  close(beam.from[1], room.north + .09 + .60)
  close(beam.to[1] - beam.from[1], .95)
  const floor = shape({ mounting: 'floor', height: null }).apartment.walls.find(w => w.id === beam.id)!
  close(floor.baseElevation!, 0)
  close(floor.height, example.largeHeight / 100)
  assert.throws(() => shape({ side: 'top', mounting: 'floor', height: null }), /beam/)
  assert.throws(() => shape({ length: 500 }), /beam/)
  assert.throws(() => shape({ offset: -1 }))
  assert.throws(() => shape({ height: 0, offset: null }))
  assert.throws(() => applySurvey(source, { ...data, projections: [projection, projection] }))
})

test('visit checks reopen a pending item and never rewrite the readings', () => {
  const data = survey()
  const check = { record: 0, note: 'Measured from the west jamb', date: '2025-01-03' }
  const next = HomeSurveySchema.parse({ ...data, checks: [check] })
  assert.equal(remaining(next).length, 0)
  assert.equal(checkedNote(next, 0), check.note)
  const reopened = HomeSurveySchema.parse({ ...next, checks: [check, { ...check, note: '' }] })
  assert.deepEqual(remaining(reopened), data.records)
  assert.deepEqual(reopened.inputs, data.inputs)
  assert.throws(() => HomeSurveySchema.parse({ ...next, checks: [{ ...check, record: 1 }] }))
  const model = applySurvey(template(), next)
  assert.equal(model.apartment.metadata.unresolved.length, 0)
  assert.equal(applySurvey(model, reopened).apartment.metadata.unresolved.length, 1)
})

test('a flush hob keeps the glass above the stone and leaves the original oven intact', () => {
  const oven = '/models/current/oven-cooktop.glb'
  const source = new BufferGeometry()
  const positions = new Float32BufferAttribute([-.3, .824594, -.30, .30, .869599, .267089], 3)
  source.setAttribute('position', positions)
  const before = positions.array.slice()
  const slab = fitInsert(source, oven, 'T3 current · stone', .6, .52, true)!
  const glass = fitInsert(source, oven, 'T3 current · hob', .6, .52, true)!
  const top = slab.getAttribute('position').getY(1)
  assert.ok(Math.abs(top - .88) < 1e-6)
  assert.ok(Math.abs(top - glass.getAttribute('position').getY(1)) < 1e-6)
  assert.ok(Math.abs(slab.getAttribute('position').getZ(1) - .30) < 1e-6)
  assert.equal(fitInsert(source, oven, 'T3 current · stone', .6, .52), undefined)
  assert.deepEqual(positions.array, before)
  for (const mesh of [slab, glass, source]) mesh.dispose()
})

test('worktop cutouts scale to the measured inserts while cached geometry and cabinet edges stay unchanged', () => {
  const data = survey()
  const scene = applySurvey(template(), revisedSurvey(data, { sinkWidth: 78, cooktopDepth: 47 }))
  for (const [id, width, depth] of [['k-sink', .78, .48], ['k-oven', .60, .47]] as const) {
    const item = scene.fixtures.find(f => f.id === id)!
    const asset = scene.assets.find(a => a.id === item.assetId)!
    const scale = fixtureScale(item, asset)!
    const insert = worktopInset(scene, item)!
    close(insert[0] * scale[0], width)
    close(insert[1] * scale[2], depth)
  }
  const source = new BufferGeometry()
  const positions = new Float32BufferAttribute([.45, .90, .30, .30, .89, .18, .32, .03, .15], 3)
  source.setAttribute('position', positions)
  const before = positions.array.slice()
  const sink = '/models/current/sink-cabinet.glb'
  const result = fitInsert(source, sink, 'T3 current · stone', .7, .5)!
  const changed = result.getAttribute('position')
  assert.equal(changed.getX(0), positions.getX(0))
  assert.equal(changed.getZ(0), positions.getZ(0))
  assert.ok(changed.getX(1) < positions.getX(1))
  assert.ok(changed.getZ(1) > positions.getZ(1))
  assert.equal(changed.getX(2), positions.getX(2))
  assert.deepEqual(positions.array, before)
  assert.equal(fitInsert(source, sink, 'T3 current · wood', .7, .5), undefined)
  assert.equal(fitInsert(source, '/custom.glb', 'stone', .7, .5), undefined)
})

test('room labels and area checks use clear spans and distinguish estimates from plan areas', () => {
  const data = survey()
  const scene = applySurvey(template(), data)
  const large = areaComparisons(scene, data).find(area => area.id === 'bedroom-1')!
  close(large.model, example.largeWidth * example.largeDepth / 10000)
  assert.ok(large.approximate)
  assert.equal(large.declared, scene.apartment.rooms.find(r => r.id === 'bedroom-1')!.reportedArea)
  const format = (spans: number[]) => spans.map(v => Math.round(v * 100)).join(' x ')
  const spans = roomReadings(data, format, 'Missing')
  assert.equal(spans.bathroom, 'Missing')
  assert.equal(spans['bedroom-1'], '≈ 340 x 365')
  const complete = revisedSurvey(data, { largeWidth: 339, largeDepth: 362 })
  assert.equal(roomReadings(complete, format, 'Missing')['bedroom-1'], '339 x 362')
  const gap = fridgeGap(scene)!
  close(gap, example.kitchenWidth - example.counterCooktop - 64.5)
  const fridge = scene.fixtures.find(f => f.id === 'k-fridge')!
  const [x, y, z] = fridge.position
  close(fridgeGap(updateFixture(scene, fridge.id, { position: [x, y, z - .05] }))!, gap - 5)
  assert.equal(fridgeGap(removeFixture(scene, fridge.id)), undefined)
})
