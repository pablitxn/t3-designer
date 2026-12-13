import assert from 'node:assert/strict'
import test from 'node:test'
import { polygonBounds } from '@t3-designer/geometry'
import { demoFixtures } from '../../../apps/web/src/data/demo-catalog.ts'
import { t3Apartment } from '../../../apps/web/src/data/t3.ts'
import { decodeDemoLayout, encodeDemoLayout, originalDemoFixtures } from '../../../apps/web/src/lib/demo-layout.ts'

const fridge = { id: 'k-fridge', position: [1.1, .015, 7.35], rotation: Math.PI / 2,
  baseline: { position: [1.7700000000000002, .015, 7.888181818181817], rotation: Math.PI } }
function legacy(placements: unknown[]) {
  return JSON.stringify({ version: 1, apartmentId: 'demo-t3', placements })
}

test('pre-calibration rotations follow all six new seeds and save once against the new baselines', () => {
  const seeds = [
    fridge,
    { id: 'k-microwave', baseline: { position: [1.67, .925, 6.741818181818182], rotation: 0 } },
    { id: 'living-table', baseline: { position: [5.101698113207548, .015, 7.718181818181817], rotation: 0 } },
    { id: 'demo-strandmon-v1', baseline: { position: [2.95, .015, 4.55], rotation: 0 } },
    { id: 'demo-dyvlinge-v2', baseline: { position: [4.801698113207548, .015, 4.7], rotation: 0 } },
    { id: 'demo-fagelfjallet-v1', baseline: { position: [2.3516981132075476, .015, 1.75], rotation: 0 } },
  ]
  const placements = seeds.map(({ id, baseline }) => ({ id, baseline, position: baseline.position, rotation: Math.PI / 2 }))
  const loaded = decodeDemoLayout(JSON.stringify({ version: 2, apartmentId: 'demo-t3', placements,
    hidden: ['wc-toilet'], added: seeds.slice(3).map(seed => seed.id) }))
  assert.equal(loaded.status, 'saved')
  assert.ok(!loaded.fixtures.some(item => item.id === 'wc-toilet'))
  for (const { id } of seeds) {
    const original = demoFixtures.find(item => item.id === id)!
    assert.deepEqual(loaded.fixtures.find(item => item.id === id), { ...original, rotation: Math.PI / 2 })
  }
  const saved = encodeDemoLayout(loaded.fixtures)!
  assert.equal(JSON.parse(saved).placements.length, seeds.length)
  assert.deepEqual(decodeDemoLayout(saved), loaded)
})

test('old horizontal moves retain room-relative coordinates across rooms and around the WC recess', () => {
  const destinations = [
    ['kitchen', 1.1, 7.35], ['bedroom-2', 5.370269541778977, 1.75], ['wc', .36, 5.131439393939394],
  ] as const
  for (const [roomId, x, z] of destinations) {
    const loaded = decodeDemoLayout(legacy([{ ...fridge, position: [x, .015, z] }]))
    const fixture = loaded.fixtures.find(item => item.id === fridge.id)!
    const [cx, cz] = polygonBounds(t3Apartment.rooms.find(room => room.id === roomId)!.polygon).center
    assert.equal(loaded.status, 'saved')
    assert.equal(fixture.roomId, roomId)
    assert.ok(Math.hypot(fixture.position[0] - cx, fixture.position[2] - cz) < 1e-10)
    assert.deepEqual(decodeDemoLayout(encodeDemoLayout(loaded.fixtures)), loaded)
  }
  for (const position of [[.73, .015, 5], [.4, .015, 5.74]]) {
    const loaded = decodeDemoLayout(legacy([{ ...fridge, position }]))
    assert.equal(loaded.status, 'saved')
    assert.equal(loaded.fixtures.find(item => item.id === fridge.id)?.roomId, 'bathroom')
  }
  const edge = decodeDemoLayout(legacy([{ ...fridge, position: [.6, .015, 3.5] }]))
  assert.equal(edge.fixtures.find(item => item.id === fridge.id)?.roomId, 'entrance')
})

test('migration rejects unknown baselines, invalid heights, malformed coordinates and points outside the former plan', () => {
  for (const patch of [
    { baseline: { ...fridge.baseline, rotation: 0 } },
    { baseline: { ...fridge.baseline, position: [1.77, .015, 7.888181818181817] } },
    { position: [1.1, .925, 7.35] }, { position: ['1.1', .015, 7.35] },
    { position: [1.1, .015, 7.35, 0] }, { position: [1, .015, 8.5] },
  ]) {
    const loaded = decodeDemoLayout(legacy([{ ...fridge, ...patch }]))
    assert.deepEqual(loaded, { fixtures: originalDemoFixtures(), status: 'recovered' })
  }
})
