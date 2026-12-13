import { useSyncExternalStore } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'
export const THEME_STORAGE_KEY = 't3-designer.theme'

const subscribers = new Set<() => void>()
let preference: ThemePreference = 'system'
let resolvedTheme: Exclude<ThemePreference, 'system'> = 'light'

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

function storedPreference(): ThemePreference {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemePreference(value) ? value : 'system'
  } catch {
    return 'system'
  }
}

function updatePreference(next: ThemePreference) {
  const theme = next === 'system'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    : next
  const changed = preference !== next || resolvedTheme !== theme
  preference = next
  resolvedTheme = theme
  document.documentElement.dataset.theme = theme
  document.documentElement.style.colorScheme = theme
  if (changed) subscribers.forEach(subscriber => subscriber())
}

/** Apply the saved/system preference before React mounts. */
export function initializeTheme() {
  updatePreference(storedPreference())
}

/** The UI still changes for this session when storage is unavailable. */
export function setThemePreference(next: ThemePreference): boolean {
  if (!isThemePreference(next)) return false
  let persisted = true
  try {
    if (next === 'system') window.localStorage.removeItem(THEME_STORAGE_KEY)
    else window.localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {
    persisted = false
  }
  updatePreference(next)
  return persisted
}

export function getThemePreference(): ThemePreference {
  return preference
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber)
  return () => { subscribers.delete(subscriber) }
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, getThemePreference, () => 'system')
}

/** Canvas renderers cannot inherit CSS, including changes while following the system. */
export function useResolvedTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribe, () => resolvedTheme, () => 'light' as const)
}

export function listenForThemeChanges() {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const handleSystemChange = () => { if (preference === 'system') updatePreference('system') }
  const handleStorageChange = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return
    try {
      if (event.storageArea && event.storageArea !== window.localStorage) return
    } catch {
      return
    }
    updatePreference(isThemePreference(event.newValue) ? event.newValue : 'system')
  }
  media.addEventListener('change', handleSystemChange)
  window.addEventListener('storage', handleStorageChange)
  updatePreference(preference)
  return () => {
    media.removeEventListener('change', handleSystemChange)
    window.removeEventListener('storage', handleStorageChange)
  }
}
