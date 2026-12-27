import assert from 'node:assert/strict'
import test from 'node:test'
import { buildProjectSnapshot } from '../../../scripts/scene/project-snapshot.ts'
import { fittedParts } from '../../../apps/web/src/components/visit/fitted-parts.ts'
import { Parts, type Finish } from '../../../apps/web/src/components/visit/parts.ts'
import { bathroomCounter, kitchenReturns } from '../../../apps/web/src/components/visit/services.ts'
import { worktopInset } from '../../../apps/web/src/lib/worktop.ts'
import { applySurvey, furnishedTemplate } from '../../../apps/web/src/private/survey/model.ts'
import { starterSurvey } from '../../../apps/web/src/private/survey/starter.ts'

const source = buildProjectSnapshot()
const template = furnishedTemplate({ ...source, apartment: { ...source.apartment, id: 't3-template' } })
const scene = applySurvey(template, starterSurvey(template.apartment, 'Countertop trial', 'Example'), 'visit')

function mesh(parts: Parts, finish: Finish) {
  const found = parts.finish().find(batch => batch.surface === finish)
  assert.ok(found, finish)
  return found.geometry
}

test('the terrazzo slab retains the basin cutout and the full laundry extension', () => {
  const original = mesh(bathroomCounter(scene.fixtures), 'timber')
  const proposal = mesh(bathroomCounter(scene.fixtures, true), 'terrazzo')
  assert.deepEqual(proposal.getAttribute('position').array, original.getAttribute('position').array)
  assert.ok(proposal.getAttribute('uv').array.every(Number.isFinite))
  const vanity = scene.fixtures.find(item => item.id === 'b-vanity')!
  assert.ok(proposal.boundingBox!.max.x > vanity.dimensions![0] / 2 + .58)
})

test('only horizontal kitchen returns use terrazzo and the original backsplash stays in place', () => {
  const original = new Parts(), proposal = new Parts()
  kitchenReturns(original, scene.fixtures, false)
  kitchenReturns(proposal, scene.fixtures, false, true)
  const all = mesh(original, 'stone').getAttribute('position').array
  const counters = mesh(proposal, 'terrazzo'), backsplash = mesh(proposal, 'stone')
  assert.deepEqual(all.slice(0, counters.getAttribute('position').array.length), counters.getAttribute('position').array)
  assert.deepEqual(all.slice(counters.getAttribute('position').array.length), backsplash.getAttribute('position').array)
  assert.ok(counters.boundingBox!.max.y <= backsplash.boundingBox!.min.y + 1e-5)
})

test('the rotated kitchen sink and both cabinets share metric UVs without moving the tap or fittings', () => {
  for (const id of ['k-sink', 'k-drawers', 'k-south-cabinet']) {
    const fixture = scene.fixtures.find(item => item.id === id)!
    const asset = scene.assets.find(item => item.id === fixture.assetId)!
    const inset = worktopInset(scene, fixture)
    const original = fittedParts(fixture, asset, false, inset)!
    const proposal = fittedParts(fixture, asset, false, inset, true)!
    for (const { surface, geometry } of original.finish()) {
      const current = mesh(proposal, surface === 'stone' ? 'terrazzo' : surface)
      assert.deepEqual(current.getAttribute('position').array, geometry.getAttribute('position').array)
    }
    const slab = mesh(proposal, 'terrazzo')
    const pos = slab.getAttribute('position'), normal = slab.getAttribute('normal'), uv = slab.getAttribute('uv')
    const c = Math.cos(fixture.rotation), s = Math.sin(fixture.rotation)
    let checked = 0
    for (let i = 0; i < pos.count; i += 3) {
      if (normal.getY(i) < .99) continue
      const x = fixture.position[0] + c * pos.getX(i) + s * pos.getZ(i)
      const z = fixture.position[2] - s * pos.getX(i) + c * pos.getZ(i)
      assert.ok(Math.abs(uv.getX(i) - x) < 1e-5 && Math.abs(uv.getY(i) - z) < 1e-5)
      checked++
    }
    assert.ok(checked > 0)
  }
})
