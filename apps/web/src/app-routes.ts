import { routePage } from './lib/route-page'
import { isPrivacyPath } from './lib/privacy-route'
import { workspaceFromHash } from './lib/workspace-view'
import { preloadWorkspace } from './public-pages'

declare const __T3_BACKEND_ENABLED__: boolean

const publicApp = routePage(() => import('./PublicApp').then(module => module.default))
// Keep the compile-time condition at the import site so the demo emits no private chunks.
const privateApp = __T3_BACKEND_ENABLED__ ? routePage(() => import('./private/PrivateApp').then(module => module.default)) : null

export function appRoute(path: string) {
  return privateApp && /^\/(app(?:\/|$)|login\/?$|invite\/?$|recover\/?$)/.test(path) ? privateApp : publicApp
}

// Start both imports after profile validation. Login, invite and recovery
// must not load demo data or request WebGL code.
export function preloadEntry() {
  const page = appRoute(window.location.pathname)
  page.preload()
  if (page === publicApp && !isPrivacyPath(window.location.pathname)) {
    preloadWorkspace(workspaceFromHash(window.location.hash))
  }
}
