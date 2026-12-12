import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Asset } from '@t3-designer/asset-schema'
import { ProjectFoundationsSchema, projectFoundationReadiness } from '@t3-designer/scene-schema'
import { ProjectFoundations } from './ProjectFoundations'
import { updateFoundationFloor } from './foundation-scenes'
import { getFoundationsCopy } from './foundations-copy'
import { ApplicationSettings } from '../components/ApplicationSettings'
import { listenForThemeChanges } from '../lib/theme'
import { analytics } from '../lib/analytics'
import { getPrivateCopy, type PrivateCopy } from './copy'
import { goTo, mutate, PrivateApiError, request, type AccountUser, type Project, type ProjectMember } from './api'
import { button, Field, Feedback, input, muted, panel, primary } from './ui'
import { energyIntegrationCopy } from '../energy/integration-copy'
import { useLocale } from '../i18n/useLocale'
import { CreditWallet, People } from './AccountHub'
import { getAccountCopy } from './account-copy'
import type { InvitationMetadata } from './account-api'
import { getUsageCopy } from './usage-copy'
import { RouteLink, WorkspaceNavigation } from './WorkspaceNavigation'
import { Projects } from './Projects'
import { WorkspaceIcon } from './WorkspaceIcon'
import { PlanMark } from './PlanMark'
import { StudioMark } from '../components/StudioMark'
import './workspace.css'

const UsagePage = lazy(() => import('./UsagePage').then(module => ({ default: module.UsagePage })))
const FoundationAgentWorkshop = lazy(() => import('./FoundationAgentWorkshop').then(module => ({ default: module.FoundationAgentWorkshop })))
const FoundationPreview = lazy(() => import('./FoundationPreview').then(module => ({ default: module.FoundationPreview })))
const ProjectCheckpoints = lazy(() => import('./ProjectCheckpoints').then(module => ({ default: module.ProjectCheckpoints })))
const ProjectGenerator = lazy(() => import('./ProjectGenerator').then(module => ({ default: module.ProjectGenerator })))

const AssetsExplorer = lazy(() => import('../components/AssetsExplorer').then(module => ({ default: module.AssetsExplorer })))
const ProjectScene = lazy(() => import('./ProjectScene').then(module => ({ default: module.ProjectScene })))
const ApartmentEditor = lazy(() => import('../editor/ApartmentEditor').then(module => ({ default: module.ApartmentEditor })))
const ProjectEnergy = lazy(() => import('../energy/ProjectEnergy').then(module => ({ default: module.ProjectEnergy })))

