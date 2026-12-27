import { lineEstimate, maxPlanItems, PlanItemSchema, type PlanItem } from '@t3-designer/scene-schema'
import type { Locale } from '../../i18n/locale.ts'
import { planningCopy } from './copy.ts'
import { decimalInput, matchText, parseDecimal } from './model.ts'
import { sheetCopy } from './sheet-copy.ts'

export const groups = ['work', 'furniture', 'shopping'] as const
export const statuses = ['quote', 'active', 'done', 'idea'] as const
export const columns = ['name', 'room', 'qty', 'price', 'estimate', 'paid', 'status'] as const
export type Group = typeof groups[number]
export type Status = typeof statuses[number]
export type Column = typeof columns[number]
export type Editable = Exclude<Column, 'estimate'>

export function groupOf(category: PlanItem['category']): Group {
  if (category === 'furniture') return 'furniture'
  return ['renovation', 'doors', 'windows', 'paint', 'materials', 'services'].includes(category) ? 'work' : 'shopping'
}

export function statusOf(row: PlanItem): Status {
  if (row.status === 'wish') return 'idea'
  if (row.status === 'done') return 'done'
  return row.spentCents === null ? 'quote' : 'active'
}

export function newRow(group: Group, room: string, name: string, idea = false): PlanItem {
  const category = { work: 'renovation', furniture: 'furniture', shopping: 'other' } as const
  return {
    id: crypto.randomUUID(), name, room, category: category[group], status: idea ? 'wish' : 'planned',
    quantityMillis: 1000, unit: 'each', unitCents: null, spentCents: null, supplier: '', link: '', notes: '', model: null,
  }
}

export function cellText(row: PlanItem, key: Column, locale: Locale) {
  switch (key) {
    case 'qty': return decimalInput(row.quantityMillis, 3, locale)
    case 'price': return decimalInput(row.unitCents, 2, locale)
    case 'paid': return decimalInput(row.spentCents, 2, locale)
    case 'estimate': return decimalInput(lineEstimate(row), 2, locale)
    case 'status': return sheetCopy[locale][statusOf(row)]
    default: return row[key]
  }
}

export function editCell(row: PlanItem, key: Column, value: string, locale: Locale): PlanItem {
  const result = { ...row }
  const s = sheetCopy[locale], c = planningCopy(locale)
  const text = value.trim()
  if (key === 'name' || key === 'room') result[key] = text
  if (key === 'status') {
    const next = statuses.find(k => matchText(s[k]) === matchText(text) || k === text)
    if (!next) throw new Error(s.badStatus)
    if (next === 'idea' || next === 'quote') {
      if (row.spentCents !== null && row.spentCents > 0) throw new Error(s.expense)
      result.spentCents = null
      result.status = next === 'idea' ? 'wish' : 'planned'
    } else {
      result.status = next === 'done' ? 'done' : 'planned'
      result.spentCents = row.spentCents ?? (next === 'done' ? lineEstimate(row) : 0)
      if (result.spentCents === null) throw new Error(s.missing)
    }
  }
  if (key === 'qty') result.quantityMillis = parseDecimal(text, 3) ?? 0
  if (key === 'price' || key === 'paid') {
    const amount = parseDecimal(text.replace(/^[€$£]\s*|\s*[€$£]$/g, ''), 2)
    if (key === 'price') result.unitCents = amount
    else {
      result.spentCents = amount
      if (amount === null || row.status !== 'done') result.status = row.status === 'wish' && amount === null ? 'wish' : 'planned'
    }
  }
  const parsed = PlanItemSchema.safeParse(result)
  if (parsed.success) return parsed.data
  const field = parsed.error.issues[0]?.path[0]
  if (field === 'quantityMillis') throw new Error(c.invalidQty)
  if (field === 'name') throw new Error(c.invalidName)
  if (field === 'room') throw new Error(c.room + ' · 80')
  throw new Error(c.invalidAmount)
}

// Work on a copy, so one invalid cell leaves every row untouched. The computed
// column occupies its spreadsheet position but a pasted total is never trusted.
export function pasteCells(items: PlanItem[], visible: PlanItem[], id: string, key: Editable, text: string, locale: Locale) {
  const origin = visible.find(item => item.id === id)
  const start = columns.indexOf(key)
  const data = text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(line => line.split('\t'))
  if (!origin || data.length > maxPlanItems || data.some(line => line.length > columns.length - start)) {
    throw new Error(sheetCopy[locale].badPaste)
  }
  const group = groupOf(origin.category)
  const targets = visible.slice(visible.indexOf(origin)).filter(row => groupOf(row.category) === group)
  if (items.length + data.length - targets.length > maxPlanItems) throw new Error(planningCopy(locale).capacity)
  const next = items.slice()
  data.forEach((values, i) => {
    let row = targets[i] ?? { ...newRow(group, origin.room, planningCopy(locale).create, origin.status === 'wish'), category: origin.category, unit: origin.unit }
    values.forEach((value, j) => { row = editCell(row, columns[start + j], value, locale) })
    if (targets[i]) next[items.indexOf(targets[i])] = row
    else next.push(row)
  })
  return { items: next, count: data.length }
}

export function budgetCsv(items: PlanItem[], locale: Locale) {
  const c = planningCopy(locale), s = sheetCopy[locale]
  const labels = [s.group, c.category, c.name, c.room, c.qty, c.unit, c.price, c.estimate, s.paid, c.status, c.supplier, c.link, c.notes]
  const lines = items.map(row => [
    s[groupOf(row.category)], c.categories[row.category], row.name, row.room, cellText(row, 'qty', locale), c.units[row.unit],
    cellText(row, 'price', locale), cellText(row, 'estimate', locale), cellText(row, 'paid', locale), s[statusOf(row)],
    row.supplier, row.link, row.notes,
  ])
  const escape = (text: string) => {
    const safe = /^\s*[=+\-@]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }
  return '\uFEFF' + [labels, ...lines].map(row => row.map(escape).join(locale === 'en' ? ',' : ';')).join('\r\n')
}
