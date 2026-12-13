import { displayPreference } from './display-preference'

export const avatarColors = {
  peach: '#ffb890', honey: '#ffda85', mint: '#a2dbc1',
  sky: '#a2d6f6', lilac: '#c7bef9', rose: '#f5adc6',
}
export type AvatarColor = keyof typeof avatarColors
export const backgrounds = Object.keys(avatarColors) as AvatarColor[]
export const portraits = Array.from({ length: 9 }, (_, index) => index)

// Store both choices together so another tab always receives a complete avatar.
const choices = portraits.flatMap(index => backgrounds.map(background => ({
  index, background, value: `${index}:${background}`,
})))
const preference = displayPreference('t3-designer.avatar', ['default', ...choices.map(choice => choice.value)], 'default')

export type Avatar = { index: number; background: AvatarColor }

export function useAvatar() {
  const value = preference.useValue()
  return choices.find(choice => choice.value === value) ?? null
}

export function saveAvatar(avatar: Avatar | null) {
  return preference.set(avatar ? `${avatar.index}:${avatar.background}` : 'default')
}