function AccountForm({ invitation, recovery, token, c, language, onSignedIn, onRecovered }: { invitation: boolean; recovery: boolean; token: string; c: PrivateCopy; language: string; onSignedIn: (user: AccountUser) => void; onRecovered: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const passwordId = useId()
  const [metadata, setMetadata] = useState<InvitationMetadata | null>(null)
  const [checkingInvitation, setCheckingInvitation] = useState(invitation && !!token)
  const [invalidInvitation, setInvalidInvitation] = useState(false)
  const a = getAccountCopy(language)
  useEffect(() => {
    if (!invitation || !token) return
    const abort = new AbortController()
    void request<{ invitation: InvitationMetadata }>('/api/account/invitation', { method: 'POST', body: JSON.stringify({ token }), signal: abort.signal }, false).then(data => { setMetadata(data.invitation); setCheckingInvitation(false) }).catch(() => { if (!abort.signal.aborted) { setInvalidInvitation(true); setCheckingInvitation(false) } })
    return () => abort.abort()
  }, [invitation, token])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || checkingInvitation || invalidInvitation || ((invitation || recovery) && !token)) return
    const data = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try {
      if (recovery) {
        await mutate('/api/account/reset-password', { token, password: String(data.get('password')) }, 'POST', false)
        onRecovered(); goTo('/login', true, true); return
      }
      const body = { email: String(data.get('email')).trim(), password: String(data.get('password')), ...(invitation ? { token, name: String(data.get('name')).trim() } : {}) }
      const { user } = await mutate<{ user: AccountUser }>(`/api/account/${invitation ? 'accept-invitation' : 'sign-in'}`, body, 'POST', false)
      onSignedIn(user); goTo('/app', true)
    } catch (reason) {
      setError(reason instanceof PrivateApiError && reason.status < 500 ? recovery ? c.recoveryFailed : invitation ? c.inviteFailed : c.loginFailed : c.serverUnavailable)
    } finally { setBusy(false) }
  }
  return <div className="account-entry">
    <div className="account-entry-layout">
      <div className="account-introduction">
        <h1>{recovery ? c.recoverTitle : invitation ? c.inviteTitle : c.loginTitle}</h1>
        <p>{recovery ? c.recoverIntro : invitation ? c.inviteIntro : c.loginIntro}</p>
        <PlanMark />
      </div>
      <section className="account-form" aria-label={recovery ? c.resetPassword : invitation ? c.acceptInvite : c.signIn}>
      {metadata && <div className="tw:mb-6 tw:rounded-lg tw:bg-[var(--settings-accent-soft)] tw:p-4 tw:text-sm tw:leading-6"><strong>{metadata.tier === 'premium' ? a.premium : `${metadata.trialCredits} ${a.creditUnit} · ${metadata.trialDays} ${language.startsWith('es') ? 'días' : language.startsWith('fr') ? 'jours' : 'days'}`}</strong><p className="tw:mb-0 tw:text-xs">{metadata.tier === 'premium' ? a.invitePremium : a.trialWelcome}</p><p className="tw:mb-0 tw:text-xs">{a.free}</p></div>}
      {checkingInvitation ? <p role="status" className={muted}>{c.loading}</p> : invalidInvitation || ((invitation || recovery) && !token) ? <Feedback message={recovery ? c.recoveryFailed : c.invalidInvite} error /> : <form onSubmit={event => { void submit(event) }} className="tw:flex tw:flex-col tw:gap-5" aria-busy={busy}>
        {invitation && <Field label={c.name}><input className={input} name="name" autoComplete="name" required maxLength={100} disabled={busy} /></Field>}
        {!recovery && <Field label={c.email}><input className={input} name="email" type="email" autoComplete="email" defaultValue={metadata?.email ?? ''} required maxLength={254} disabled={busy} /></Field>}
        <div className="tw:grid tw:gap-2">
          <label className="tw:text-sm tw:font-medium" htmlFor={passwordId}>{c.password}</label>
          <div className="account-password">
            <input id={passwordId} className={input} name="password" type={showPassword ? 'text' : 'password'}
              autoComplete={invitation || recovery ? 'new-password' : 'current-password'}
              aria-describedby={invitation || recovery ? passwordId + '-help' : undefined}
              minLength={invitation || recovery ? 12 : undefined} maxLength={128} required disabled={busy} />
            <button type="button" aria-label={showPassword ? c.hidePassword : c.showPassword} title={showPassword ? c.hidePassword : c.showPassword}
              disabled={busy} onClick={() => setShowPassword(previous => !previous)}>
              <WorkspaceIcon name={showPassword ? 'hide' : 'show'} size={20} />
            </button>
          </div>
          {(invitation || recovery) && <span id={passwordId + '-help'} className={`${muted} tw:text-xs`}>{c.passwordHelp}</span>}
        </div>
        <Feedback message={error} error />
        <button type="submit" disabled={busy} className={primary}>
          {busy ? c.pending : recovery ? c.resetPassword : invitation ? c.acceptInvite : c.signIn} <WorkspaceIcon name="arrow" />
        </button>
      </form>}
      <div className="account-support">
        {!recovery && <p>{c.invitedOnly}</p>}
        {!invitation && <p>{c.recoveryHelp}</p>}
        <a href="/#apartment">{c.exploreDemo} <WorkspaceIcon name="arrow" size={16} /></a>
      </div>
      </section>
    </div>
  </div>
}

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

