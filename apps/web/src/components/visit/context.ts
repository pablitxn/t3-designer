import { createContext, useContext } from 'react'
import type { Apartment, Renovations } from '@t3-designer/scene-schema'
import { boilerBacking } from '../../lib/worktop.ts'

/** One profile per scene subtree. Adjacent levels or reference scenes may
 * have different fitted installations, even for the same catalog asset. */
type Level = 'full' | 'cutaway'
type Mode = { level: Level; all: boolean; bathroom: boolean; kitchen: boolean } | null
export const VisitMode = createContext<Mode>(null)

export function hasFittedBathroom(apartment: Apartment) {
  return apartment.id === 't3-measured' && apartment.walls.some(w => w.id === 'shower-back')
}

export function visitProfile(apartment: Apartment, cutaway: boolean): Mode {
  const level = cutaway ? 'cutaway' : 'full'
  const all = apartment.id === 't3-visit'
  const bathroom = hasFittedBathroom(apartment)
  const kitchen = (all || apartment.id === 't3-measured') && !!boilerBacking(apartment)
  return all || bathroom || kitchen ? { level, all, bathroom, kitchen } : null
}

// In a measured home only the surveyed service rooms opt into fitted models.
export function roomMode(mode: Mode, roomId?: string) {
  if (!mode) return null
  if (mode.all) return mode.level
  if (mode.bathroom && (roomId === 'bathroom' || roomId === 'wc')) return mode.level
  if (mode.kitchen && roomId === 'kitchen') return mode.level
  return null
}

export const useVisitMode = (roomId?: string) => roomMode(useContext(VisitMode), roomId)

export const useSteppedKitchen = () => !!useContext(VisitMode)?.kitchen

export const RenovationContext = createContext<Renovations & { artificialEnabled: boolean }>({ artificialEnabled: true })
export const useRenovations = () => useContext(RenovationContext)
