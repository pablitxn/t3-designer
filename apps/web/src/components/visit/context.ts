import { createContext, useContext } from 'react'
import type { Apartment, Renovations } from '@t3-designer/scene-schema'

/** One profile per scene subtree. Adjacent levels or reference scenes may
 * have different fitted installations, even for the same catalog asset. */
type Mode = 'full' | 'cutaway' | 'bathroom-full' | 'bathroom-cutaway' | null
export const VisitMode = createContext<Mode>(null)

export function hasFittedBathroom(apartment: Apartment) {
  return apartment.id === 't3-measured' && apartment.walls.some(w => w.id === 'shower-back')
}

export function visitProfile(apartment: Apartment, cutaway: boolean): Mode {
  if (apartment.id === 't3-visit') return cutaway ? 'cutaway' : 'full'
  if (hasFittedBathroom(apartment)) return cutaway ? 'bathroom-cutaway' : 'bathroom-full'
  return null
}

// A measured bathroom uses fitted sanitary models while the kitchen,
// other rooms and architectural finishes retain their original materials.
export function roomMode(mode: Mode, roomId?: string) {
  if (mode !== 'bathroom-full' && mode !== 'bathroom-cutaway') return mode
  if (roomId !== 'bathroom' && roomId !== 'wc') return null
  return mode === 'bathroom-full' ? 'full' : 'cutaway'
}

export const useVisitMode = (roomId?: string) => roomMode(useContext(VisitMode), roomId)

export const RenovationContext = createContext<Renovations & { artificialEnabled: boolean }>({ artificialEnabled: true })
export const useRenovations = () => useContext(RenovationContext)
