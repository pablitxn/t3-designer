import { useTranslation } from 'react-i18next'
import { pageWithFallback, routePage } from './lib/route-page'
import { isPrivacyPath } from './lib/privacy-route'
import { workspaceFromHash, type WorkspaceView } from './lib/workspace-view'

function loading(view: WorkspaceView) {
  return function Loading() {
    const { t } = useTranslation('common')
    return <div className="workspace-loading" role="status">{t('app.loading', { workspace: t(`workspaces.${view}.title`) })}</div>
  }
}

export const publicPages = {
  building: pageWithFallback(() => import('./components/BuildingExplorer').then(module => module.BuildingExplorer), loading('building')),
  apartment: pageWithFallback(() => import('./components/ApartmentExplorer').then(module => module.ApartmentExplorer), loading('apartment')),
  documentation: pageWithFallback(() => import('./components/DossierExplorer').then(module => module.DossierExplorer), loading('documentation')),
  walkthrough: pageWithFallback(() => import('./walkthrough/ReferenceWalkthrough').then(module => module.ReferenceWalkthrough), loading('walkthrough')),
  assets: pageWithFallback(() => import('./components/PublicAssetsExplorer').then(module => module.PublicAssetsExplorer), loading('assets')),
}

export function preloadWorkspace(view: WorkspaceView) {
  publicPages[view].preload()
}

export const publicApp = routePage(() => import('./PublicApp').then(module => module.default))

export function preloadPublicEntry() {
  publicApp.preload()
  if (!isPrivacyPath(window.location.pathname)) preloadWorkspace(workspaceFromHash(window.location.hash))
}
