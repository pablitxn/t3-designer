import { lazy, memo, Suspense, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import { furnishedTemplate } from './survey/model'
import { surveyCopy } from './survey/copy'
import { ProjectAssetPicker } from './ProjectAssetPicker'
import { HomePlanSchema, ProjectFoundationsSchema, projectFoundationReadiness } from '@t3-designer/scene-schema'
import { ProjectFoundations } from './ProjectFoundations'
import { updateFoundationFloor } from '@t3-designer/scene-model/foundation-scenes'
import { getFoundationsCopy } from './foundations-copy'
import type { PrivateCopy } from './copy'
import { Sharing } from './Sharing'
import { mayViewBudget, PrivateApiError, readProject, saveProject, type Project } from './api'
import { button, Field, Feedback, input, muted, panel, primary } from './ui'
import { useLocale } from '../i18n/useLocale'
import { RouteLink } from './WorkspaceNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { StudioIcon } from '../components/StudioIcon'
import type { TrialSelection } from '../editor/model'
import { workspacePage } from './workspace-pages'
import { emptyPlan } from './planning/model'
import { useProjectNavigation } from './studio/navigation'
import { ProjectWorkspace } from './studio/ProjectWorkspace'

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

// Keep references to the immutable data returned by the API. In particular,
// the locally furnished template must still be sent on its first save.
function savedVersion({ id, revision, scene, foundations, foundationModels, planning }: Project, etag: string | null = null) {
  return { id, revision, scene, foundations, foundationModels, planning, etag }
}

export default function ProjectEditor({ id, c }: { id: string; c: PrivateCopy }) {
  const { locale } = useLocale()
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
  const [planningDraft, setPlanningDraft] = useState(false)
  const [editingCell, setEditingCell] = useState(false)
  const [surveyDraft, setSurveyDraft] = useState(false)
  const [proposalDraft, setProposalDraft] = useState(false)
  const hasDraft = planningDraft || editingCell || surveyDraft || proposalDraft
  const [trialSelection, setTrialSelection] = useState<TrialSelection>()
  const { section, go, designVisited, targetId, sectionNav, showPlanning, showDesign } = useProjectNavigation(surveyDraft, planningDraft || editingCell)
  const walking = section === 'walkthrough'
  const budget = !!project && mayViewBudget(project)
  const planning = section === 'planning' && budget
  useEffect(() => {
    if (project && !budget && section === 'planning') showDesign()
  }, [project, budget, section, showDesign])
  const generation = useRef(0)
  // Keep the validator only for this mounted account and project. A discarded
  // remote revision must still be available after a local draft is closed.
  const saved = useRef<ReturnType<typeof savedVersion> | null>(null)
  const denyAccess = useCallback(() => {
    generation.current++
    saved.current = null
    setProject(null); setDirty(false); setConflict(false); setNotice(''); setError(copy.current.projectUnavailable)
  }, [])
  const load = useCallback(async (signal?: AbortSignal) => {
    setError(''); setNotice('')
    try {
      const data = await readProject(id, signal)
      if (data && !signal?.aborted) {
        saved.current = savedVersion(data.project, data.etag)
        setProject(data.project); setDirty(false); setConflict(false)
      }
    } catch (reason) {
      if (signal?.aborted) return
      if (reason instanceof PrivateApiError && [403, 404].includes(reason.status)) denyAccess()
      else setError(copy.current.unavailable)
    }
  }, [id, denyAccess])
  useEffect(() => { const abort = new AbortController(); void load(abort.signal); return () => { generation.current++; abort.abort() } }, [load])
  // Opening a form must not cancel an in-flight permission check. Inspect
  // the latest draft status when the response arrives, even after a save.
  const refreshMember = useEffectEvent((current: Project, tag: string | null) => {
    const financialChange = project && mayViewBudget(current) !== mayViewBudget(project)
    const acceptRevision = !dirty && !hasDraft
    if (!project || current.role !== project.role || (acceptRevision && current.revision > project.revision)) {
      saved.current = savedVersion(current, tag)
    } else if (saved.current) {
      if (financialChange) saved.current.planning = current.planning
      saved.current.etag = current.revision === saved.current.revision ? tag : null
    }
    if (current.role !== project?.role || financialChange) {
      generation.current++
      setPlanningDraft(false); setEditingCell(false); setTrialSelection(undefined)
      if (current.role !== project?.role) { setDirty(false); setConflict(false); setNotice('') }
    }
    setProject(previous => {
      if (!previous || previous.role !== current.role || (acceptRevision && previous.revision < current.revision)) return current
      if (!financialChange && previous.canDuplicate === current.canDuplicate) return previous
      // Keep unrelated unsaved design edits, but drop stale financial data immediately.
      return { ...previous, canDuplicate: current.canDuplicate, canViewBudget: current.canViewBudget,
        planning: financialChange ? current.planning : previous.planning }
    })
  })
  useEffect(() => {
    // An owner can archive or delete the open project in a different tab.
    if (!project?.role) return
    const abort = new AbortController()
    let latest = 0
    let queued: number | undefined
    const check = (sequence: number) => {
      queued = undefined
      // PrivateApp checks session identity on focus and on the same interval.
      // A background 401 using the previous account's cookie must not expire
      // the new account while its current session check is still in flight.
      void readProject(id, abort.signal, { etag: saved.current?.etag ?? null }).then(data => {
        if (!data || abort.signal.aborted || sequence !== latest) return
        refreshMember(data.project, data.etag)
      }).catch(reason => {
        if (!abort.signal.aborted && sequence === latest && reason instanceof PrivateApiError && [403, 404].includes(reason.status)) denyAccess()
      })
    }
    // Returning to a tab can dispatch visibilitychange and focus together.
    // Coalesce just that turn, never reuse a check that is already in flight.
    const recheck = () => {
      if (document.hidden || queued !== undefined) return
      const sequence = ++latest
      queued = window.setTimeout(() => check(sequence), 0)
    }
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', recheck)
    const interval = setInterval(recheck, 60_000)
    return () => {
      abort.abort(); clearInterval(interval); clearTimeout(queued)
      window.removeEventListener('focus', recheck)
      document.removeEventListener('visibilitychange', recheck)
    }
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
  function applied(next: Project, etag: string | null = null) {
    saved.current = savedVersion(next, etag)
    setProject(next); setDirty(false); setConflict(false); setError(''); setNotice(copy.current.saved)
  }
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
    try {
      const base = saved.current
      const designChanged = !base || base.id !== project.id || base.revision !== project.revision ||
        base.scene !== project.scene || base.foundations !== project.foundations || base.foundationModels !== project.foundationModels
      const data = await saveProject(id, {
        revision: project.revision, name: project.name.trim(), notes: project.notes,
        ...(budget && (designChanged || base?.planning !== project.planning) ? { planning: project.planning } : {}),
        ...(designChanged && project.scene ? { scene: project.scene } : {}),
        ...(designChanged && project.foundations ? { foundations: project.foundations } : {}),
        ...(designChanged && project.foundationModels?.levels.length ? { levels: project.foundationModels.levels, activeLevelId: project.foundationModels.activeLevelId } : {}),
      }, designChanged ? undefined : project)
      if (generation.current === version) applied(data.project, data.etag)
    } catch (reason) {
      if (generation.current === version) {
        if (reason instanceof PrivateApiError && [403, 404].includes(reason.status)) {
          // Membership may have been removed or changed to viewer during editing.
          saved.current = null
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
  if (!project) return <><Feedback message={error} error />{error ? <button className={button} onClick={() => { void load() }}>{c.retry}</button> : <p role="status" className={muted}>{c.loading}</p>}</>
  const editable = project.role !== 'viewer'
  const scene = project.scene
  const buildingCandidate = project.foundationModels?.building?.candidate
  const registration = buildingCandidate?.target === 'building' ? buildingCandidate.dwellingRegistration : undefined
  const staleRegistration = !!registration && registration.dwellingVersionId !== project.foundationModels?.dwelling?.versionId
  const ready = !staleRegistration && projectFoundationReadiness(project.foundations ?? null, scene !== null).ready
  const agentTitle = locale === 'es' ? 'Agentes de vivienda y edificio' : locale === 'fr' ? 'Agents du logement et du bâtiment' : 'Home and building agents'
  const agents = project.foundations && <Suspense fallback={<p className={muted} role="status">{c.loading}</p>}><div className="tw:grid tw:min-w-0 tw:gap-5">{(['dwelling', 'building'] as const).map(target => <FoundationAgentWorkshop key={target} projectId={project.id} target={target} revision={project.revision} language={locale} readOnly={!editable || busy || conflict} dirty={dirty || uploading || hasDraft} acceptedVersionId={project.foundationModels?.[target]?.versionId} acceptedOfficialResearch={target === 'building' && project.foundationModels?.building?.candidate.target === 'building' ? project.foundationModels.building.candidate.officialResearch : undefined} onProjectUpdated={applied} onBusyChange={setBusy} renderPreview={candidate => <FoundationPreview candidate={candidate} language={locale} />} />)}</div></Suspense>
  const disabled = !editable || busy || conflict || uploading
  const plan = planning && <HomePlanning key={project.role} project={project} ready={ready} readOnly={!editable || busy || conflict || uploading}
      onDraftChange={setPlanningDraft} onCellDraft={setEditingCell}
      initialTargetId={targetId} onCatalogChange={changeScene} onChange={next => change({ ...project, planning: next })}
      onKeep={(next, selection) => { setTrialSelection(selection); changeScene(next); showDesign() }} />
  const level = ready && (project.foundationModels?.levels.length ?? 0) > 1 && <Field label={f.level}><select className={input} value={project.foundationModels!.activeLevelId ?? ''} disabled={busy || conflict || walking || surveyDraft || proposalDraft || planningDraft} onChange={event => selectFloor(event.target.value)}>{project.foundationModels!.levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}</select></Field>
  const share = project.role === 'owner' && <Sharing id={project.id} c={c} />
  const metadata = <aside className="tw:grid tw:min-w-0 tw:items-start tw:gap-5 tw:md:grid-cols-2"><section className={`${panel} tw:p-5`}><h2 className="tw:mt-0 tw:text-lg tw:font-medium">{c.details}</h2><div className="tw:flex tw:flex-col tw:gap-5"><Field label={c.projectName}><input className={input} value={project.name} maxLength={120} required readOnly={!editable} disabled={busy || uploading || conflict} onChange={event => change({ ...project, name: event.target.value })} /></Field><Field label={c.notes} help={c.notesHelp}><textarea className={`${input} tw:min-h-36 tw:resize-y tw:font-[inherit]`} value={project.notes} maxLength={12000} placeholder={c.notesPlaceholder} readOnly={!editable} disabled={busy || uploading || conflict} onChange={event => change({ ...project, notes: event.target.value })} /></Field></div></section>{ready && scene && editable && <ProjectAssetPicker projectId={project.id} scene={scene} onChange={changeScene} disabled={busy || conflict} onBusyChange={setBusy} />}</aside>
  const workshops = (project.foundations || project.foundationModels) && <>
      {ready && project.foundations && <DeferredDetails title={f.reviewTitle}>
        <ProjectFoundations projectId={project.id} value={project.foundations} language={locale} readOnly showProgress={false} onChange={readOnlyChange} onBusyChange={readOnlyChange} />
      </DeferredDetails>}
      {project.foundations && (ready ? <DeferredDetails id="foundation-agents" title={agentTitle} initiallyOpen={!!new URLSearchParams(window.location.search).get('runId')}>
        {agents}
      </DeferredDetails> : agents)}
      {ready && project.foundationModels && <Suspense fallback={null}><ProjectCheckpoints projectId={project.id} revision={project.revision} language={locale} readOnly={!editable || busy || conflict} dirty={dirty || uploading || hasDraft} onProjectUpdated={applied} onBusyChange={setBusy} /></Suspense>}
    </>
  if (ready && scene) {
    return <ProjectWorkspace key={project.role} project={project} section={section} go={go} dirty={dirty || editingCell} busy={busy} error={error}
      notice={notice} reload={conflict ? () => { void load() } : undefined}
      surveyDraft={surveyDraft} planningDraft={planningDraft} proposalDraft={proposalDraft} onProposalChange={setProposalDraft}
      save={disabled || surveyDraft || planningDraft || (!dirty && !editingCell) || !project.name.trim() ? undefined : () => { void save() }}
      details={metadata} tools={workshops} level={level} sharing={share} preloadPlan={HomePlanning.preload}
      addToBudget={disabled || !budget ? undefined : additions => {
        const previous = project.planning ?? emptyPlan
        const fresh = additions.filter(row => !previous.items.some(item => item.id === row.id))
        const next = HomePlanSchema.safeParse({ ...previous, items: [...previous.items, ...fresh] })
        if (!next.success) return false
        if (fresh.length) change({ ...project, planning: next.data })
        showPlanning()
        return true
      }}>
      {workspace => <>
        {plan}
        {designVisited && <ApartmentEditor key={project.foundationModels?.activeLevelId ?? project.id}
          snapshot={scene} foundationModels={project.foundationModels} workspace={workspace} projectId={project.id}
          planning={budget ? project.planning ?? emptyPlan : emptyPlan} onBusyChange={setBusy} onCatalogChange={changeScene}
          surveyDraft={surveyDraft} onSurveyDraft={setSurveyDraft} onPlan={budget ? showPlanning : undefined} trialSelection={trialSelection}
          readOnly={disabled} onChange={changeScene}
          building={<ProjectScene snapshot={scene} foundationModels={project.foundationModels} readOnly onChange={readOnlyChange} />}
          energy={<ProjectEnergy snapshot={scene} readOnly={disabled} onChange={changeScene} />}
        />}
      </>}
    </ProjectWorkspace>
  }
  return <>
    <div className={`project-savebar${walking ? ' is-walking' : ''}`}>
      <div className="project-savebar-main">
        <RouteLink href="/app" className="project-back" aria-label={c.backProjects} title={c.backProjects}>
          <WorkspaceIcon name="back" size={18} /><span>{c.backProjects}</span>
        </RouteLink>
        <h1 title={project.name}>{project.name}</h1>
        {dirty && <strong className="project-dirty" role="status" title={c.unsaved}><span>{c.unsaved}</span></strong>}
        {editable && <button className={primary} aria-label={busy ? c.pending : c.save} title={busy ? c.pending : c.save}
          disabled={busy || uploading || surveyDraft || !dirty || conflict || !project.name.trim()} onClick={() => { void save() }}>
          <WorkspaceIcon name="save" /><span>{busy ? c.pending : c.save}</span>
        </button>}
      </div>
      {surveyDraft && <strong role="status">{surveyCopy(locale).draft}</strong>}
      <Feedback message={error} error />
      <Feedback message={notice} />
      {conflict && <button className={`${button} tw:mb-3`} onClick={() => { void load() }}>{c.reload}</button>}
    </div>
    {!editable && <Feedback message={c.readonly} />}
    {!walking && <div className="project-sections" ref={sectionNav}>
      <button type="button" aria-pressed={!planning} onClick={showDesign}>
        <StudioIcon name="plan" size={18} />{c.scene}
      </button>
      {budget && <button type="button" disabled={surveyDraft} aria-pressed={planning} onPointerEnter={HomePlanning.preload} onFocus={HomePlanning.preload} onClick={() => showPlanning()}>
        <StudioIcon name="calendar" size={18} />{c.planning}
      </button>}
    </div>}
    {plan}
    {designVisited && <div className="tw:flex tw:flex-col tw:gap-5" style={planning ? { display: 'none' } : undefined}>
      {staleRegistration && <Feedback message={f.staleRegistration} />}
      {!ready && project.foundations && <ProjectFoundations projectId={project.id} value={project.foundations} language={locale} readOnly={!editable || busy || conflict} onChange={foundations => change({ ...project, foundations })} onBusyChange={setUploading} />}
      {workshops}
      {level}

      {metadata}
      {share}
    </div>}
  </>
}