function AssetPicker({ project, c, onChange, disabled, onBusyChange }: { project: Project & { scene: NonNullable<Project['scene']> }; c: PrivateCopy; onChange: (project: Project) => void; disabled: boolean; onBusyChange: (busy: boolean) => void }) {
  const [assets, setAssets] = useState<Asset[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const { i18n } = useTranslation()
  const words = i18n.resolvedLanguage === 'es' ? { title: 'Agregar desde mis assets', add: 'Agregar al proyecto', empty: 'Tu biblioteca está vacía. Creá un asset en el taller para usarlo acá.', note: 'Se agregará el modelo al proyecto para compartirlo con sus miembros.' } : i18n.resolvedLanguage === 'fr' ? { title: 'Ajouter depuis mes assets', add: 'Ajouter au projet', empty: 'Votre bibliothèque est vide. Créez un asset dans l’atelier.', note: 'Le modèle sera ajouté au projet et partagé avec ses membres.' } : { title: 'Add from my assets', add: 'Add to project', empty: 'Your library is empty. Create an asset in the workshop to use it here.', note: 'The model will be added to this project and shared with its members.' }
  useEffect(() => { const abort = new AbortController(); void request<{ assets: Asset[] }>('/api/assets', { signal: abort.signal }).then(data => { setAssets(data.assets); setSelected(data.assets[0]?.id ?? '') }).catch(() => { if (!abort.signal.aborted) setError(c.unavailable) }); return () => abort.abort() }, [c.unavailable])
  async function attach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy || disabled || !selected) return
    setBusy(true); onBusyChange(true); setError('')
    try {
      const { asset } = await mutate<{ asset: { id: string; label: string; dimensions: [number, number, number]; url: string } }>(`/api/projects/${project.id}/assets`, { assetId: selected })
      const added = { id: asset.id, label: asset.label, dimensions: asset.dimensions, url: asset.url, repoPath: `private/${asset.id}/model.glb`, evidence: 'Imported from your library', dimensionalStatus: 'estimated' as const, mobility: 'movable' as const }
      onChange({ ...project, scene: { ...project.scene, assets: [...project.scene.assets, added] } })
    } catch { setError(c.genericError) } finally { setBusy(false); onBusyChange(false) }
  }
  return <section className={`${panel} tw:p-5`}><h2 className="tw:mt-0 tw:text-lg tw:font-medium">{words.title}</h2><p className={`${muted} tw:text-xs tw:leading-6`}>{words.note}</p>{assets?.length ? <form className="tw:flex tw:flex-col tw:gap-3" onSubmit={event => { void attach(event) }}><label className="tw:sr-only" htmlFor="attach-asset">{c.assets}</label><select id="attach-asset" className={input} value={selected} onChange={event => setSelected(event.target.value)} disabled={busy || disabled}>{assets.map(asset => <option key={asset.id} value={asset.id}>{asset.label}</option>)}</select><button className={button} disabled={busy || disabled}>{busy ? c.pending : words.add}</button></form> : assets ? <p className={`${muted} tw:text-xs tw:leading-6`}>{words.empty}</p> : <p role="status" className={`${muted} tw:text-xs`}>{c.loading}</p>}<Feedback message={error} error /></section>
}

