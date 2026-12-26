import assert from 'node:assert/strict'
import test from 'node:test'
import { ProjectSnapshotSchema, isFixtureMovable } from '@t3-designer/scene-schema'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { ensureEditor, getActiveArchitecture, getActiveLayout, removeFixture, selectLayout, tryModelInCopy, updateFixture } from '../../../apps/web/src/editor/model.ts'
import { decimalInput, moneyFormatter, parseDecimal, previewImage } from '../../../apps/web/src/private/planning/model.ts'

test('the trial replaces one movable object only in the new layout and retains the old pose', () => {
  const source = ensureEditor(buildProjectSnapshot()), before = structuredClone(source)
  const original = source.fixtures.find(item => item.id === 'k-fridge')!
  const trial = tryModelInCopy(source, 'trial', 'New fridge', 'low-table', { replaceId: original.id })
  assert.deepEqual(source, before)
  assert.equal(getActiveArchitecture(trial).layouts.length, 2)
  assert.equal(getActiveLayout(trial).id, 'trial')
  const after = trial.fixtures.find(item => item.id === original.id)!
  assert.equal(after.assetId, 'low-table')
  assert.deepEqual(after.position, original.position)
  assert.equal(after.rotation, original.rotation)
  assert.ok(isFixtureMovable(after))
  assert.deepEqual(trial.fixtures.filter(item => item.id !== original.id), source.fixtures.filter(item => item.id !== original.id))
  const restored = selectLayout(ProjectSnapshotSchema.parse(JSON.parse(JSON.stringify(trial))), getActiveLayout(source).id)
  assert.deepEqual(restored.fixtures, source.fixtures)
})

test('fitted trials retain the slot, including measured sizes and locks on movable replacement models', () => {
  for (const measured of [true, false]) {
    const source = ensureEditor(buildProjectSnapshot())
    const original = source.fixtures.find(item => item.id === 'k-sink')!
    if (measured) original.dimensions = [1.12, .92, .57]
    const before = structuredClone(source)
    const trial = tryModelInCopy(source, 'kitchen', 'Kitchen trial', 'fridge-freezer', { replaceId: original.id })
    const after = trial.fixtures.find(item => item.id === original.id)!
    assert.equal(after.assetId, 'fridge-freezer')
    assert.deepEqual(after.dimensions, original.dimensions ?? source.assets.find(asset => asset.id === original.assetId)!.dimensions)
    assert.deepEqual(after.position, original.position)
    assert.equal(after.rotation, original.rotation)
    assert.equal(after.roomId, original.roomId)
    assert.equal(isFixtureMovable(after, trial.assets.find(asset => asset.id === after.assetId)), false)
    assert.throws(() => removeFixture(trial, original.id))
    assert.throws(() => updateFixture(trial, original.id, { rotation: 0 }))
    assert.deepEqual(source, before)
  }
})

test('adding a trial to an empty room and rejecting invalid alternatives leave the source intact', () => {
  const source = ensureEditor(buildProjectSnapshot()), before = structuredClone(source)
  const trial = tryModelInCopy(source, 'extra', 'New table', 'low-table', { addId: 'extra-table', roomId: 'living' })
  assert.equal(trial.fixtures.length, source.fixtures.length + 1)
  assert.equal(trial.fixtures.at(-1)?.id, 'extra-table')
  for (const [assetId, replaceId] of [['unknown', 'k-fridge'], ['low-table', 'missing'], ['fridge-freezer', 'k-fridge']]) {
    assert.throws(() => tryModelInCopy(source, 'invalid', 'Invalid', assetId, { replaceId }))
  }
  assert.throws(() => tryModelInCopy(source, 'fixed', 'Fixed', 'sink-cabinet', { addId: 'sink', roomId: 'kitchen' }))
  assert.deepEqual(source, before)
})

test('localized decimal fields preserve cents and fractional quantities, and thumbnails stay local', () => {
  assert.equal(parseDecimal('1,25', 2), 125)
  assert.equal(parseDecimal('0.075', 3), 75)
  assert.equal(parseDecimal('0', 2), 0)
  assert.equal(parseDecimal(' ', 2), null)
  for (const value of ['1.234', '-1', '123,45,6', '1e3', '1,000.00', '0x10', '1.']) assert.ok(Number.isNaN(parseDecimal(value, 2)))
  for (const locale of ['es', 'fr', 'en'] as const) {
    assert.equal(parseDecimal(decimalInput(1357, 3, locale), 3), 1357)
    assert.ok(moneyFormatter(locale, 'EUR')(123456).includes('€'))
  }
  const asset = buildProjectSnapshot().assets.find(a => a.id === 'microwave')!
  assert.equal(previewImage(asset), '/models/current/previews/microwave.png')
  assert.equal(previewImage({ ...asset, url: 'https://example.test/model.glb' }), undefined)
})
