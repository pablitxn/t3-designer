import { createContext } from 'react'
import { displayPreference } from './display-preference'

export const iconFamilies = ['gelato', 'fiesta', 'prisma', 'original', 'trazo', 'orbita', 'bloque', 'volumen', 'modulo'] as const
export type IconFamily = typeof iconFamilies[number]
export const IconFamilyContext = createContext<IconFamily>('original')
export const { useValue: useIconFamily, set: setIconFamily, reset: resetIconFamily } = displayPreference(
  't3-designer.icon-family', iconFamilies, 'gelato',
)