function ProjectEditor({ id, c }: { id: string; c: PrivateCopy }) {
  const { locale } = useLocale()
  const energyCopy = energyIntegrationCopy[locale]
  const f = getFoundationsCopy(locale)
  const copy = useRef(c)
  useEffect(() => { copy.current = c }, [c])
  const [project, setProject] = useState<Project | null>(null)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [conflict, setConflict] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showContext, setShowContext] = useState(false)
  const [showEnergy, setShowEnergy] = useState(false)
  const [walking, setWalking] = useState(false)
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
        // Preserve a member's local draft and viewer navigation. A changed role
        // takes effect immediately; a changed revision stays a save conflict
        // while the editor has unsaved changes.
        if (current.role !== role) { generation.current++; setDirty(false); setConflict(false); setNotice('') }
        setProject(previous => previous && previous.role === current.role && (dirty || previous.revision === current.revision) ? previous : current)
      }).catch(reason => {
        if (!abort.signal.aborted && sequence === latest && reason instanceof PrivateApiError && [403, 404].includes(reason.status)) denyAccess()
      })
    }
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', recheck)
    const interval = setInterval(recheck, 60_000)
    return () => { abort.abort(); clearInterval(interval); window.removeEventListener('focus', recheck); document.removeEventListener('visibilitychange', recheck) }
  }, [id, project?.role, dirty, denyAccess])
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const beforeNavigate = (event: Event) => { if (!window.confirm(copy.current.discard)) event.preventDefault() }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('t3:before-navigate', beforeNavigate)
    return () => { window.removeEventListener('beforeunload', beforeUnload); window.removeEventListener('t3:before-navigate', beforeNavigate) }
  }, [dirty, id])
  function change(next: Project) {
    if (busy || project?.role === 'viewer') return
    if (next.foundationModels?.levels.length && next.scene) next = { ...next, foundationModels: updateFoundationFloor(next.foundationModels, next.scene) }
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
    if (!project || busy || uploading || !dirty || !project.name.trim()) return
    if (project.foundations && !ProjectFoundationsSchema.safeParse(project.foundations).success) { setError(f.invalidFields); return }
    setBusy(true); setError(''); setNotice(''); const version = generation.current
    try { const data = await mutate<{ project: Project }>(`/api/projects/${id}`, { revision: project.revision, name: project.name.trim(), notes: project.notes, ...(project.scene ? { scene: project.scene } : {}), ...(project.foundations ? { foundations: project.foundations } : {}), ...(project.foundationModels?.levels.length ? { levels: project.foundationModels.levels, activeLevelId: project.foundationModels.activeLevelId } : {}) }, 'PUT'); if (generation.current === version) { setProject(data.project); setDirty(false); setConflict(false); setNotice(c.saved) } }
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
          <p>{c[project.role]} · {c.revision} {project.revision}{dirty && <strong> · {c.unsaved}</strong>}</p>
        </div>
        <div className="tw:flex tw:items-center tw:gap-2">
          <button className={`${button} project-duplicate`} disabled={busy || uploading || dirty}
            aria-label={c.duplicate} title={dirty ? c.unsaved : c.duplicate} onClick={() => { void duplicate() }}>
            <WorkspaceIcon name="copy" /><span>{c.duplicate}</span>
          </button>
          {editable && <button className={primary} disabled={busy || uploading || !dirty || conflict || !project.name.trim()} onClick={() => { void save() }}>
            <WorkspaceIcon name="save" />{busy ? c.pending : c.save}
          </button>}
        </div>
      </div>
      <Feedback message={error} error />
      <Feedback message={notice} />
      {conflict && <button className={`${button} tw:mb-3`} onClick={() => { void load() }}>{c.reload}</button>}
    </div>
    {!editable && <Feedback message={c.readonly} />}
    <div className="tw:flex tw:flex-col tw:gap-5">
      {staleRegistration && <Feedback message={f.staleRegistration} />}
      {!ready && project.foundations && <ProjectFoundations projectId={project.id} value={project.foundations} language={locale} readOnly={!editable || busy || conflict} onChange={foundations => change({ ...project, foundations })} onBusyChange={setUploading} />}
      {ready && project.foundations && <details className={`${panel} tw:p-5`}><summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{f.reviewTitle}</summary><div className="tw:mt-5"><ProjectFoundations projectId={project.id} value={project.foundations} language={locale} readOnly showProgress={false} onChange={() => undefined} onBusyChange={() => undefined} /></div></details>}
      {project.foundations && (ready ? <details id="foundation-agents" open={!!new URLSearchParams(window.location.search).get('runId')} className={`${panel} tw:p-5`}><summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{agentTitle}</summary><div className="tw:mt-5">{agents}</div></details> : agents)}
      {ready && project.foundationModels && <Suspense fallback={null}><ProjectCheckpoints projectId={project.id} revision={project.revision} language={locale} readOnly={!editable || busy || conflict} dirty={dirty || uploading} onProjectUpdated={applied} onBusyChange={setBusy} /></Suspense>}
      {ready && (project.foundationModels?.levels.length ?? 0) > 1 && <Field label={f.level}><select className={input} value={project.foundationModels!.activeLevelId ?? ''} disabled={busy || conflict || walking} onChange={event => selectFloor(event.target.value)}>{project.foundationModels!.levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}</select></Field>}
      {ready && scene && <><section className="tw:min-w-0" aria-label={c.scene}><Suspense fallback={<p className={muted} role="status">{c.loading}</p>}><ApartmentEditor key={project.foundationModels?.activeLevelId ?? project.id} snapshot={scene} foundationModels={project.foundationModels} onWalkingChange={setWalking} readOnly={!editable || busy || conflict} onChange={scene => change({ ...project, scene })} /></Suspense></section><details className={`${panel} tw:p-5`} onToggle={event => setShowContext(event.currentTarget.open)}><summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{c.buildingContext}</summary>{showContext && <div className="tw:mt-5"><Suspense fallback={<p className={muted} role="status">{c.loading}</p>}><ProjectScene snapshot={scene} foundationModels={project.foundationModels} readOnly onChange={() => undefined} /></Suspense></div>}</details><details className={`${panel} tw:p-5`} onToggle={event => setShowEnergy(event.currentTarget.open)}><summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{energyCopy.privateTitle}</summary>{showEnergy && <div className="tw:mt-5"><Suspense fallback={<p className={muted} role="status">{c.loading}</p>}><ProjectEnergy snapshot={scene} readOnly={!editable || busy || conflict} onChange={scene => change({ ...project, scene })} /></Suspense></div>}</details></>}
      <aside className="tw:grid tw:min-w-0 tw:items-start tw:gap-5 tw:md:grid-cols-2 tw:xl:grid-cols-3"><section className={`${panel} tw:p-5`}><h2 className="tw:mt-0 tw:text-lg tw:font-medium">{c.details}</h2><div className="tw:flex tw:flex-col tw:gap-5"><Field label={c.projectName}><input className={input} value={project.name} maxLength={120} required readOnly={!editable} disabled={busy || uploading || conflict} onChange={event => change({ ...project, name: event.target.value })} /></Field><Field label={c.notes} help={c.notesHelp}><textarea className={`${input} tw:min-h-36 tw:resize-y tw:font-[inherit]`} value={project.notes} maxLength={12000} placeholder={c.notesPlaceholder} readOnly={!editable} disabled={busy || uploading || conflict} onChange={event => change({ ...project, notes: event.target.value })} /></Field></div></section>{ready && scene && editable && <AssetPicker project={{ ...project, scene }} c={c} onChange={change} disabled={busy || conflict} onBusyChange={setBusy} />}{project.role === 'owner' && <Sharing project={project} c={c} />}</aside>
    </div>
  </>
}

