import { createContext, useContext } from 'react'
import type { Renovations } from '@t3-designer/scene-schema'

/** One profile per scene subtree. Adjacent levels or reference scenes may
 * have different fitted installations, even for the same catalog asset. */
export const VisitMode = createContext<'full' | 'cutaway' | null>(null)
export const useVisitMode = () => useContext(VisitMode)

export const RenovationContext = createContext<Renovations & { artificialEnabled: boolean }>({ artificialEnabled: true })
export const useRenovations = () => useContext(RenovationContext)
