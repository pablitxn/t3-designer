import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useSolarStudy } from './lib/useSolarStudy'
import { useApartmentView } from './lib/useApartmentView'
import { workspaceFromHash, workspaceViews, type WorkspaceView } from './lib/workspace-view'
import { useTranslation } from 'react-i18next'
import { backendEnabled } from './lib/build-mode'
import { StudioMark } from './components/StudioMark'
import { PublicCanvases } from './components/PublicCanvases'
import { StudioIcon } from './components/StudioIcon'
import { UserOptions } from './components/UserOptions'
import { listenForThemeChanges } from './lib/theme'
import { IconFamilyContext, useIconFamily } from './lib/icon-family'
import { PrivacyControls } from './components/PrivacyControls'
import { analytics } from './lib/analytics'
import { PrivacyPage } from './components/PrivacyPage'
import { isPrivacyPath, PRIVACY_PATH } from './lib/privacy-route'
import { privacyCopy } from './lib/privacy-copy'
import { useDemoLayout } from './lib/useDemoLayout'
import { useDemoEnergy } from './energy/useDemoEnergy'
import { apartmentPreferences, buildingPreferences, walkthroughPreferences } from './lib/view-preferences'

import { preloadWorkspace, publicPages } from './public-pages'

const {
  building: BuildingExplorer, apartment: ApartmentExplorer, assets: PublicAssetsExplorer,
  walkthrough: ReferenceWalkthrough, documentation: DossierExplorer,
} = publicPages

export default function PublicApp() {
  const { t, i18n } = useTranslation('common')
  const privacy = privacyCopy[i18n.resolvedLanguage === 'es' || i18n.resolvedLanguage === 'fr' ? i18n.resolvedLanguage : 'en']
  const optionsTrigger = useRef<HTMLButtonElement>(null)
  const family = useIconFamily()
  const solar = useSolarStudy()
  const apartmentView = useApartmentView()
  const demoLayout = useDemoLayout()
  const demoEnergy = useDemoEnergy()
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>(() => workspaceFromHash(window.location.hash))
  const [privacyPage, setPrivacyPage] = useState(() => isPrivacyPath(window.location.pathname))
  const [viewReset, setViewReset] = useState(0)
  const { setPlaying } = solar
  useEffect(listenForThemeChanges, [])
  useEffect(() => () => analytics.view(null, false), [])
  useEffect(() => {
    analytics.view(privacyPage || workspaceView === 'assets' || workspaceView === 'walkthrough' ? null : workspaceView, !privacyPage && (workspaceView === 'building' || (workspaceView === 'apartment' && apartmentView.panel === 'sun')))
  }, [workspaceView, apartmentView.panel, privacyPage])
  useEffect(() => {
    document.title = t('app.title', { workspace: privacyPage ? privacy.policy : t(`workspaces.${workspaceView}.title`) })
  }, [t, workspaceView, privacyPage, privacy.policy])
  useEffect(() => {
    function handleNavigation() {
      const nextIsPrivacy = isPrivacyPath(window.location.pathname)
      setPrivacyPage(nextIsPrivacy)
      if (!nextIsPrivacy) setWorkspaceView(workspaceFromHash(window.location.hash))
      else analytics.view(null, false)
      setPlaying(false)
    }
    window.addEventListener('hashchange', handleNavigation)
    window.addEventListener('popstate', handleNavigation)
    return () => {
      window.removeEventListener('hashchange', handleNavigation)
      window.removeEventListener('popstate', handleNavigation)
    }
  }, [setPlaying])

  function navigate(url: string) {
    window.history.pushState(null, '', url)
    // Keep the session router in sync if another tab signs in on this page.
    window.dispatchEvent(new PopStateEvent('popstate'))
  }

  function switchWorkspace(next: WorkspaceView) {
    if (window.location.pathname !== '/' || window.location.hash !== `#${next}`) navigate(`/#${next}`)
    else setPlaying(false)
  }

  function openPrivacy(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (!privacyPage) navigate(PRIVACY_PATH)
  }

  function resetViews() {
    const saved = [apartmentPreferences.reset(), buildingPreferences.reset(), walkthroughPreferences.reset()]
    apartmentView.resetSession()
    setPlaying(false)
    setViewReset(previous => previous + 1)
    return saved.every(Boolean)
  }

  return (
    <IconFamilyContext value={family}>
    <main className={`designer${privacyPage ? ' privacy-designer' : workspaceView === 'documentation' ? ' documentation-designer' : ''}`}>
      <header className="app-header">
        <div className="project-heading">
          <StudioMark />
          {privacyPage ? <div className="privacy-brand-heading">T3 Designer</div> : <h1>T3 Designer <span className="sr-only">{t(`workspaces.${workspaceView}.title`)}</span></h1>}
          {backendEnabled && !privacyPage && <span className="demo-label">{t('app.demo')}</span>}
        </div>
        <UserOptions triggerRef={optionsTrigger} onOpenPrivacy={openPrivacy} onResetViews={resetViews} />
      </header>

      <nav className="workspace-switcher" aria-label={t('app.navigation')}>
        {workspaceViews.map(view => <button key={view} aria-pressed={!privacyPage && workspaceView === view} onPointerEnter={() => preloadWorkspace(view)} onFocus={() => preloadWorkspace(view)} onClick={() => switchWorkspace(view)} aria-label={t(`workspaces.${view}.nav`)} title={t(`workspaces.${view}.nav`)}>
          <StudioIcon name={view} />
          <span>{t(`workspaces.${view}.nav`)}</span>
          <span className="compact-label">{t(`workspaces.${view}.short`)}</span>
        </button>)}
      </nav>
      {privacyPage ? <PrivacyPage workspace={workspaceView} onReturn={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        switchWorkspace(workspaceView)
      }} /> :
      <PublicCanvases key={viewReset}>{workspaceView === 'walkthrough'
        ? <ReferenceWalkthrough solar={solar} fixtures={demoLayout.fixtures} onClose={() => switchWorkspace('apartment')} />
        : workspaceView === 'assets'
        ? <PublicAssetsExplorer />
        : workspaceView === 'documentation'
        ? <DossierExplorer onOpenApartment={() => { apartmentView.setPanel('rooms'); switchWorkspace('apartment') }} onOpenBuilding={() => switchWorkspace('building')} />
        : workspaceView === 'building'
        ? <BuildingExplorer solar={solar} energy={demoEnergy} fixtures={demoLayout.fixtures} onOpenApartment={() => { apartmentView.setPanel('sun'); switchWorkspace('apartment') }} />
        : <ApartmentExplorer solar={solar} state={apartmentView} layout={demoLayout} />}</PublicCanvases>}
      <PrivacyControls onOpenPrivacy={openPrivacy} onChoice={() => optionsTrigger.current?.focus({ preventScroll: true })} />
    </main>
    </IconFamilyContext>
  )
}
