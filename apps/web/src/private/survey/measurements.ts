import { HomeSurveySchema, surveyKeys, type HomeSurvey, type ProjectSnapshot, type SurveyKey } from '@t3-designer/scene-schema'
import { fixtureBounds } from '../../lib/fixture-sizing.ts'

export type Spans = Record<SurveyKey, number>

export function readings(survey: HomeSurvey): Spans {
  const values = {} as Spans
  for (const key of surveyKeys) {
    const input = survey.inputs[key]
    // Older worksheets can omit extra measurements. For offset controls a
    // reading of zero is meaningful, so the model checks input presence.
    values[key] = input?.cm ?? 0
  }
  for (const { key, cm } of survey.corrections) values[key] = cm
  // Follow the measured stack until a direct floor-to-ceiling reading
  // supersedes it. Keep independent readings for the discrepancy check.
  if (survey.inputs.boilerClearance && survey.inputs.kitchenHeight?.status === 'derived' &&
    !survey.corrections.some(c => c.key === 'kitchenHeight')) values.kitchenHeight = boilerStack(values)
  return values
}

function boilerStack(m: Spans) {
  return Number((m.counterHeight + m.boilerClearance + m.boilerHeight + m.boilerHead).toFixed(2))
}

export function revisedSurvey(survey: HomeSurvey, patch: Partial<Spans>, date = new Date().toISOString().slice(0, 10)): HomeSurvey {
  const before = readings(survey)
  const changes = surveyKeys.flatMap(key => patch[key] === undefined || patch[key] === before[key] ? [] : [{ key, cm: patch[key], date }])
  return HomeSurveySchema.parse({ ...survey, corrections: [...survey.corrections, ...changes] })
}

/** A field reading can match an estimate exactly. Record the confirmation
 * independently from the value, keeping the original source available. */
export function confirmReading(survey: HomeSurvey, key: SurveyKey, date = new Date().toISOString().slice(0, 10)): HomeSurvey {
  const input = survey.inputs[key]
  if (!input || !estimated(survey, key)) return survey
  return HomeSurveySchema.parse({ ...survey, corrections: [...survey.corrections, { key, date, cm: readings(survey)[key] }] })
}

export function metres(survey: HomeSurvey): Spans {
  const values = readings(survey)
  for (const key of surveyKeys) values[key] /= 100
  return values
}

/** Match rectangular clear dimensions. The fitted bathroom has separate
 * aisle spans and the WC has a return, so neither is a single rectangle. */
export const planDimensions: Partial<Record<string, [SurveyKey, SurveyKey]>> = {
  'bedroom-1': ['largeWidth', 'largeDepth'], 'bedroom-2': ['smallWidth', 'smallDepth'],
  living: ['livingWidth', 'livingDepth'], kitchen: ['kitchenLength', 'kitchenWidth'],
  closet: ['closetDepth', 'closetWidth'], wc: ['wcWidth', 'wcDepth'], entrance: ['kitchenLength', 'hallDepth'],
}

export function estimated(survey: HomeSurvey, key: SurveyKey) {
  return survey.inputs[key]?.status !== 'measured' && !survey.corrections.some(c => c.key === key)
}

export function roomReadings(survey: HomeSurvey, format: (values: number[], digits: number) => string, pending: string, aisle = '') {
  const m = metres(survey)
  const labels: Record<string, string> = { bathroom: pending }
  const line = (keys: SurveyKey[], inferred = false) => {
    const spans = keys.map(key => m[key])
    const approximate = inferred || keys.some(key => estimated(survey, key))
    const fractional = spans.some(value => Math.abs(value * 100 - Math.round(value * 100)) > .0001)
    return (approximate ? '≈ ' : '') + format(spans, fractional ? 1 : 0)
  }
  for (const [id, keys] of Object.entries(planDimensions)) {
    if (keys) labels[id] = line(keys, id === 'entrance')
  }
  if (survey.inputs.bathAisleWidth) {
    labels.bathroom = [aisle, line(['bathAisleWidth', 'bathAisleLength'])].filter(Boolean).join(' ')
    labels.wc = line(['wcWidth', 'wcShortDepth']) + ' / ' + line(['wcDepth'])
  }
  return labels
}

// Redundant readings are checks, never scale factors. No distribution of the
// residual across measured openings or silent averaging of conflicting spans.
export function comparisons(m: Spans) {
  const facade = m.kitchenLeft + m.kitchenFrameWidth + m.frameGap + m.balconyFrameWidth + m.balconySide
  return {
    large: [m.largeLeft + m.largeFrameWidth + m.largeRight, m.largeWidth],
    small: [m.smallLeft + m.smallFrameWidth + m.smallRight, m.smallWidth],
    facade: [facade, m.facadeSpan],
    model: [m.kitchenLength + 10 + m.livingWidth, facade],
    head: [m.balconySill + m.balconyFrameHeight + m.balconyHead, m.livingHeight],
    kitchen: [m.kitchenEffective, m.kitchenWidth],
    ...(m.boilerClearance ? { boiler: [boilerStack(m), m.kitchenHeight] as const } : {}),
  } as const
}

export function clearances(m: Spans) {
  return {
    aisle: m.kitchenWidth - m.counterWindow - m.counterCooktop,
    effective: m.kitchenEffective - m.counterWindow - m.counterCooktop,
    ...(m.boilerReturnLength ? {
      recess: m.kitchenWidth - m.boilerReturnLength,
      ledge: m.counterSink - m.boilerReturnDepth,
      margin: m.boilerSide + m.boilerWidth + m.boilerSinkGap - m.boilerReturnLength,
    } : { sink: m.counterWindow - m.sinkDepth }),
    projection: m.livingWidth - m.livingMinimum,
  }
}

/** Gap in the fitted layout only, with the refrigerator door closed. A
 * moved or rotated fridge outside this alignment has no such dimension. */
export function fridgeGap(scene: ProjectSnapshot): number | undefined {
  const bounds = (id: string) => {
    const item = scene.fixtures.find(f => f.id === id && f.roomId === 'kitchen')
    if (!item || Math.abs(Math.sin(item.rotation)) > .0001) return
    const size = item.dimensions ?? scene.assets.find(asset => asset.id === item.assetId)?.dimensions
    return size && fixtureBounds(item, size)
  }
  const fridge = bounds('k-fridge')
  if (!fridge) return
  const gaps = ['k-oven', 'k-drawers', 'k-prep'].flatMap(id => {
    const other = bounds(id)
    if (!other || other.west >= fridge.east || other.east <= fridge.west || other.north >= fridge.south) return []
    return [(fridge.north - other.south) * 100]
  })
  return gaps.length ? Math.min(...gaps) : undefined
}

/** Rectangular envelopes only. The bathroom is L-shaped. Floor projections
 * stay out of this comparison even when an owner has positioned them. */
export function areaComparisons(scene: ProjectSnapshot, survey: HomeSurvey) {
  const spans = metres(survey)
  return scene.apartment.rooms.flatMap(room => {
    const keys = planDimensions[room.id]
    if (!keys || !room.reportedArea || (room.id === 'wc' && survey.inputs.wcShortDepth) ||
      (room.id === 'kitchen' && survey.inputs.boilerReturnLength)) return []
    const model = spans[keys[0]] * spans[keys[1]]
    const approximate = room.id === 'entrance' || keys.some(key => estimated(survey, key))
    return [{ id: room.id, approximate, model, declared: room.reportedArea }]
  })
}
