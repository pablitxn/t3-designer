import { lazy, memo, Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { furnishedTemplate } from './survey/model'
import { surveyCopy } from './survey/copy'
import { ProjectAssetPicker } from './ProjectAssetPicker'
import { ProjectFoundationsSchema, projectFoundationReadiness } from '@t3-designer/scene-schema'
import { ProjectFoundations } from './ProjectFoundations'
import { updateFoundationFloor } from '@t3-designer/scene-model/foundation-scenes'
import { getFoundationsCopy } from './foundations-copy'
import type { PrivateCopy } from './copy'
import { goTo, mutate, PrivateApiError, request, type Project, type ProjectMember } from './api'
import { button, Field, Feedback, input, muted, panel, primary } from './ui'
import { energyIntegrationCopy } from '../energy/integration-copy'
import { useLocale } from '../i18n/useLocale'
import { RouteLink } from './WorkspaceNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { StudioIcon } from '../components/StudioIcon'
import type { TrialSelection } from '../editor/model'
import { workspacePage } from './workspace-pages'

const FoundationAgentWorkshop = lazy(() => import('./FoundationAgentWorkshop').then(module => ({ default: module.FoundationAgentWorkshop })))
const FoundationPreview = memo(workspacePage(() => import('./FoundationPreview').then(module => module.FoundationPreview)))
const ProjectCheckpoints = lazy(() => import('./ProjectCheckpoints').then(module => ({ default: module.ProjectCheckpoints })))
const ProjectScene = memo(workspacePage(() => import('./ProjectScene').then(module => module.ProjectScene)))
const ApartmentEditor = memo(workspacePage(() => import('../editor/ApartmentEditor').then(module => module.ApartmentEditor)))
const HomePlanning = workspacePage(() => import('./planning/HomePlanning').then(module => module.HomePlanning))
const ProjectEnergy = memo(workspacePage(() => import('../energy/ProjectEnergy').then(module => module.ProjectEnergy)))

// Mount costly hidden panels on first use and keep drafts and active runs alive after closing.
function DeferredDetails({ id, title, initiallyOpen = false, children }: {
  id?: string; title: string; initiallyOpen?: boolean; children: ReactNode
}) {
  const [visited, setVisited] = useState(initiallyOpen)
  return <details id={id} open={initiallyOpen} className={`${panel} tw:p-5`}
    onToggle={event => { if (event.currentTarget.open) setVisited(true) }}>
    <summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{title}</summary>
    {visited && <div className="tw:mt-5">{children}</div>}
  </details>
}

const readOnlyChange = () => undefined

function Sharing({ project, c }: { project: Project; c: PrivateCopy }) {
  const [members, setMembers] = useState<ProjectMember[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { const abort = new AbortController(); void request<{ members: ProjectMember[] }>(`/api/projects/${project.id}/members`, { signal: abort.signal }).then(data => setMembers(data.members)).catch(() => { if (!abort.signal.aborted) setError(c.shareFailed) }); return () => abort.abort() }, [project.id, c.shareFailed])
  async function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return
    const form = event.currentTarget; const data = new FormData(form); setBusy(true); setError('')
    try { await mutate(`/api/projects/${project.id}/members`, { email: String(data.get('email')).trim(), role: data.get('role') }); const response = await request<{ members: ProjectMember[] }>(`/api/projects/${project.id}/members`); setMembers(response.members); form.reset() }
    catch { setError(c.shareFailed) } finally { setBusy(false) }
  }
  async function remove(member: ProjectMember) {
    if (busy) return; setBusy(true); setError('')
    try { await mutate(`/api/projects/${project.id}/members/${member.userId}`, {}, 'DELETE'); setMembers(previous => previous?.filter(item => item.userId !== member.userId) ?? []) }
    catch { setError(c.shareFailed) } finally { setBusy(false) }
  }
  return <section className={`${panel} tw:p-5`}><h2 className="tw:mt-0 tw:text-lg tw:font-medium">{c.shared}</h2><p className={`${muted} tw:text-xs tw:leading-6`}>{c.shareIntro}</p><form className="tw:flex tw:flex-col tw:gap-4" onSubmit={event => { void share(event) }}><Field label={c.memberEmail}><input className={input} name="email" type="email" required maxLength={254} disabled={busy} /></Field><Field label={c.access}><select className={input} name="role" disabled={busy}><option value="viewer">{c.viewer}</option><option value="editor">{c.editor}</option></select></Field><button className={button} disabled={busy}>{busy ? c.pending : c.addMember}</button></form><Feedback message={error} error />{members?.length === 0 && <p className={`${muted} tw:text-xs tw:leading-5`}>{c.noMembers}</p>}{members?.map(member => <div key={member.userId} className="tw:mt-4 tw:border-0 tw:border-t tw:border-solid tw:border-[var(--settings-border)] tw:pt-4"><p className="tw:mb-1 tw:break-all tw:text-sm">{member.email}</p><p className={`${muted} tw:mt-0 tw:text-xs`}>{c[member.role]}</p><button className={button} disabled={busy} onClick={() => { void remove(member) }}>{c.remove}</button></div>)}</section>
}

