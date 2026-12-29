import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { libraryKey, type CreateJobInput, type AnswersInput, type Asset, type Health, type Job, type LibraryEdit, type LibraryMetadata, type ReferenceImage, type RevisionInput } from '@t3-designer/asset-schema'
import { assetApi, AssetApiError, dimensionsFromCentimetres } from '../lib/asset-api'
import { useWorkshopSelection } from '../lib/use-workshop-selection'
import { generationAvailable } from '../lib/workshop-health'
import { WorkshopActivity } from './WorkshopActivity'
import { WorkshopDetails } from './WorkshopDetails'
import type { RevisionDraft } from './AssetRevision'
import { ReferenceImagePicker } from './ReferenceImages'
import { libraryEntries } from '../lib/asset-versions'
import { DimensionInputs, WorkshopCreator, type DimensionFields } from './WorkshopCreator'
import { WorkshopBrowser, type WorkshopTab } from './WorkshopBrowser'
import './assets.css'
import './workshop.css'
import './workshop-detail.css'
import { getAccountCopy } from '../private/account-copy'
import { PrivateApiError, request } from '../private/api'
import type { CreditSummary } from '../private/account-api'

type WorkshopSnapshot = { connection: 'checking' | 'online' | 'offline'; health: Health | null; jobs: Job[]; assets: Asset[] }
const activeStatuses = new Set<Job['status']>(['queued', 'analyzing', 'needs_input', 'generating'])

function AnswerForm({ job, disabled, onAnswer }: { job: Job; disabled: boolean; onAnswer: (input: AnswersInput) => Promise<void> }) {
  const { t } = useTranslation('assets')
  const [notes, setNotes] = useState('')
  const [dimensions, setDimensions] = useState<DimensionFields>(['', '', ''])
  const [invalid, setInvalid] = useState(false)
  const [references, setReferences] = useState<ReferenceImage[]>([])
  const [uploading, setUploading] = useState(false)
  const hasAnswer = Boolean(notes.trim() || references.length || dimensions.every(Boolean))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || uploading || !hasAnswer) return
    let result: AnswersInput['dimensions']
    try { result = dimensionsFromCentimetres(dimensions, job.input.url) } catch { setInvalid(true); return }
    setInvalid(false)
    await onAnswer({ notes: notes.trim() || t(references.length ? 'references.attached' : 'form.measured'), ...(result ? { dimensions: result } : {}), ...(references.length ? { referenceImageIds: references.map(image => image.id) } : {}) })
  }
  return <form className="workshop-answer" onSubmit={event => { void submit(event) }}>
    <h4>{t('jobs.questions')}</h4>
    <ul>{job.questions.map((question, index) => <li key={index}>{question}</li>)}</ul>
    <label htmlFor={`answer-${job.id}`}>{t('jobs.answerLabel')}</label>
    <textarea id={`answer-${job.id}`} value={notes} onChange={event => setNotes(event.target.value)} placeholder={t('jobs.answerPlaceholder')} maxLength={12000} rows={3} />
    <DimensionInputs prefix={`answer-${job.id}`} url={job.input.url} values={dimensions} invalid={invalid}
      onChange={value => { setDimensions(value); setInvalid(false) }} />
    <ReferenceImagePicker id={`answer-photos-${job.id}`} values={references} onChange={setReferences} onUploading={setUploading} disabled={disabled} />
    <button className="workshop-primary" type="submit" disabled={disabled || uploading || !hasAnswer}>{t('jobs.continue')}</button>
  </form>
}

