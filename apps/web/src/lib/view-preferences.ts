import { z } from 'zod'
import { browserPreference } from './display-preference'

function viewPreference<T extends object>(key: string, schema: z.ZodType<T>, defaults: NoInfer<T>) {
  const store = browserPreference<T>(key, defaults, raw => {
    const result = schema.safeParse(raw === null ? null : JSON.parse(raw))
    return result.success ? result.data : defaults
  }, JSON.stringify)

  return { useValue: store.useValue, reset: store.reset, update: (patch: Partial<T>) => store.set({ ...store.get(), ...patch }) }
}

const apartmentSchema = z.object({
  camera: z.enum(['3d', 'top']),
  cutaway: z.boolean(),
  showLabels: z.boolean(),
  showFixtures: z.boolean(),
  showContext: z.boolean(),
})
export const apartmentPreferences = viewPreference('t3-designer.apartment-view', apartmentSchema, {
  camera: '3d', cutaway: true, showLabels: false, showFixtures: true, showContext: false,
})

const buildingSchema = z.object({
  camera: z.enum(['3d', 'district', 'river', 'map']),
  mode: z.enum(['light', 'energy']),
  cutaway: z.enum(['none', 'floor', 'apartment']),
  focusApartment: z.boolean(),
  showNeighbors: z.boolean(),
  showSunPath: z.boolean(),
  showLabels: z.boolean(),
  showPanels: z.boolean(),
})
export type BuildingCamera = z.infer<typeof buildingSchema>['camera']
export const buildingPreferences = viewPreference('t3-designer.building-view', buildingSchema, {
  camera: 'district', mode: 'light', cutaway: 'none', focusApartment: false,
  showNeighbors: true, showSunPath: true, showLabels: true, showPanels: false,
})

const walkthroughSchema = z.object({
  eyeHeight: z.number().min(1.2).max(1.9),
  sensitivity: z.number().min(.3).max(2),
  fov: z.number().min(50).max(95).nullable(),
})
export const walkthroughPreferences = viewPreference('t3-designer.walkthrough-view', walkthroughSchema, {
  eyeHeight: 1.65, sensitivity: 1, fov: null,
})
