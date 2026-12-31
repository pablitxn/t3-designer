import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { pageWithFallback } from '../lib/route-page'
import { getPrivateCopy } from './copy'

// Preserve each page's props and identity while sharing the intent preload with its mount.
export function workspacePage<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  return pageWithFallback(load, function Loading() {
    const { i18n } = useTranslation('common')
    return <p className="workspace-pending" role="status">{getPrivateCopy(i18n.resolvedLanguage).loading}</p>
  })
}

export const pages = {
  ProjectEditor: workspacePage(() => import('./ProjectEditor').then(module => module.default)),
  Projects: workspacePage(() => import('./Projects').then(module => module.Projects)),
  ArchivedProjects: workspacePage(() => import('./ProjectManagement').then(module => module.ArchivedProjects)),
  ProjectGenerator: workspacePage(() => import('./ProjectGenerator').then(module => module.ProjectGenerator)),
  AssetsExplorer: workspacePage(() => import('../components/AssetsExplorer').then(module => module.AssetsExplorer)),
  CreditWallet: workspacePage(() => import('./AccountHub').then(module => module.CreditWallet)),
  People: workspacePage(() => import('./AccountHub').then(module => module.People)),
  SecuritySettings: workspacePage(() => import('./SecuritySettings').then(module => module.SecuritySettings)),
  UsagePage: workspacePage(() => import('./UsagePage').then(module => module.UsagePage)),
}

// Optional downloads respect the current network. Direct visits can still load
// the requested page in parallel with the session check.
export function allowPrefetch() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !connection?.saveData && connection?.effectiveType !== '2g' && connection?.effectiveType !== 'slow-2g'
}

// Only warm code on intent. Private API requests still start on authenticated mount.
export function preloadWorkspacePage(path: string) {
  if (path.startsWith('/app/projects/')) pages.ProjectEditor.preload()
  else if (path === '/app') pages.Projects.preload()
  else if (path === '/app/archive') pages.ArchivedProjects.preload()
  else if (path === '/app/credits') pages.CreditWallet.preload()
  else if (path === '/app/security') pages.SecuritySettings.preload()
  else if (path === '/app/users') pages.People.preload()
  else if (path === '/app/assets') pages.AssetsExplorer.preload()
  else if (path === '/app/usage') pages.UsagePage.preload()
  else if (path === '/app/generate') pages.ProjectGenerator.preload()
}
