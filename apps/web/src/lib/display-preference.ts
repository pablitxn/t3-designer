import { useSyncExternalStore } from 'react'

/** Share a browser preference across viewers and tabs, with a session fallback. */
export function browserPreference<T>(key: string, fallback: T, parse: (value: string | null) => T, encode: (value: T) => string) {
  const listeners = new Set<() => void>()
  function read() {
    try { return parse(window.localStorage.getItem(key)) } catch { return fallback }
  }
  let current = read()
  let sessionOnly = false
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
    sessionOnly = false
    publish(read())
  }
  function subscribe(listener: () => void) {
    if (!listeners.size) {
      window.addEventListener('storage', sync)
      if (!sessionOnly) current = read()
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (!listeners.size) window.removeEventListener('storage', sync)
    }
  }
  function write(value: T, raw: string | null) {
    let saved = true
    try {
      if (raw === null) window.localStorage.removeItem(key)
      else window.localStorage.setItem(key, raw)
    } catch { saved = false }
    sessionOnly = !saved
    publish(value)
    return saved
  }
  function useValue() {
    return useSyncExternalStore(subscribe, () => current, () => fallback)
  }
  return {
    useValue, get: () => current,
    set: (value: T) => write(value, encode(value)),
    reset: () => write(fallback, null),
  }
}

export function displayPreference<T extends string>(key: string, values: readonly T[], fallback: T) {
  return browserPreference(key, fallback, raw => values.find(option => option === raw) ?? fallback, value => value)
}