export function AssetsExplorer() {
  const { t, i18n } = useTranslation('assets')
  const a = getAccountCopy(i18n.resolvedLanguage)
  const [credits, setCredits] = useState<CreditSummary | null>(null)
  const [creditsFailed, setCreditsFailed] = useState(false)
  const [snapshot, setSnapshot] = useState<WorkshopSnapshot>({ connection: 'checking', health: null, jobs: [], assets: [] })
  const [edits, setEdits] = useState(new Map<string, LibraryMetadata>())
  const [revisionDrafts, setRevisionDrafts] = useState<Record<string, RevisionDraft>>({})
  const [selectedId, setSelectedId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('assetId'))
  const [selectedJobId, setSelectedJobId] = useState<string | null>(() => new URLSearchParams(window.location.search).get('jobId'))
  const [tab, setTab] = useState<WorkshopTab | undefined>(selectedId ? 'library' : selectedJobId ? 'activity' : undefined)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ id: string; message: string }>()
  const [notice, setNotice] = useState('')
  const poll = useRef<AbortController | null>(null)
  const mutation = useRef(0)
  const busyRef = useRef(false)
  const pendingGenerations = useRef(new Map<string, string>())
  const mounted = useRef(true)
  const urlInput = useRef<HTMLInputElement>(null)
  const activityPanel = useRef<HTMLDivElement>(null)
  const resultPanel = useRef<HTMLDivElement>(null)
  const refresh = useCallback(async () => {
    if (poll.current) return
    const controller = new AbortController()
    poll.current = controller
    const version = mutation.current
    try {
      const [health, { jobs }, { assets }] = await Promise.all([assetApi.health(controller.signal), assetApi.jobs(controller.signal), assetApi.assets(controller.signal)])
      if (!controller.signal.aborted && version === mutation.current) {
        jobs.sort((a, b) => Number(activeStatuses.has(b.status)) - Number(activeStatuses.has(a.status)) || b.createdAt.localeCompare(a.createdAt))
        setSnapshot({ connection: 'online', health, jobs, assets })
        // Pick the initial view once. A polling response must never move the user between tabs.
        setTab(current => current ?? (jobs.length && jobs[0].status !== 'completed' ? 'activity' : 'library'))
        if (jobs[0] && activeStatuses.has(jobs[0].status)) setSelectedJobId(current => current ?? jobs[0].id)
      }
    } catch {
      if (!controller.signal.aborted && version === mutation.current) setSnapshot(previous => ({ ...previous, connection: 'offline' }))
    } finally {
      if (poll.current === controller) poll.current = null
    }
  }, [])
  useEffect(() => {
    const abort = new AbortController()
    const load = () => { if (!document.hidden) void request<CreditSummary>('/api/credits', { signal: abort.signal }).then(data => { setCredits(data); setCreditsFailed(false) }).catch(() => { if (!abort.signal.aborted) setCreditsFailed(true) }) }
    load(); const interval = setInterval(load, 15_000); window.addEventListener('t3:credits-changed', load)
    return () => { abort.abort(); clearInterval(interval); window.removeEventListener('t3:credits-changed', load) }
  }, [])
  useEffect(() => {
    mounted.current = true
    void refresh()
    const interval = setInterval(() => { if (!document.hidden) void refresh() }, 3000)
    const onVisibility = () => { if (!document.hidden) void refresh() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => { mounted.current = false; clearInterval(interval); poll.current?.abort(); poll.current = null; document.removeEventListener('visibilitychange', onVisibility) }
  }, [refresh])

  const connected = snapshot.connection === 'online'
  const ready = connected && generationAvailable(snapshot.health)
  const canGenerate = ready && !!credits && !creditsFailed && busy === null
  const assetSelection = useWorkshopSelection(selectedId, snapshot.assets, assetApi.asset, connected)
  const historical = selectedId ? assetSelection.value : undefined
  const available = historical && !snapshot.assets.some(asset => asset.id === historical.id) ? [...snapshot.assets, historical] : snapshot.assets
  // A list poll may have started before an edit. Keep the newer metadata, including for a pinned historical asset.
  const assets = available.map(asset => {
    if (!edits.size) return asset
    const saved = edits.get(libraryKey(asset))
    return saved && saved.version > (asset.library?.version ?? 0) ? { ...asset, library: saved } : asset
  })
  const families = libraryEntries(assets)
  const selected = assets.find(item => item.id === selectedId)
  const entry = families.find(group => group.versions.some(item => item.id === selectedId))
  const jobSelection = useWorkshopSelection(selectedJobId, snapshot.jobs, assetApi.job, connected, 3000)
  const selectedJob = jobSelection.value
  const jobs = selectedJob && !snapshot.jobs.includes(selectedJob) ? [...snapshot.jobs, selectedJob] : snapshot.jobs

  const activeCount = jobs.filter(job => activeStatuses.has(job.status)).length
  const currentTab = tab ?? 'library'

  function focusActivity() {
    setTab('activity')
    requestAnimationFrame(() => {
      activityPanel.current?.focus({ preventScroll: true })
      activityPanel.current?.scrollIntoView({ block: 'start' })
    })
  }

  function viewResult(id: string | null) {
    setNotice('')
    setError(undefined)
    setTab('library')
    setSelectedId(id)
    if (!id) return
    requestAnimationFrame(() => {
      resultPanel.current?.focus({ preventScroll: true })
      resultPanel.current?.scrollIntoView({ block: 'start' })
    })
  }

  async function editAsset(asset: Asset, input: LibraryEdit) {
    function remember({ library }: Asset) {
      if (mounted.current && library) setEdits(previous => new Map(previous).set(libraryKey(asset), library))
    }
    try {
      // Finish small edits even if the user reloads immediately after Save.
      const body = JSON.stringify(input)
      const updated = await request<{ asset: Asset }>(`/api/assets/${encodeURIComponent(asset.id)}`, {
        method: 'PATCH', body, keepalive: new TextEncoder().encode(body).length <= 64 * 1024,
      })
      remember(updated.asset)
      if (input.prefer && mounted.current) setSelectedId(current => current === selectedId ? asset.id : current)
    } catch (reason) {
      if (reason instanceof PrivateApiError && reason.status === 409) {
        await assetApi.asset(asset.id).then(remember).catch(() => undefined)
      }
      throw reason
    }
  }

  async function action(id: string, operation: () => Promise<{ job: Job }>, afterSuccess?: () => void) {
    if (busyRef.current) return
    busyRef.current = true
    mutation.current += 1
    setBusy(id)
    setError(undefined)
    setNotice('')
    try {
      const { job } = await operation()
      if (!mounted.current) return
      mutation.current += 1
      poll.current?.abort()
      poll.current = null
      setSnapshot(previous => ({ ...previous, jobs: [job, ...previous.jobs.filter(item => item.id !== job.id)] }))
      setSelectedJobId(job.id)
      afterSuccess?.()
      await refresh()
    }
    catch (failure) { if (mounted.current) setError({ id, message: failure instanceof AssetApiError ? failure.message : t('form.requestFailed') }) }
    finally { busyRef.current = false; if (mounted.current) { setBusy(null); window.dispatchEvent(new Event('t3:credits-changed')) } }
  }

  async function confirmCost(id: string, kind: 'asset' | 'revision') {
    if (busyRef.current) return false
    busyRef.current = true; setBusy('credit-check'); setError(undefined)
    try {
      const current = await request<CreditSummary>('/api/credits')
      if (!mounted.current) return false
      setCredits(current); setCreditsFailed(false)
      const cost = current.costs[kind]
      if (current.balance < cost) { setError({ id, message: a.insufficient }); return false }
      return window.confirm(a.confirmGeneration.replace('{cost}', String(cost)))
    } catch { if (mounted.current) { setCreditsFailed(true); setError({ id, message: a.creditUnavailable }) }; return false }
    finally { busyRef.current = false; if (mounted.current) setBusy(null) }
  }

  async function chargedAction(id: string, kind: 'asset' | 'revision', identity: string, operation: (key: string) => Promise<{ job: Job }>, afterSuccess?: () => void) {
    if (busyRef.current) return
    const pendingKey = pendingGenerations.current.get(identity)
    if (!pendingKey && !await confirmCost(id, kind)) return
    const key = pendingKey ?? crypto.randomUUID()
    pendingGenerations.current.set(identity, key)
    await action(id, async () => {
      try { const result = await operation(key); pendingGenerations.current.delete(identity); return result }
      catch (failure) { if (failure instanceof AssetApiError && [400, 401, 402, 403, 404, 409, 413, 422, 429].includes(failure.status)) pendingGenerations.current.delete(identity); throw failure }
    }, afterSuccess)
  }

  async function retry(job: Job) {
    await chargedAction(job.id, job.parentAssetId ? 'revision' : 'asset', `retry:${job.id}`, key => assetApi.retry(job.id, key))
  }

  async function create(input: CreateJobInput, accepted: () => void) {
    if (!canGenerate || busyRef.current) return
    setNotice('')
    await chargedAction('create', 'asset', `create:${JSON.stringify(input)}`, key => assetApi.create(input, key), () => {
      accepted()
      setNotice(t('form.created'))
      focusActivity()
    })
  }

  async function revise(asset: Asset, input: RevisionInput) {
    const submittedDraft = revisionDrafts[asset.id]
    await chargedAction(`revision-${asset.id}`, 'revision', `revision:${asset.id}:${JSON.stringify(input)}`, key => assetApi.revise(asset.id, input, key), () => {
      setRevisionDrafts(previous => previous[asset.id] === submittedDraft ? { ...previous, [asset.id]: { feedback: '', references: [] } } : previous)
      setNotice(t('revision.created'))
      focusActivity()
    })
  }

  // Keep the answer form mounted across tabs, but don't load historical event streams just to browse.
  const activity = (currentTab === 'activity' || selectedJob?.status === 'needs_input') && (
    <div ref={activityPanel} tabIndex={-1} className="workshop-focus-target">
      {notice && <p className="workshop-notice" role="status">{notice}</p>}
      {selectedJobId && !selectedJob ? <section className="workshop-activity workshop-panel" aria-label={t('jobs.title')}>
        <p role={jobSelection.error ? 'alert' : 'status'}>{t(jobSelection.error === 'missing' ? 'selection.jobMissing' : jobSelection.error ? 'selection.unavailable' : 'selection.jobLoading')}</p>
        <button type="button" className="workshop-text-button" onClick={() => { setTab('activity'); setSelectedJobId(null) }}>{t('selection.recent')}</button>
      </section> : <WorkshopActivity job={selectedJob} jobs={jobs} assets={assets}
        disabled={!connected || busy !== null} retryDisabled={!canGenerate} busy={busy === selectedJob?.id}
        onSelect={id => { setSelectedJobId(id); setNotice(''); setError(undefined) }}
        onCancel={() => { if (selectedJob) void action(selectedJob.id, () => assetApi.cancel(selectedJob.id)) }}
        onRetry={() => { if (selectedJob) void retry(selectedJob) }}
        onView={() => { if (selectedJob?.assetId) viewResult(selectedJob.assetId) }}
        onNew={() => { setNotice(''); urlInput.current?.focus(); urlInput.current?.scrollIntoView({ block: 'center' }) }}>
        {selectedJob?.status === 'needs_input' && <AnswerForm key={selectedJob.id} job={selectedJob} disabled={!canGenerate}
          onAnswer={input => chargedAction(selectedJob.id, selectedJob.parentAssetId ? 'revision' : 'asset', `answer:${selectedJob.id}:${JSON.stringify(input)}`, key => assetApi.answer(selectedJob.id, input, key))} />}
        {error && error.id === selectedJob?.id && <p className="workshop-error" role="alert">{error.message}</p>}
      </WorkshopActivity>}
    </div>
  )
  const detail = selectedId && <div ref={resultPanel} tabIndex={-1} className="workshop-focus-target">
    {!selected || !entry ? <div className="workshop-panel">
      <p role={assetSelection.error ? 'alert' : 'status'}>{t(assetSelection.error === 'missing' ? 'selection.assetMissing' : assetSelection.error ? 'selection.unavailable' : 'selection.assetLoading')}</p>
      <button type="button" className="workshop-text-button" onClick={() => setSelectedId(null)}>{t('selection.recent')}</button>
    </div> : <WorkshopDetails key={libraryKey(selected)} asset={selected} entry={entry} onEdit={editAsset}
      job={jobs.find(job => job.id === selected.jobId)} draft={revisionDrafts[selected.id] ?? { feedback: '', references: [] }}
      disabled={!canGenerate} creditsUnavailable={creditsFailed || !credits}
      error={error?.id === `revision-${selected.id}` ? error.message : undefined}
      onSelect={setSelectedId} onDraft={draft => setRevisionDrafts(previous => ({ ...previous, [selected.id]: draft }))}
      onRevise={input => revise(selected, input)} />}
  </div>

  return <div className="asset-workshop private-workshop">
    <WorkshopCreator urlInput={urlInput} connected={connected} busy={busy} canGenerate={canGenerate}
      issue={connected && snapshot.health?.generationEnabled !== false ? snapshot.health?.codex?.issue : undefined}
      blocked={creditsFailed || (snapshot.connection !== 'checking' && !ready)}
      onCreate={create} />
    {snapshot.connection === 'offline' && <div className="workshop-offline" role="status">
      <span>{t('connection.offline')}</span>
      <button type="button" className="workshop-text-button" onClick={() => { void refresh() }}>{t('connection.reconnect')}</button>
    </div>}
    {error?.id === 'create' && <p className="workshop-error" role="alert">{error.message}</p>}
    <WorkshopBrowser tab={currentTab} onTab={setTab} families={families} activeCount={activeCount}
      loading={snapshot.connection === 'checking'} onSelect={viewResult} activity={activity} detail={detail} />
  </div>
}