export default function ProjectEditor({ id, c }: { id: string; c: PrivateCopy }) {
  const { locale } = useLocale()
  const energyCopy = energyIntegrationCopy[locale]
  const f = getFoundationsCopy(locale)
  const copy = useRef(c)
  useEffect(() => { copy.current = c }, [c])
  const [sourceProject, setProject] = useState<Project | null>(null)
  const project = useMemo(() => sourceProject?.scene?.apartment.id === 't3-template'
    ? { ...sourceProject, scene: furnishedTemplate(sourceProject.scene) } : sourceProject, [sourceProject])
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [conflict, setConflict] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showContext, setShowContext] = useState(false)
  const [showEnergy, setShowEnergy] = useState(false)
  const [walking, setWalking] = useState(false)
  const [planning, setPlanning] = useState(() => window.location.hash === '#planning')
  // A direct link to the plan should not boot a hidden 3D canvas. After
  // visiting Design, keep its undo history and any ongoing workshop alive.
  const [designVisited, setDesignVisited] = useState(!planning)
  const sectionNav = useRef<HTMLDivElement>(null)
  const [planningDraft, setPlanningDraft] = useState(false)
  const [surveyDraft, setSurveyDraft] = useState(false)
  const hasDraft = planningDraft || surveyDraft
  const [targetId, setTargetId] = useState<string>()
  const [trialSelection, setTrialSelection] = useState<TrialSelection>()
  const revealSection = useCallback(() => {
    const nav = sectionNav.current
    if (nav && (nav.getBoundingClientRect().top < 80 || window.innerWidth < 860)) {
      nav.scrollIntoView({ block: 'start' })
    }
  }, [])
  const showPlanning = useCallback((target?: string) => {
    setTargetId(target)
    setPlanning(true)
    window.history.replaceState(window.history.state, '', '#planning')
    revealSection()
  }, [revealSection])
  function showDesign() {
    setPlanning(false)
    setDesignVisited(true)
    setTargetId(undefined)
    window.history.replaceState(window.history.state, '', '#editor')
    revealSection()
  }
  useEffect(() => {
    const navigate = () => {
      const next = window.location.hash === '#planning'
      setPlanning(next)
      setTargetId(undefined)
      if (!next) setDesignVisited(true)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  const generation = useRef(0)
  const denyAccess = useCallback(() => {
    generation.current++
    setProject(null); setDirty(false); setConflict(false); setNotice(''); setError(copy.current.projectUnavailable)
  }, [])
  const load = useCallback(async (signal?: AbortSignal) => {
    setError(''); setNotice('')
    try { const { project } = await request<{ project: Project }>(`/api/projects/${id}`, { signal }); if (!signal?.aborted) { setProject(project); setDirty(false); setConflict(false) } }
    catch (reason) { if (!signal?.aborted) { if (reason instanceof PrivateApiError && [403, 404].includes(reason.status)) denyAccess(); else setError(copy.current.unavailable) } }
  }, [id, denyAccess])
  useEffect(() => { const abort = new AbortController(); void load(abort.signal); return () => { generation.current++; abort.abort() } }, [load])
  // Opening a form must not cancel an in-flight permission check. Inspect
  // the latest draft status when the response arrives, even after a save.
  const refreshMember = useEffectEvent((current: Project) => {
    if (current.role !== project?.role) {
      generation.current++
      setDirty(false); setConflict(false); setNotice('')
    }
    setProject(previous => previous && previous.role === current.role &&
      (dirty || hasDraft || previous.revision >= current.revision) ? previous : current)
  })
  useEffect(() => {
    const role = project?.role
    if (role !== 'viewer' && role !== 'editor') return
    const abort = new AbortController()
    let latest = 0
    const recheck = () => {
      if (document.hidden) return
      const sequence = ++latest
      // PrivateApp checks session identity on focus and on the same interval.
      // A background 401 using the previous account's cookie must not expire
      // the new account while its current session check is still in flight.
      void request<{ project: Project }>(`/api/projects/${id}`, { signal: abort.signal }, false).then(({ project: current }) => {
        if (abort.signal.aborted || sequence !== latest) return
        refreshMember(current)
      }).catch(reason => {
        if (!abort.signal.aborted && sequence === latest && reason instanceof PrivateApiError && [403, 404].includes(reason.status)) denyAccess()
      })
    }
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', recheck)
    const interval = setInterval(recheck, 60_000)
    return () => { abort.abort(); clearInterval(interval); window.removeEventListener('focus', recheck); document.removeEventListener('visibilitychange', recheck) }
  }, [id, project?.role, denyAccess])
  useEffect(() => {
    if (!dirty && !hasDraft) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const beforeNavigate = (event: Event) => { if (!window.confirm(copy.current.discard)) event.preventDefault() }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('t3:before-navigate', beforeNavigate)
    return () => { window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('t3:before-navigate', beforeNavigate) }
  }, [dirty, hasDraft, id])
  // Metadata edits must not clone every floor or invalidate the 3D editor.
  const changeScene = useCallback((scene: NonNullable<Project['scene']>) => {
    if (busy || project?.role === 'viewer') return
    setProject(current => {
      if (!current || current.role === 'viewer') return current
      const models = current.foundationModels
      return { ...current, scene, foundationModels: models?.levels.length ? updateFoundationFloor(models, scene) : models }
    })
    setDirty(true); setNotice('')
  }, [busy, project?.role])
  function change(next: Project) {
    if (busy || project?.role === 'viewer') return
    setProject(next); setDirty(true); setNotice('')
  }
  function applied(next: Project) { setProject(next); setDirty(false); setConflict(false); setError(''); setNotice(copy.current.saved) }
  function selectFloor(levelId: string) {
    if (!project?.foundationModels || !project.scene || busy || conflict) return
    const models = updateFoundationFloor(project.foundationModels, project.scene)
    const floor = models.levels.find(level => level.id === levelId)
    if (!floor) return
    setProject({ ...project, scene: floor.scene, foundationModels: { ...models, activeLevelId: floor.id } })
    if (project.role !== 'viewer') setDirty(true)
  }
  async function save() {
    if (!project || busy || uploading || surveyDraft || !dirty || !project.name.trim()) return
    if (project.foundations && !ProjectFoundationsSchema.safeParse(project.foundations).success) { setError(f.invalidFields); return }
    setBusy(true); setError(''); setNotice(''); const version = generation.current
    try { const data = await mutate<{ project: Project }>(`/api/projects/${id}`, { revision: project.revision, name: project.name.trim(), notes: project.notes, planning: project.planning, ...(project.scene ? { scene: project.scene } : {}), ...(project.foundations ? { foundations: project.foundations } : {}), ...(project.foundationModels?.levels.length ? { levels: project.foundationModels.levels, activeLevelId: project.foundationModels.activeLevelId } : {}) }, 'PUT'); if (generation.current === version) { setProject(data.project); setDirty(false); setConflict(false); setNotice(c.saved) } }
    catch (reason) {
      if (generation.current === version) {
        if (reason instanceof PrivateApiError && [403, 404].includes(reason.status)) {
          // Membership may have been removed or changed to viewer during editing.
          setProject(null); setDirty(false); setConflict(false)
          if (reason.status === 403) await load()
          else setError(c.projectUnavailable)
        } else {
          const stale = reason instanceof PrivateApiError && reason.status === 409
          setConflict(stale); setError(stale ? c.conflict : c.genericError)
        }
      }
    } finally { setBusy(false) }
  }
  async function duplicate() { if (busy) return; setBusy(true); setError(''); try { const data = await mutate<{ project: Project }>(`/api/projects/${id}/clone`, {}); goTo(`/app/projects/${data.project.id}`) } catch { setError(c.genericError) } finally { setBusy(false) } }
  if (!project) return <><Feedback message={error} error />{error ? <button className={button} onClick={() => { void load() }}>{c.retry}</button> : <p role="status" className={muted}>{c.loading}</p>}</>
  const editable = project.role !== 'viewer'
  const scene = project.scene
  const buildingCandidate = project.foundationModels?.building?.candidate
  const registration = buildingCandidate?.target === 'building' ? buildingCandidate.dwellingRegistration : undefined
  const staleRegistration = !!registration && registration.dwellingVersionId !== project.foundationModels?.dwelling?.versionId
  const ready = !staleRegistration && projectFoundationReadiness(project.foundations ?? null, scene !== null).ready
  const agentTitle = locale === 'es' ? 'Agentes de vivienda y edificio' : locale === 'fr' ? 'Agents du logement et du bâtiment' : 'Home and building agents'
  const agents = project.foundations && <Suspense fallback={<p className={muted} role="status">{c.loading}</p>}><div className="tw:grid tw:min-w-0 tw:gap-5">{(['dwelling', 'building'] as const).map(target => <FoundationAgentWorkshop key={target} projectId={project.id} target={target} revision={project.revision} language={locale} readOnly={!editable || busy || conflict} dirty={dirty || uploading} acceptedVersionId={project.foundationModels?.[target]?.versionId} acceptedOfficialResearch={target === 'building' && project.foundationModels?.building?.candidate.target === 'building' ? project.foundationModels.building.candidate.officialResearch : undefined} onProjectUpdated={applied} onBusyChange={setBusy} renderPreview={candidate => <FoundationPreview candidate={candidate} language={locale} />} />)}</div></Suspense>
  return <>
    <RouteLink href="/app" className="project-back">← {c.backProjects}</RouteLink>
    <div className={`project-savebar${walking ? ' is-walking' : ''}`}>
      <div className="project-savebar-main">
        <div className="tw:min-w-0">
          <h1 title={project.name}>{project.name}</h1>
          <p>{c[project.role]} · {c.revision} {project.revision}{dirty && <strong> · {c.unsaved}</strong>}
            {surveyDraft && <strong role="status"> · {surveyCopy(locale).draft}</strong>}</p>
        </div>
        <div className="tw:flex tw:items-center tw:gap-2">
          <button className={`${button} project-duplicate`} disabled={busy || uploading || dirty || surveyDraft}
            aria-label={c.duplicate} title={dirty ? c.unsaved : c.duplicate} onClick={() => { void duplicate() }}>
            <WorkspaceIcon name="copy" /><span>{c.duplicate}</span>
          </button>
          {editable && <button className={primary} disabled={busy || uploading || surveyDraft || !dirty || conflict || !project.name.trim()} onClick={() => { void save() }}>
            <WorkspaceIcon name="save" />{busy ? c.pending : c.save}
          </button>}
        </div>
      </div>
      <Feedback message={error} error />
      <Feedback message={notice} />
      {conflict && <button className={`${button} tw:mb-3`} onClick={() => { void load() }}>{c.reload}</button>}
    </div>
    {!editable && <Feedback message={c.readonly} />}
    {!walking && <div className="project-sections" ref={sectionNav}>
      <button aria-pressed={!planning} onClick={showDesign}>
        <StudioIcon name="plan" size={18} />{c.scene}
      </button>
      <button disabled={surveyDraft} aria-pressed={planning} onPointerEnter={HomePlanning.preload} onFocus={HomePlanning.preload} onClick={() => showPlanning()}>
        <StudioIcon name="calendar" size={18} />{c.planning}
      </button>
    </div>}
    {planning && <HomePlanning key={project.role} project={project} ready={ready} readOnly={!editable || busy || conflict || uploading}
      onDraftChange={setPlanningDraft}
      initialTargetId={targetId} onCatalogChange={changeScene} onChange={next => change({ ...project, planning: next })}
      onKeep={(next, selection) => { setTrialSelection(selection); changeScene(next); showDesign() }} />}
    {designVisited && <div className="tw:flex tw:flex-col tw:gap-5" style={planning ? { display: 'none' } : undefined}>
      {staleRegistration && <Feedback message={f.staleRegistration} />}
      {!ready && project.foundations && <ProjectFoundations projectId={project.id} value={project.foundations} language={locale} readOnly={!editable || busy || conflict} onChange={foundations => change({ ...project, foundations })} onBusyChange={setUploading} />}
      {ready && project.foundations && <DeferredDetails title={f.reviewTitle}>
        <ProjectFoundations projectId={project.id} value={project.foundations} language={locale} readOnly showProgress={false} onChange={readOnlyChange} onBusyChange={readOnlyChange} />
      </DeferredDetails>}
      {project.foundations && (ready ? <DeferredDetails id="foundation-agents" title={agentTitle} initiallyOpen={!!new URLSearchParams(window.location.search).get('runId')}>
        {agents}
      </DeferredDetails> : agents)}
      {ready && project.foundationModels && <Suspense fallback={null}><ProjectCheckpoints projectId={project.id} revision={project.revision} language={locale} readOnly={!editable || busy || conflict} dirty={dirty || uploading} onProjectUpdated={applied} onBusyChange={setBusy} /></Suspense>}
      {ready && (project.foundationModels?.levels.length ?? 0) > 1 && <Field label={f.level}><select className={input} value={project.foundationModels!.activeLevelId ?? ''} disabled={busy || conflict || walking} onChange={event => selectFloor(event.target.value)}>{project.foundationModels!.levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}</select></Field>}
      {ready && scene && <><section className="tw:min-w-0" aria-label={c.scene}><ApartmentEditor key={project.foundationModels?.activeLevelId ?? project.id} snapshot={scene} foundationModels={project.foundationModels} onWalkingChange={setWalking} surveyDraft={surveyDraft} onSurveyDraft={setSurveyDraft} onPlan={showPlanning} trialSelection={trialSelection} readOnly={!editable || busy || conflict} onChange={changeScene} /></section><details className={`${panel} tw:p-5`} onToggle={event => setShowContext(event.currentTarget.open)}><summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{c.buildingContext}</summary>{showContext && <div className="tw:mt-5"><ProjectScene snapshot={scene} foundationModels={project.foundationModels} readOnly onChange={readOnlyChange} /></div>}</details><details className={`${panel} tw:p-5`} onToggle={event => setShowEnergy(event.currentTarget.open)}><summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{energyCopy.privateTitle}</summary>{showEnergy && <div className="tw:mt-5"><ProjectEnergy snapshot={scene} readOnly={!editable || busy || conflict} onChange={changeScene} /></div>}</details></>}
      <aside className="tw:grid tw:min-w-0 tw:items-start tw:gap-5 tw:md:grid-cols-2 tw:xl:grid-cols-3"><section className={`${panel} tw:p-5`}><h2 className="tw:mt-0 tw:text-lg tw:font-medium">{c.details}</h2><div className="tw:flex tw:flex-col tw:gap-5"><Field label={c.projectName}><input className={input} value={project.name} maxLength={120} required readOnly={!editable} disabled={busy || uploading || conflict} onChange={event => change({ ...project, name: event.target.value })} /></Field><Field label={c.notes} help={c.notesHelp}><textarea className={`${input} tw:min-h-36 tw:resize-y tw:font-[inherit]`} value={project.notes} maxLength={12000} placeholder={c.notesPlaceholder} readOnly={!editable} disabled={busy || uploading || conflict} onChange={event => change({ ...project, notes: event.target.value })} /></Field></div></section>{ready && scene && editable && <ProjectAssetPicker projectId={project.id} scene={scene} onChange={changeScene} disabled={busy || conflict} onBusyChange={setBusy} />}{project.role === 'owner' && <Sharing project={project} c={c} />}</aside>
    </div>}
  </>
}
