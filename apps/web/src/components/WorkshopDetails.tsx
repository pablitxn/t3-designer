import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { assetConfiguration, libraryName, type Asset, type Job, type LibraryEdit, type RevisionInput } from '@t3-designer/asset-schema'
import type { Orientation } from '@t3-designer/scene-schema'
import { assetRevisions, libraryDimensions, libraryOrientation, modelOrientation, type LibraryEntry } from '../lib/asset-versions'
import { useUnits } from '../lib/useUnits'
import { PrivateApiError } from '../private/api'
import { WorkspaceIcon } from '../private/WorkspaceIcon'
import { AssetModelPreview } from './DeferredAssetPreview'
import { AssetRevision, type RevisionDraft } from './AssetRevision'
import { ReferenceComparison } from './ReferenceImages'
import { StudioIcon } from './StudioIcon'
import { OrientationControls } from './OrientationControls'

const AssetVisit = lazy(() => import('./asset-visit/AssetVisit'))

function ExportOptions({ files }: { files: Asset['files'] }) {
  const { t } = useTranslation('assets')
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  function navigate(event: KeyboardEvent) {
    if (open && event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const forward = event.key === 'ArrowDown'
    setOpen(true)
    requestAnimationFrame(() => {
      const links = Array.from(root.current?.querySelectorAll('a') ?? [])
      const index = links.findIndex(link => link === document.activeElement)
      const next = index === -1 ? forward ? 0 : links.length - 1 : (index + (forward ? 1 : -1) + links.length) % links.length
      links[next]?.focus()
    })
  }
  return <div ref={root} className="asset-export" onKeyDown={navigate}>
    <button className="asset-button" type="button" ref={trigger} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      <WorkspaceIcon name="download" size={19} />{t('edit.export')}<StudioIcon name="down" />
    </button>
    <div id={id} hidden={!open} className="asset-export-options">
      {(['model', 'blend', 'manifest'] as const).map(file =>
        <a key={file} href={files[file]} download onClick={close}>
          {t(file === 'model' ? 'library.glb' : file === 'blend' ? 'library.blend' : 'library.manifest')}
          <WorkspaceIcon name="download" />
        </a>)}
    </div>
  </div>
}

type Preview = 'image' | 'model'
type Editor = { version: number } & ({ field: 'name'; name: string } | {
  field: 'details'; description: string; comments: string; orientation: Orientation; originalPreview: Preview
})
type DetailsProps = {
  asset: Asset
  entry: LibraryEntry
  job?: Job
  draft: RevisionDraft
  disabled: boolean
  creditsUnavailable: boolean
  error?: string
  onSelect: (id: string) => void
  onEdit: (asset: Asset, input: LibraryEdit) => Promise<void>
  onDraft: (draft: RevisionDraft) => void
  onRevise: (input: RevisionInput) => Promise<void>
}

export function WorkshopDetails({ asset, entry, job, draft, disabled, creditsUnavailable, error, onSelect, onEdit, onDraft, onRevise }: DetailsProps) {
  const { t } = useTranslation('assets')
  const { formatDimensions } = useUnits()
  const [preview, setPreview] = useState<Preview>(() => modelOrientation(asset).some(Boolean) ? 'model' : 'image')
  const [visit, setVisit] = useState<'model' | 'design' | undefined>(() => {
    const query = new URLSearchParams(window.location.search)
    return query.get('assetId') === asset.id && query.get('view') === 'ar' ? 'model' : undefined
  })
  const [view, setView] = useState('preview')
  const views = [
    { key: 'preview', label: t('views.overview'), url: asset.files.preview },
    { key: 'front', label: t(asset.kind === 'rug' ? 'views.top' : 'views.front'), url: asset.files.front },
    { key: 'side', label: t(asset.kind === 'rug' ? 'views.detail' : 'views.side'), url: asset.files.side },
  ].filter(item => item.url)
  const current = views.find(item => item.key === view) ?? views[0]
  const [editor, setEditor] = useState<Editor>()
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<'required' | 'saved' | 'failed' | 'conflict'>()
  const rename = useRef<HTMLButtonElement>(null)
  const pencil = useRef<HTMLButtonElement>(null)
  const comment = useRef<HTMLTextAreaElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const descriptionInput = useRef<HTMLTextAreaElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const name = libraryName(asset)
  const description = asset.library?.description ?? asset.source.description
  const comments = asset.library?.comments ?? ''
  const version = asset.library?.version ?? 0
  const generated = asset.kind === 'procedural' || asset.kind === 'table'
  const config = assetConfiguration(asset)
  const versions = assetRevisions(entry, asset)
  const orientation = editor?.field === 'details' ? editor.orientation : libraryOrientation(asset)
  const alternative = entry.modes.find(item => item.mode !== config?.mode)
  const references = job?.input.referenceImageIds ?? []
  const hasReferences = !!(references.length || asset.referenceImages?.length)
  const locked = !!editor || saving
  const message = feedback && <p className={feedback === 'saved' ? 'sr-only' : 'workshop-error'}
    role={feedback === 'saved' ? 'status' : 'alert'}>{t(`edit.${feedback}`)}</p>

  function start(field: 'name' | 'details' | 'description' | 'comments') {
    setFeedback(undefined)
    setEditor(field === 'name' ? { field, name, version } : { field: 'details', description, comments, version, orientation, originalPreview: preview })
    requestAnimationFrame(() => {
      // A quick tap or keystroke can already have focused a field in the new form.
      if (form.current?.contains(document.activeElement)) return
      if (field === 'name') nameInput.current?.select()
      else if (field === 'details') form.current?.querySelector<HTMLButtonElement>('.orientation-presets button')?.focus({ preventScroll: true })
      else (field === 'comments' ? comment : descriptionInput).current?.focus()
    })
  }

  function finish(saved = false) {
    if (!saved && editor?.field === 'details') setPreview(editor.originalPreview)
    setEditor(undefined)
    setFeedback(saved ? 'saved' : undefined)
    if (editor) requestAnimationFrame(() => (editor.field === 'name' ? rename : pencil).current?.focus({ preventScroll: true }))
  }

  function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && !saving) {
      event.preventDefault()
      finish()
    }
  }

  async function save(target: Asset, changes: LibraryEdit) {
    if (saving) return
    setSaving(true)
    setFeedback(undefined)
    try {
      await onEdit(target, changes)
      finish(true)
    } catch (reason) {
      setFeedback(reason instanceof PrivateApiError && reason.status === 409 ? 'conflict' : 'failed')
    } finally { setSaving(false) }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!editor || saving) return
    if (editor.field === 'name') {
      if (!editor.name.trim()) {
        setFeedback('required')
        nameInput.current?.focus()
      } else if (editor.name.trim() === name) finish()
      else void save(asset, { version: editor.version, name: editor.name.trim() })
    } else {
      const current = libraryOrientation(asset)
      const fields = {
        ...(editor.orientation.some((angle, i) => angle !== current[i]) ? { orientation: editor.orientation } : {}),
        ...(editor.description.trim() !== description ? { description: editor.description.trim() } : {}),
        ...(editor.comments.trim() !== comments ? { comments: editor.comments.trim() } : {}),
      }
      if (!Object.keys(fields).length) finish()
      else void save(asset, { version: editor.version, ...fields })
    }
  }

  return <section className="workshop-detail" aria-label={t('library.selected')}>
    <div className="workshop-detail-heading">
      <div className="asset-title">
        {editor?.field === 'name' ? <>
          <form aria-busy={saving} onSubmit={submit} onKeyDown={escape}>
            <input ref={nameInput} aria-label={t('edit.name')} maxLength={200} disabled={saving} value={editor.name}
              aria-invalid={feedback === 'required'} onChange={event => { setEditor({ ...editor, name: event.target.value }); setFeedback(undefined) }} />
            <button type="submit" className="asset-icon asset-save" aria-label={t('edit.saveName')} title={t('edit.saveName')} disabled={saving}><WorkspaceIcon name="check" size={19} /></button>
            <button type="button" className="asset-icon" aria-label={t('edit.cancel')} title={t('edit.cancel')} disabled={saving} onClick={() => finish()}><WorkspaceIcon name="close" size={18} /></button>
          </form>
          {message}
        </> : <div className="asset-name">
          <h3>{name}</h3>
          <button type="button" className="asset-icon" ref={rename} title={t('edit.rename')} aria-label={t('edit.rename')}
            disabled={locked} onClick={() => start('name')}><WorkspaceIcon name="pencil" size={18} /></button>
        </div>}
      </div>
      <div className="workshop-preview-tabs" aria-label={t('library.preview')}>
        <button type="button" aria-pressed={preview === 'image'} onClick={() => setPreview('image')}>{t('library.preview')}</button>
        <button type="button" aria-pressed={preview === 'model'} onPointerEnter={AssetModelPreview.preload} onFocus={AssetModelPreview.preload} onClick={() => setPreview('model')}>{t('library.model')}</button>
      </div>
    </div>
    {versions.length > 1 && <div className="workshop-version-navigation">
      <label htmlFor="asset-version">{t('revision.history')}</label>
      <select id="asset-version" value={asset.id} disabled={locked} onChange={event => onSelect(event.target.value)}>
        {versions.map(item => <option key={item.id} value={item.id}>{t('revision.version', { count: item.revision ?? 1 })} · {item.library?.name ?? item.label}</option>)}
      </select>
      {versions.some(item => item.id === asset.parentAssetId) && <button type="button" disabled={locked}
        onClick={() => { if (asset.parentAssetId) onSelect(asset.parentAssetId) }}>{t('revision.previous')} ↗</button>}
    </div>}
    <div className="workshop-detail-body">
      <div className="asset-visual">
        <div className="workshop-preview">
          {preview === 'image' ? <img src={current.url} alt={name} /> : <AssetModelPreview key={asset.id} url={asset.files.model}
            softLighting={generated}
            orientation={modelOrientation(asset, orientation)}
            storageKind={asset.kind === 'storage-bed' || asset.kind === 'nightstand' ? asset.kind : undefined}
            background={asset.kind === 'nightstand' ? '#c7c3ba' : generated ? '#f3efe7' : undefined}
            overhead={asset.kind === 'rug'} pendant={asset.kind === 'pendant-light'} />}
        </div>
        {preview === 'image' && views.length > 1 && <div className="asset-renders" role="group" aria-label={t('views.label')}>
          {views.map(item => <button key={item.key} type="button" aria-pressed={current.key === item.key}
            onClick={() => setView(item.key)}><img alt="" src={item.url} />{item.label}</button>)}
        </div>}
        <div className="asset-visit-actions">
          <button type="button" className="workshop-primary" disabled={locked} onClick={() => setVisit('model')}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M6.5 9 12 6l5.5 3v6L12 18l-5.5-3ZM7 9l5 3 5-3m-5 3v6" strokeLinejoin="round" />
            </svg>{t('visit.enter')}
          </button>
          <button type="button" className="asset-button" disabled={locked} onClick={() => setVisit('design')}>
            <StudioIcon name="apartment" />{t('visit.compare')}
          </button>
        </div>
        {visit && <Suspense fallback={<p role="status">{t('library.loading')}</p>}>
          <AssetVisit asset={asset} entry={entry} initialView={visit} onClose={id => {
            const url = new URL(window.location.href)
            if (url.searchParams.get('view') === 'ar') {
              url.searchParams.delete('view')
              url.searchParams.set('assetId', id)
              window.history.replaceState(window.history.state, '', url)
            }
            setVisit(undefined)
            onSelect(id)
          }} />
        </Suspense>}
        {config?.product === 'couchie-wine' && <div className="asset-modes">
          {alternative && <div role="group" aria-label={t('edit.mode')}>
            {entry.modes.map(item => <button key={item.mode} type="button" aria-pressed={item.mode === config.mode}
              disabled={locked} onClick={() => { if (item.mode !== config.mode) void save(item.asset, { version, prefer: true }) }}>
              <img alt="" src={item.asset.files.preview} /><span>{t(`edit.modes.${item.mode}`)}</span>
            </button>)}
          </div>}
          <p>{t('edit.cycle')}</p>
        </div>}
      </div>
      <div className="workshop-specs">
        <div className="asset-spec-heading">
          <h4>{t('workshop.details')}</h4>
          {editor?.field !== 'details' && <button type="button" ref={pencil} className="asset-icon" disabled={locked}
            aria-label={t('edit.editDetails')} title={t('edit.editDetails')} onClick={() => start('details')}><WorkspaceIcon name="pencil" size={18} /></button>}
        </div>
        {!editor && message}
        <dl>
          <div><dt>{t('library.dimensions')}</dt><dd aria-live="polite">{formatDimensions(libraryDimensions(asset, orientation), 'compact')}</dd></div>
          <div><dt>{t('library.measurements')}</dt><dd>{t(`library.${asset.source.dimensionalStatus}`)}</dd></div>
        </dl>
        {editor?.field === 'details' ? <form className="asset-notes" ref={form} aria-busy={saving} onSubmit={submit} onKeyDown={escape}>
          <OrientationControls value={editor.orientation} disabled={saving} onChange={next => {
            setEditor({ ...editor, orientation: next })
            setPreview('model')
          }} />
          <label>{t('edit.description')}<textarea ref={descriptionInput} value={editor.description} disabled={saving} rows={5} maxLength={12000}
            onChange={event => setEditor({ ...editor, description: event.target.value })} /></label>
          <label>{t('edit.comments')}<textarea ref={comment} value={editor.comments} disabled={saving} rows={3} maxLength={4000}
            aria-describedby="asset-private-note" onChange={event => setEditor({ ...editor, comments: event.target.value })} /></label>
          <p id="asset-private-note">{t('edit.private')}</p>
          {message}
          <div className="asset-note-actions">
            <button type="button" className="asset-button" disabled={saving} onClick={() => finish()}>{t('edit.cancel')}</button>
            <button type="submit" className="asset-button asset-save" disabled={saving}><WorkspaceIcon name="check" />{t('edit.save')}</button>
          </div>
        </form> : <div className="asset-notes">
          <h4>{t('edit.description')}</h4>
          {description ? <p className="workshop-source-description">{description}</p> :
            <button type="button" disabled={locked} onClick={() => start('description')}><WorkspaceIcon name="plus" />{t('edit.emptyDescription')}</button>}
          <h4>{t('edit.comments')}</h4>
          {comments ? <p className="asset-comments">{comments}</p> :
            <button type="button" disabled={locked} onClick={() => start('comments')}><WorkspaceIcon name="plus" />{t('edit.addComment')}</button>}
        </div>}
        {asset.source.url && <a className="workshop-source-link" href={asset.source.url} target="_blank" rel="noreferrer">{t('library.source')} ↗</a>}
        {(asset.warnings.length > 0 || (asset.source.notes?.length ?? 0) > 0) && <details className="workshop-review-notes">
          <summary>{t('library.warnings')}</summary>
          <ul>{[...asset.warnings, ...(asset.source.notes ?? [])].map((note, index) => <li key={index}>{note}</li>)}</ul>
        </details>}
        <ExportOptions key={asset.id} files={asset.files} />
      </div>
    </div>
    {(hasReferences || asset.visualReview) && <div className="workshop-detail-followup">
      {hasReferences && <ReferenceComparison key={asset.id} referenceIds={references} references={asset.referenceImages} preview={current.url ?? asset.files.preview} label={name}
        renderSelector={views.length > 1 && <select aria-label={t('views.compare')} value={current.key} onChange={event => setView(event.target.value)}>
          {views.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>} />}
      {asset.visualReview && <section className={`workshop-visual-review verdict-${asset.visualReview.verdict}`} aria-label={t('revision.review')}>
        <h4>{t('revision.review')}</h4><span className="workshop-draft">{t(`revision.verdict.${asset.visualReview.verdict}`)}</span><p>{asset.visualReview.summary}</p>
        {asset.visualReview.issues.length > 0 && <ul>{asset.visualReview.issues.map((issue, index) => <li key={index}>{issue}</li>)}</ul>}
        <p className="workshop-review-count">{t('revision.iterations', { count: asset.visualReview.iterations })}</p><p className="workshop-footnote">{t('revision.reviewLimit')}</p>
      </section>}
    </div>}
    <AssetRevision key={asset.id} asset={asset} draft={draft} disabled={disabled} creditsUnavailable={creditsUnavailable} error={error} onChange={onDraft} onSubmit={onRevise} />
  </section>
}
