import { routePage } from './lib/route-page'
import { publicApp, preloadPublicEntry } from './public-pages'

declare const __T3_BACKEND_ENABLED__: boolean

// Keep the compile-time condition at the import site so the demo emits no private chunks.
export const entry = __T3_BACKEND_ENABLED__
  ? routePage(() => import('./private/FullApp').then(module => module.default))
  : publicApp

// In full mode the session must resolve before loading demo data or WebGL.
export function preloadEntry() {
  if (__T3_BACKEND_ENABLED__) entry.preload()
  else preloadPublicEntry()
}
