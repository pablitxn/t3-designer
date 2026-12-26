import { z } from 'zod'

export const planCategories = ['renovation', 'doors', 'windows', 'furniture', 'paint', 'appliances', 'services', 'materials', 'lighting', 'decor', 'other'] as const
export const planUnits = ['each', 'pack', 'm', 'm²', 'L', 'kg', 'h', 'job'] as const
export const planCurrencies = ['EUR', 'USD', 'ARS', 'GBP', 'BRL', 'CAD', 'CHF', 'MXN'] as const
export const maxPlanItems = 500
// Even at the line and item limits, all intermediate sums fit in safe integers.
export const maxPlanCents = 999_999_999_999
const cents = z.int().min(0).max(maxPlanCents)
const reference = z.string().trim().min(1).max(128)
const modelLink = z.strictObject({ levelId: reference.nullable(), assetId: reference })

export const PlanItemSchema = z.strictObject({
  id: reference,
  name: z.string().trim().min(1).max(120),
  room: z.string().trim().max(80),
  category: z.enum(planCategories),
  status: z.enum(['wish', 'planned', 'done']),
  quantityMillis: z.int().positive().max(99_999_999),
  unit: z.enum(planUnits),
  unitCents: cents.nullable(),
  spentCents: cents.nullable(),
  supplier: z.string().trim().max(120),
  link: z.string().trim().max(1024).refine(value => {
    if (!value) return true
    if (!/^https?:\/\//i.test(value)) return false
    try {
      const url = new URL(value)
      return !url.username && !url.password
    } catch { return false }
  }),
  notes: z.string().trim().max(1500),
  model: modelLink.nullable(),
}).superRefine((item, ctx) => {
  if ((item.unitCents ?? 0) * item.quantityMillis > maxPlanCents * 1000) {
    ctx.addIssue({ code: 'custom', path: ['unitCents'], message: 'Line estimate exceeds limit' })
  }
  if (item.status === 'wish' && item.spentCents !== null) {
    ctx.addIssue({ code: 'custom', path: ['spentCents'], message: 'A wish cannot have actual costs' })
  }
  if (item.status === 'done' && item.spentCents === null) {
    ctx.addIssue({ code: 'custom', path: ['spentCents'], message: 'A completed item needs a final cost' })
  }
})
export type PlanItem = z.infer<typeof PlanItemSchema>

export const HomePlanSchema = z.strictObject({
  currency: z.enum(planCurrencies),
  limitCents: cents.nullable(),
  items: z.array(PlanItemSchema).max(maxPlanItems),
}).refine(plan => new Set(plan.items.map(item => item.id)).size === plan.items.length, 'Duplicate planning item ID')
export type HomePlan = z.infer<typeof HomePlanSchema>

export function lineEstimate(item: Pick<PlanItem, 'quantityMillis' | 'unitCents'>): number | null {
  return item.unitCents === null ? null : Math.round(item.quantityMillis * item.unitCents / 1000)
}

export function planTotals(items: readonly PlanItem[]) {
  let estimate = 0, spent = 0, forecast = 0, unpriced = 0, wishes = 0, wishEstimate = 0, unpricedWishes = 0
  for (const item of items) {
    const amount = lineEstimate(item)
    if (item.status === 'wish') {
      wishes++
      wishEstimate += amount ?? 0
      if (amount === null) unpricedWishes++
      continue
    }
    const actual = item.spentCents ?? 0
    estimate += amount ?? 0
    spent += actual
    forecast += item.status === 'done' ? actual : Math.max(amount ?? 0, actual)
    if (item.status !== 'done' && amount === null) unpriced++
  }
  return { estimate, spent, forecast, unpriced, wishes, wishEstimate, unpricedWishes }
}
