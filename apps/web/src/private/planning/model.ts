import { type HomePlan, type PlanItem, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { formattingLocales, type Locale } from '../../i18n/locale.ts'
import type { Project } from '../api.ts'

export const emptyPlan: HomePlan = { currency: 'EUR', limitCents: null, items: [] }
export type CatalogAsset = ProjectSnapshot['assets'][number]

/** Accept either decimal separator. Never round a mistyped price or read
 * a thousands separator as part of a different amount. */
export function parseDecimal(value: string, digits: 2 | 3) {
  const clean = value.trim().replace(',', '.')
  if (!clean) return null
  const [whole, fraction = ''] = clean.split('.')
  if (!/^\d+(?:\.\d+)?$/.test(clean) || fraction.length > digits) return NaN
  const scaled = Number(whole + fraction.padEnd(digits, '0'))
  return Number.isSafeInteger(scaled) ? scaled : NaN
}

// A sheet can have 1,500 numeric fields, with just two formats per locale.
const inputFormats = new Map<string, Intl.NumberFormat>()

export function decimalInput(value: number | null, digits: 2 | 3, locale: Locale) {
  if (value === null) return ''
  const key = locale + digits
  let format = inputFormats.get(key)
  if (!format) {
    format = new Intl.NumberFormat(formattingLocales[locale], { useGrouping: false, maximumFractionDigits: digits })
    inputFormats.set(key, format)
  }
  return format.format(value / 10 ** digits)
}

export function moneyFormatter(locale: Locale, currency: HomePlan['currency']) {
  const format = new Intl.NumberFormat(formattingLocales[locale], {
    style: 'currency', currency, currencyDisplay: 'symbol', minimumFractionDigits: 0, maximumFractionDigits: 2,
    useGrouping: true,
  })
  // Let a narrow table cell wrap before the currency code instead of
  // breaking it in half. Keep the locale's narrow grouping spaces.
  return (cents: number) => format.format(cents / 100).replaceAll('\u00a0', ' ')
}

export function matchText(value: string) {
  return value.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

export function planningAsset(project: Project, model: PlanItem['model']) {
  if (!model) return undefined
  const levels = project.foundationModels?.levels
  const scene = levels?.length ? levels.find(level => level.id === model.levelId)?.scene : model.levelId === null ? project.scene : null
  return scene?.assets.find(asset => asset.id === model.assetId)
}

/** The planner never fetches a product link or a guessed private thumbnail. */
export function previewImage(asset: CatalogAsset) {
  if (/^\/models\/current\/[\w-]+\.glb$/.test(asset.url)) return asset.url.replace('/current/', '/current/previews/').replace(/\.glb$/, '.png')
  if (/^\/demo-assets\/[\w-]+-v\d+\/model\.glb$/.test(asset.url)) return asset.url.replace(/model\.glb$/, 'preview.png')
}
