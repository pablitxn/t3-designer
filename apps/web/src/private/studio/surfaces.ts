import type { DesignCustomization } from '@t3-designer/scene-schema'

export const finishes = {
  oak: { material: 'parquet', color: '#fff8ec' },
  walnut: { material: 'parquet', color: '#966449' },
  sage: { material: 'ivory-tile', color: '#78ae99' },
  clay: { material: 'ivory-tile', color: '#e39876' },
  stone: { material: 'slate', color: '#bcbbb5' },
  ivory: { material: 'ivory-tile', color: '#fff4da' },
} satisfies DesignCustomization['floors']

export type Finish = keyof typeof finishes
export const finishOrder: Finish[] = ['oak', 'walnut', 'stone', 'ivory', 'sage', 'clay']
export const tileOrder: Finish[] = ['sage', 'clay', 'ivory', 'stone', 'oak', 'walnut']

export function findFinish(value?: DesignCustomization['floors'][string]) {
  return finishOrder.find(key => finishes[key].color === value?.color && finishes[key].material === value.material)
}

export const finishNames = {
  es: { oak: 'Roble claro', walnut: 'Nogal', stone: 'Piedra', ivory: 'Marfil', sage: 'Salvia', clay: 'Arcilla' },
  en: { oak: 'Light oak', walnut: 'Walnut', stone: 'Stone', ivory: 'Ivory', sage: 'Sage', clay: 'Clay' },
  fr: { oak: 'Chêne clair', walnut: 'Noyer', stone: 'Pierre', ivory: 'Ivoire', sage: 'Sauge', clay: 'Argile' },
}
