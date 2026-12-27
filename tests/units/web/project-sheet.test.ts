import assert from 'node:assert/strict'
import test from 'node:test'
import { HomePlanSchema, lineEstimate, maxPlanItems, planCategories, planTotals } from '@t3-designer/scene-schema'
import { budgetCsv, cellText, editCell, groupOf, newRow, pasteCells, statusOf } from '../../../apps/web/src/private/planning/sheet-model.ts'

test('the three sheet groups cover all existing categories without recoding them', () => {
  assert.deepEqual(planCategories.map(groupOf), [
    'work', 'work', 'work', 'furniture', 'work', 'shopping', 'work', 'work', 'shopping', 'shopping', 'shopping',
  ])
})

test('the sheet accepts fractional quantities and local decimals and keeps the original unmodified', () => {
  const prior = { ...newRow('work', 'Kitchen', 'Paint'), unit: 'm²' as const }
  const next = editCell(editCell(prior, 'qty', '1,425', 'fr'), 'price', '€ 25.49', 'es')
  assert.equal(next.quantityMillis, 1425)
  assert.equal(lineEstimate(next), 3632)
  assert.equal(cellText(next, 'qty', 'es'), '1,425')
  assert.equal(cellText(next, 'price', 'en'), '25.49')
  assert.equal(lineEstimate(prior), null)
  for (const value of ['0', '0.0001', 'e2', '99999999', '-1', '']) assert.throws(() => editCell(next, 'qty', value, 'en'))
  for (const value of ['5,000', '-0.01', '1.224', '1e10', 'a', '9999999999.99']) assert.throws(() => editCell(next, 'price', value, 'en'))
})

test('a payment promotes an idea, cannot silently disappear and determines the final cost', () => {
  const idea = { ...newRow('furniture', 'Bedroom', 'Chair', true), unitCents: 15000 }
  const paid = editCell(idea, 'paid', '12', 'en')
  assert.equal(statusOf(idea), 'idea')
  assert.equal(statusOf(paid), 'active')
  assert.equal(planTotals([paid]).forecast, 15000)
  assert.throws(() => editCell(paid, 'status', 'idea', 'en'))
  assert.throws(() => editCell(paid, 'status', 'quote', 'en'))
  const closed = editCell(paid, 'status', 'Pagado', 'es')
  assert.equal(statusOf(closed), 'done')
  assert.equal(planTotals([closed]).forecast, 1200)
  assert.equal(statusOf(editCell(closed, 'paid', '', 'en')), 'quote')
  assert.equal(editCell(idea, 'status', 'Payé', 'fr').spentCents, 15000)
  assert.throws(() => editCell(newRow('work', '', 'Job'), 'status', 'done', 'en'))
})

test('paste preserves supplier, model, units and unrelated rows, ignores pasted totals and extends only the current group', () => {
  const first = { ...newRow('work', 'Kitchen', 'Paint'), supplier: 'Studio', category: 'paint' as const, unit: 'L' as const, model: { levelId: null, assetId: 'item' } }
  const other = newRow('shopping', 'Hall', 'Lamp')
  const rows = [first, other], original = structuredClone(rows)
  const { items, count } = pasteCells(rows, rows, first.id, 'name',
    'Pintura\tCocina\t1,5\t10\t999\t2\tEn curso\r\nBarniz\tEntrada\t2\t20\t40\t\tIdea\r\n', 'es')
  assert.deepEqual(rows, original)
  assert.equal(count, 2)
  assert.equal(items.length, 3)
  assert.equal(items[1], other)
  assert.deepEqual(items[0].model, first.model)
  assert.equal(items[0].supplier, first.supplier)
  assert.equal(items[2].category, first.category)
  assert.equal(items[2].unit, first.unit)
  assert.equal(items[2].model, null)
  assert.equal(planTotals(items).forecast, 1500)
  assert.equal(planTotals(items).wishEstimate, 4000)
  assert.ok(HomePlanSchema.safeParse({ currency: 'EUR', limitCents: null, items }).success)
})

test('a bad paste is atomic, including the project limit and range overflow', () => {
  const row = newRow('work', '', 'Job')
  const insert = (data: string) => pasteCells([row], [row], row.id, 'qty', data, 'en')
  assert.throws(() => insert('2\t25\n0\t40'))
  assert.throws(() => insert('2\t25\t0\t0\tdone\t0'))
  assert.throws(() => insert('2\t25\t0\t0\tunknown'))
  assert.throws(() => insert('1\n'.repeat(maxPlanItems + 1)))
  const all = Array.from({ length: maxPlanItems }, () => newRow('work', '', 'Job'))
  assert.throws(() => pasteCells(all, all, all.at(-1)!.id, 'name', 'A\nB', 'en'))
  assert.equal(row.quantityMillis, 1000)
  assert.equal(row.unitCents, null)
})

test('Excel export uses localized decimals and quotes spreadsheet formula prefixes, quotes and multiline text', () => {
  const row = { ...newRow('shopping', 'Entry', '=A1'), notes: '  @test\n"item"', supplier: '+1', unitCents: 329 }
  const csv = budgetCsv([row], 'es')
  assert.ok(csv.startsWith('\uFEFF'))
  assert.ok(csv.includes(';"\'=A1";'))
  assert.ok(csv.includes(';"3,29";'))
  assert.ok(csv.includes(';"\'  @test\n""item"""'))
  assert.ok(csv.includes(';"\'+1";'))
  assert.ok(budgetCsv([row], 'en').includes(',"3.29",'))
})
