import { useSyncExternalStore } from 'react'

/** Share a presentation preference across viewers and tabs, even if the
 * browser only allows changes in memory for the current session. */
export function displayPreference<T extends string>(key: string, values: readonly T[], fallback: T) {
  const parse = (value: string | null) => values.find(option => option === value) ?? fallback
  const listeners = new Set<() => void>()
  function read() {
    try { return parse(window.localStorage.getItem(key)) } catch { return fallback }
  }
  let current = read()
  function publish(value: T) {
    if (value === current) return
    current = value
    listeners.forEach(listener => listener())
  }
  function sync(event: StorageEvent) {
    if (event.key !== null && event.key !== key) return
    try {
      if (event.storageArea && event.storageArea !== window.localStorage) return
    } catch { return }
    publish(read())
  }
  function subscribe(listener: () => void) {
    if (!listeners.size) window.addEventListener('storage', sync)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (!listeners.size) window.removeEventListener('storage', sync)
    }
  }
  function set(value: T) {
    let saved = true
    try { window.localStorage.setItem(key, value) } catch { saved = false }
    publish(value)
    return saved
  }
  function useValue() {
    return useSyncExternalStore(subscribe, () => current, () => fallback)
  }
  return { useValue, set }
}
