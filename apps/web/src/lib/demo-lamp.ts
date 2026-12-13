import { useSyncExternalStore } from 'react'

// Keep the public model and its first-person view in sync for this visit.
// Reloading restores the daylight study without an additional light source.
let on = false
const listeners = new Set<() => void>()
function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

function setLampOn(value: boolean | ((current: boolean) => boolean)) {
  const next = typeof value === 'function' ? value(on) : value
  if (next === on) return
  on = next
  listeners.forEach(notify => notify())
}

export function useDemoLamp() {
  return [useSyncExternalStore(subscribe, () => on), setLampOn] as const
}
