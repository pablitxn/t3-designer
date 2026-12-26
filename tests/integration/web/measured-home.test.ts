import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Float32BufferAttribute } from 'three'
import { HomeSurveySchema, ProjectSnapshotSchema, type HomeSurvey } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { demoAssets, defaultDemoFixtures } from '../../../apps/web/src/data/demo-catalog.ts'
import { previewLayout } from '../../../apps/web/src/data/demo-preview.ts'
import { addPartition, duplicateLayout, getActiveArchitecture, removeFixture, selectArchitecture, selectLayout, tryModelInCopy, updateFixture } from '../../../apps/web/src/editor/model.ts'
import { fixtureScale } from '../../../apps/web/src/lib/fixture-sizing.ts'
import { fitInsert, worktopInset } from '../../../apps/web/src/lib/worktop.ts'
import { roomEdges } from '../../../apps/web/src/private/survey/furnish.ts'
import { areaComparisons, clearances, comparisons, confirmReading, estimated, fridgeGap, readings, revisedSurvey, roomReadings, type Spans } from '../../../apps/web/src/private/survey/measurements.ts'
import { starterSurvey } from '../../../apps/web/src/private/survey/starter.ts'
import { applySurvey, furnishedTemplate } from '../../../apps/web/src/private/survey/model.ts'
import { checkedNote, remaining } from '../../../apps/web/src/private/survey/projections.ts'
import { buildWalkWorld, findWalkSpawn, isWalkPositionFree } from '../../../apps/web/src/walkthrough/navigation.ts'
import { demoServiceView, withShowerStep } from '../../../apps/web/src/walkthrough/demo-service-view.ts'
import { planWalkRoute } from '../../../apps/web/src/walkthrough/route.ts'

// Synthetic clear dimensions. Keep private visit records out of the repository.
const example: Spans = {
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
}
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
  assert.deepEqual(comparisons(example).large, [338, 340])
  assert.deepEqual(clearances(example), { aisle: 104, effective: 99, sink: -7, projection: 35 })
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
