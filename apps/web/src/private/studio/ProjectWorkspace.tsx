import { useEffect, useEffectEvent, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { preloadRenderer } from '../../editor/renderer-pages'
import { useLocale } from '../../i18n/useLocale'
import { mayViewBudget, type Project } from '../api'
import { getPrivateCopy } from '../copy'
import { RouteLink } from '../WorkspaceNavigation'
import { surveyCopy } from '../survey/copy'
import { Button, Icon, Modal, Row } from './controls'
import { studioCopy } from './copy'
import type { Section, StudioControls } from './navigation'
import { preloadSection } from './section-pages'
import './workspace.css'

type Props = Pick<StudioControls, 'section' | 'go' | 'save' | 'addToBudget' | 'onProposalChange'> & {
  project: Project; dirty: boolean; busy: boolean; error: string; notice: string; reload?: () => void
  surveyDraft: boolean; proposalDraft: boolean; planningDraft: boolean
  details: ReactNode; tools?: ReactNode; level: ReactNode; sharing?: ReactNode
  children: (controls: StudioControls) => ReactNode
}

type Panel = 'menu' | 'details' | 'tools' | 'share' | 'layouts' | null

export function ProjectWorkspace({ section, go, project, dirty, busy, save, error, notice, reload, surveyDraft, proposalDraft,
  planningDraft, details, tools, level, sharing, addToBudget, onProposalChange, children }: Props) {
  const { locale } = useLocale(), c = getPrivateCopy(locale), s = studioCopy[locale]
  const [panel, setPanel] = useState<Panel>(() => tools && new URLSearchParams(location.search).has('runId') ? 'tools' : null)
  const [toolsVisited, setToolsVisited] = useState(panel === 'tools')
  const [previewName, setPreviewName] = useState('')
  // Consecutive foundation changes can return the same success message.
  // Show each saved revision once, inside the active tools dialog if open.
  const { revision } = project
  const [dismissed, dismiss] = useState<number>()
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => dismiss(revision), 3500)
    return () => clearTimeout(timer)
  }, [notice, revision])
  const saved = notice && revision !== dismissed && !error && !surveyDraft &&
    <div key={revision} className="toast" role="status">{notice}</div>
  const editor = project.scene?.editor
  const variant = editor?.architectures.find(item => item.id === editor.activeArchitectureId)
  const active = previewName || variant?.layouts.find(item => item.id === variant.activeLayoutId)?.name || 'Original'
  const readOnly = project.role === 'viewer'
  const locked = surveyDraft || planningDraft
  const view = section.startsWith('info') ? 'info' : section
  // Start the renderer alongside the controls only for a ready project.
  useEffect(() => {
    if (section === 'editor') preloadRenderer()
  }, [section])
  const walking = section === 'walkthrough'
  const tabs = { editor: s.design, renovations: s.renovate, planning: c.planning, info: 'Info' }
  const close = () => setPanel(null)
  const showTools = () => { setToolsVisited(true); setPanel('tools') }
  const showLayouts = (open: boolean) => {
    if (open && section === 'planning') go('editor')
    setPanel(open ? 'layouts' : null)
  }
  const navigate = (next: Section) => { close(); go(next) }
  // Avoid starting a tour download as the cursor crosses the navigation bar.
  const hover = useRef<number | undefined>(undefined)
  useEffect(() => () => clearTimeout(hover.current), [locked, section])
  function intent(next: Section) {
    if (locked || view === next) return
    const cancel = () => clearTimeout(hover.current)
    const preload = () => { cancel(); preloadSection(next) }
    return {
      onPointerEnter: (event: PointerEvent) => {
        cancel()
        if (event.pointerType === 'mouse') hover.current = window.setTimeout(preload, 140)
      },
      onPointerLeave: cancel, onPointerDown: preload, onFocus: preload,
    }
  }
  const saveLatest = useEffectEvent(() => save?.())
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return
      event.preventDefault()
      if (event.repeat || document.querySelector('dialog[open]')) return
      const input = document.activeElement
      if (input instanceof HTMLInputElement && input.closest('.project-studio')) {
        // Number and sheet inputs commit on blur. Resolve the save callback
        // after that render, including a first edit in a clean project.
        const invalid = input.getAttribute('aria-invalid') === 'true'
        flushSync(() => input.blur())
        if (invalid) return
      }
      saveLatest()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  return <div className={'project-studio at-' + (walking ? 'tour' : view)}>
    {!walking && <header className="mast">
      {view === 'editor' && <h1 className="tw:sr-only">{project.name}</h1>}
      <div className="brandline">
        <RouteLink className="btn brand" href="/app" aria-label={c.backProjects} title={c.projects}>
          <img src="/t3-mark.svg" alt="" /><b>T3</b>
        </RouteLink>
        <Button className="project" label={s.menu} title={project.name} onClick={() => setPanel('menu')}>
          <span className="project-id">{project.name}<small title={active}>{s.layout} · {active}</small></span><Icon name="down" size={15} />
        </Button>
      </div>
      <nav aria-label={s.sections}>{(Object.keys(tabs) as (keyof typeof tabs)[]).filter(key => key !== 'planning' || mayViewBudget(project)).map(key =>
        <Button key={key} active={view === key} disabled={locked && key !== view}
          {...intent(key)}
          onClick={() => navigate(key)}>{tabs[key]}{key === 'renovations' && proposalDraft && <i title={s.reviewDraft} />}</Button>
      )}</nav>
      <div className="session">
        {readOnly ? <span className="viewer-indicator" title={c.readonly}><Icon name="eye" /><span>{s.readOnly}</span></span>
          : <Button icon="save" className={'status' + (dirty ? ' accent' : '')} label={busy ? c.pending : c.save}
            title={busy ? c.pending : dirty ? c.unsaved : c.save} disabled={!save} onClick={save}>
            <span>{busy ? c.pending : s.persist}</span>
            {dirty && <i role="status" aria-label={c.unsaved} />}
          </Button>}
        <Button icon="compass" className="primary tourbutton" label={s.walk} size={20} disabled={locked} {...intent('walkthrough')} onClick={() => navigate('walkthrough')}>
          <span>{s.walk}</span>
        </Button>
        <Button icon="menu" className="hamb" label={s.more} size={21} onClick={() => setPanel('menu')} />
      </div>
    </header>}
    <div className="studio-main">
      {children({ section, go, projectName: project.name, role: project.role, canViewBudget: mayViewBudget(project),
        showPermissions: sharing ? () => setPanel('share') : undefined, layouts: panel === 'layouts', showLayouts, showTools, save, previewName: setPreviewName, addToBudget, onProposalChange })}
    </div>
    {panel === 'menu' && <Modal title={project.name} className="side" close={close}>
      <Row icon="folders" title={c.projects} disabled={locked} onClick={() => navigate('projects')} />
      <Row icon="layers" title={s.layouts} sub={active + ' · ' + s.all} disabled={locked} onClick={() => showLayouts(true)} />
      <Row icon="sofa" title={c.assets} disabled={locked} onClick={() => navigate('library')} />
      <hr />
      <Row icon="plan" title={s.plan} disabled={locked} onClick={() => navigate('info')} />
      <Row icon="sun" title={s.sun} disabled={locked} onClick={() => navigate('info/energy')} />
      {variant?.survey && <Row icon="list" title={s.checks} disabled={locked} onClick={() => navigate('info/pending')} />}
      <hr />
      {level && <div className="native-ui level-select">{level}</div>}
      <Row icon="file" title={c.details} sub={readOnly ? c.readonly : c.notes} onClick={() => setPanel('details')} />
      {tools && <Row icon="build" title={s.tools} onClick={showTools} />}
      {sharing && <Row icon="share" title={s.permissions} onClick={() => setPanel('share')} />}
      <Row icon="user" title={s.settings} onClick={() => { close(); window.dispatchEvent(new Event('t3:open-account-settings')) }} />
      {!readOnly && <Button className="primary wideBtn" icon="save" disabled={!save} onClick={() => { close(); save?.() }}>{c.save}</Button>}
    </Modal>}
    {panel === 'details' && <Modal title={c.details} className="studio-wide" close={close} back={() => setPanel('menu')}>
      <div className="native-ui">{details}</div>
    </Modal>}
    {panel === 'share' && <Modal title={s.permissions} className="side" close={close} back={() => setPanel('menu')}>
      <div className="native-ui">{sharing}</div>
    </Modal>}
    {toolsVisited && <Modal title={s.tools} className="studio-wide" open={panel === 'tools'} close={close} back={() => setPanel('menu')}>
      <div className="native-ui stack">{tools}</div>
      {panel === 'tools' && saved}
    </Modal>}
    {error ? <div className="studio-warning" role="alert">{error}{reload && <Button className="outline" onClick={reload}>{c.reload}</Button>}</div>
      : surveyDraft ? <div className="studio-warning" role="status">{surveyCopy(locale).draft}</div>
      : panel !== 'tools' && saved}
  </div>
}
