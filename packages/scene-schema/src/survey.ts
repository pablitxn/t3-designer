import { z } from 'zod'

// The inputs are clear spans in centimetres. The materialized scene uses metres.
// Each supported control has a stable key independent of the source language.
const requiredKeys = [
  'largeWidth', 'largeDepth', 'largeHeight', 'largeFrameWidth', 'largeFrameHeight', 'largeSill', 'largeLeft', 'largeRight',
  'smallWidth', 'smallDepth', 'smallHeight', 'smallFrameWidth', 'smallFrameHeight', 'smallSill', 'smallLeft', 'smallRight',
  'smallDoorWidth', 'smallDoorHeight', 'smallRadiatorWidth', 'smallRadiatorHeight', 'smallRadiatorBase',
  'closetWidth', 'closetDepth', 'closetHeight', 'closetLeaf',
  'livingWidth', 'livingMinimum', 'livingDepth', 'livingHeight', 'balconyFrameWidth', 'balconyFrameHeight', 'balconySill', 'balconySide', 'balconyHead',
  'livingRadiatorWidth', 'livingRadiatorHeight', 'livingRadiatorDepth', 'livingRadiatorTop',
  'kitchenWidth', 'kitchenEffective', 'kitchenLength', 'kitchenHeight', 'kitchenFrameWidth', 'kitchenFrameHeight', 'kitchenSill', 'kitchenLeft',
  'frameGap', 'facadeSpan', 'counterWindow', 'counterSink', 'counterCooktop', 'counterHeight', 'sinkWidth', 'sinkDepth',
  'cooktopWidth', 'cooktopDepth', 'boilerWidth', 'boilerHeight', 'boilerDepth', 'boilerSide', 'boilerHead',
  'hallDepth', 'wcWidth', 'wcDepth', 'balconyWidth', 'balconyDepth',
] as const
// A fitted bathroom is opt-in. Older worksheets keep the estimated service
// layout until all clearances, fittings and both WC depths are available.
export const bathroomKeys = [
  'bathAisleWidth', 'bathAisleLength', 'showerClearance', 'showerWidth', 'showerDepth', 'showerStep',
  'vanityWidth', 'vanityDepth', 'bathDoorFrame', 'bathDoorLeaf', 'wcShortDepth', 'wcReturnWidth',
] as const
// The boiler moves to a different wall face only when both the recess and
// the appliance offsets are known. Straight-wall surveys remain unchanged.
const kitchenReturnKeys = ['boilerReturnLength', 'boilerReturnDepth', 'boilerSinkGap', 'counterPrep', 'boilerClearance'] as const
export const surveyKeys = [
  ...requiredKeys, 'largeClearWidth', 'largeClearHeight', 'smallClearWidth', 'smallClearHeight',
  'smallDoorRight', 'smallRadiatorDepth', 'smallRadiatorLeft', 'upperHeight',
  ...bathroomKeys, ...kitchenReturnKeys,
] as const
export type SurveyKey = typeof surveyKeys[number]
const key = z.enum(surveyKeys)
const length = z.number().finite().min(0).max(3000)
const span = length.positive()
const observation = z.object({
  section: z.string().trim().min(1).max(160), label: z.string().trim().min(1).max(200),
  value: z.string().max(200).nullable(), source: z.string().max(180), note: z.string().max(1000),
  kind: z.enum(['visit', 'plan', 'calculation', 'pending']),
}).strict()

const projection = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,60}$/),
  label: z.string().trim().min(1).max(100),
  roomId: z.enum(['bedroom-1', 'bedroom-2', 'living']),
  mounting: z.enum(['floor', 'ceiling']),
  side: z.enum(['left', 'right', 'top', 'bottom']).nullable(),
  offset: length.nullable(), length: span.nullable(), depth: span, height: span.nullable(),
  source: z.string().trim().min(1).max(250),
}).strict()
export type SurveyProjection = z.infer<typeof projection>

export const HomeSurveySchema = z.object({
  version: z.literal(1), unit: z.literal('cm'), title: z.string().trim().min(1).max(120),
  sources: z.array(z.string().max(250)).max(50),
  records: z.array(observation).max(500),
  inputs: z.partialRecord(key, z.object({
    cm: length, status: z.enum(['measured', 'provisional', 'derived']), source: z.string().trim().min(1).max(250),
  }).strict()).refine(inputs => requiredKeys.every(key => inputs[key] !== undefined), 'Missing template dimensions'),
  projections: z.array(projection).max(50).refine(items => new Set(items.map(item => item.id)).size === items.length, 'Duplicate projection').optional(),
  checks: z.array(z.object({ record: z.int().nonnegative(), date: z.iso.date(), note: z.string().trim().max(500) }).strict()).max(1000).optional(),
  // Corrections supersede a reading without destroying its provenance.
  corrections: z.array(z.object({ key, cm: length, date: z.iso.date() }).strict()).max(1000),
}).strict()
  .refine(({ inputs }) => !bathroomKeys.some(k => inputs[k]) || bathroomKeys.every(k => inputs[k]),
    'Incomplete bathroom survey')
  .refine(({ inputs }) => !kitchenReturnKeys.some(k => inputs[k]) || kitchenReturnKeys.every(k => inputs[k]),
    'Incomplete kitchen return survey')
  .refine(survey => survey.checks?.every(check => survey.records[check.record]?.kind === 'pending') ?? true, 'Check must reference a pending observation')
  .refine(survey => survey.corrections.every(change => survey.inputs[change.key] !== undefined), 'Correction must reference an input')
export type HomeSurvey = z.infer<typeof HomeSurveySchema>