export default function PrivateApp() {
  const { i18n } = useTranslation('common')
  const language = i18n.resolvedLanguage || 'en'
  const c = getPrivateCopy(language)
  const [path, setPath] = useState(window.location.pathname.replace(/\/$/, ''))
  const [user, setUser] = useState<AccountUser | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '')
  const invitation = path === '/invite'
  const recovery = path === '/recover'
  const accountPage = path === '/login' || invitation || recovery
  const projectId = /^\/app\/projects\/([a-zA-Z0-9-]+)\/?$/.exec(path)?.[1]
  const mounted = useRef(true)
  const sessionEpoch = useRef(0)
  const sessionCheckSequence = useRef(0)
  const authenticated = useRef(false)
  const currentCopy = useRef(c)
  useEffect(() => { currentCopy.current = c }, [c])
  useEffect(listenForThemeChanges, [])
  useEffect(() => { analytics.view(null, false); if (/^\/(invite|recover)\/?$/.test(window.location.pathname) && window.location.hash) window.history.replaceState(null, '', window.location.pathname) }, [])
  useEffect(() => { const listener = () => setPath(window.location.pathname.replace(/\/$/, '')); window.addEventListener('popstate', listener); return () => window.removeEventListener('popstate', listener) }, [])
  useEffect(() => { document.title = `${accountPage ? recovery ? c.resetPassword : invitation ? c.acceptInvite : c.signIn : c.workspace} · T3 Designer` }, [accountPage, invitation, recovery, c])
  const checkSession = useCallback(async (signal?: AbortSignal) => {
    const epoch = sessionEpoch.current
    const sequence = ++sessionCheckSequence.current
    try { const data = await request<{ user: AccountUser }>('/api/me', { signal }, false); if (!signal?.aborted && mounted.current && epoch === sessionEpoch.current && sequence === sessionCheckSequence.current) { authenticated.current = true; setUser(data.user); setStatus('ready'); setError('') } }
    catch (reason) { if (signal?.aborted || !mounted.current || epoch !== sessionEpoch.current || sequence !== sessionCheckSequence.current) return; if (reason instanceof PrivateApiError && reason.status === 401) { authenticated.current = false; setUser(null); setStatus('ready') } else if (authenticated.current) setError(currentCopy.current.unavailable); else setStatus('unavailable') }
  }, [])
  useEffect(() => { mounted.current = true; const abort = new AbortController(); void checkSession(abort.signal); return () => { mounted.current = false; abort.abort() } }, [checkSession])
  useEffect(() => {
    function expired() {
      // Clear mounted private data immediately, then check the current cookie.
      // A late 401 from another tab's previous account is not proof that the
      // account now signed in has expired as well.
      sessionEpoch.current++; authenticated.current = false; setUser(null); setStatus('loading'); setError(c.expired)
      void checkSession()
    }
    window.addEventListener('t3:session-expired', expired)
    return () => window.removeEventListener('t3:session-expired', expired)
  }, [c.expired, checkSession])
  useEffect(() => { if (status === 'ready' && !user && !accountPage) goTo('/login', true, true) }, [status, user, accountPage])
  useEffect(() => { if (!user) return; const onFocus = () => { if (!document.hidden) void checkSession() }; window.addEventListener('focus', onFocus); const interval = setInterval(onFocus, 60_000); return () => { window.removeEventListener('focus', onFocus); clearInterval(interval) } }, [user, checkSession])
  async function signOut() { if (busy || !window.dispatchEvent(new CustomEvent('t3:before-navigate', { cancelable: true }))) return; setBusy(true); setError(''); try { await mutate('/api/account/sign-out', {}); sessionEpoch.current++; authenticated.current = false; setUser(null); setStatus('ready'); goTo('/login', true, true) } catch { setError(c.genericError) } finally { setBusy(false) } }
  return <main className="account-workspace">
    <header className="account-header">
      <a className="account-brand" href="/"><StudioMark />T3 Designer</a>
      <div className="account-actions">
        <a href="/#apartment" aria-label={c.demo} title={c.demo}><WorkspaceIcon name="demo" /><span>{c.demo}</span></a>
        <ApplicationSettings key={user?.id ?? 'guest'} sections={user ? [{
          id: 'usage', label: getUsageCopy(language).title, description: getUsageCopy(language).intro,
          icon: <WorkspaceIcon name="usage" />,
          content: <Suspense fallback={<p role="status">{c.loading}</p>}><UsagePage key={user.id} language={language} embedded /></Suspense>,
        }] : []} />
        {user && <button className={button} aria-label={busy ? c.pending : c.signOut} title={c.signOut} disabled={busy} onClick={() => { void signOut() }}>
          <WorkspaceIcon name="signOut" /><span>{busy ? c.pending : c.signOut}</span>
        </button>}
      </div>
    </header>
    {status === 'loading' ? <p className={`${muted} tw:p-10 tw:text-center`} role="status">{c.loading}</p> : status === 'unavailable' ? <div className="tw:mx-auto tw:max-w-lg tw:p-8"><Feedback message={c.unavailable} error /><button className={button} onClick={() => { setStatus('loading'); void checkSession() }}>{c.retry}</button></div> : accountPage ? <><div className="tw:mx-auto tw:max-w-5xl tw:px-5"><Feedback message={error} /></div><AccountForm key={path} invitation={invitation} recovery={recovery} token={token} c={c} language={language} onSignedIn={account => { sessionEpoch.current++; authenticated.current = true; setUser(account); setStatus('ready'); setError('') }} onRecovered={() => { sessionEpoch.current++; authenticated.current = false; setUser(null); setStatus('ready'); setError(c.recoveryDone) }} /></> : user ? <div className="account-shell">
      <WorkspaceNavigation user={user} path={path} language={language} />
      <div className="account-content">
        <Feedback message={error} error />
        {projectId ? <ProjectEditor key={`${user.id}:${projectId}`} id={projectId} c={c} />
        : path === '/app/assets' ? <Suspense fallback={<p role="status">{c.loading}</p>}><AssetsExplorer key={user.id} /></Suspense>
        : path === '/app/generate' ? <Suspense fallback={<p role="status">{c.loading}</p>}><ProjectGenerator key={user.id} c={c} language={language} /></Suspense>
        : path === '/app/usage' ? <Suspense fallback={<p role="status">{c.loading}</p>}><UsagePage key={user.id} language={language} /></Suspense>
        : path === '/app/credits' ? <CreditWallet key={user.id} c={c} language={language} />
        : path === '/app/users' && (user.role === 'admin' || user.canInvite) ? <People key={user.id} c={c} user={user} language={language} />
        : <Projects key={user.id} c={c} language={language} />}
      </div>
    </div> : null}
  </main>
}
