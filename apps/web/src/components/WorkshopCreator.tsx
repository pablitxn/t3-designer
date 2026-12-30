import { transferCopy } from '../private/transfer-copy'
import { useRef, useState, type FormEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { CreateJobInputSchema, isMonsteraUrl, type CreateJobInput, type ReferenceImage, type WorkshopIssue } from '@t3-designer/asset-schema'
import { dimensionsFromCentimetres } from '../lib/asset-api'
import { useUnits } from '../lib/useUnits'
import { WorkspaceIcon } from '../private/WorkspaceIcon'
import { ReferenceImagePicker, type ReferencePickerHandle } from './ReferenceImages'
import { StudioIcon } from './StudioIcon'

export type DimensionFields = [string, string, string]

function DimensionInput({ value, onChange, id, minimumCm, errorId }: {
  value: string; onChange: (value: string) => void; id: string; minimumCm: number; errorId?: string
}) {
  const { system } = useUnits()
  const factor = system === 'imperial' ? 2.54 : 1
  const unit = system === 'imperial' ? 'in' : 'cm'
  const [draft, setDraft] = useState<{ source: string; system: string; text: string } | null>(null)
  const minimum = minimumCm / factor, maximum = 2000 / factor
  const rounded = Number((Number(value) / factor).toFixed(6))
  // Formatting a valid boundary value must not push it outside the native range.
  const displayed = Number(value) >= minimumCm && Number(value) <= 2000 ? Math.max(minimum, Math.min(maximum, rounded)) : rounded
  const text = draft?.source === value && draft.system === system ? draft.text : value === '' ? '' : String(displayed)
  return <div className="workshop-unit-input"><input id={id} type="number" min={minimum} max={maximum} step="any" inputMode="decimal"
    aria-describedby={errorId} aria-invalid={!!errorId && (!value || Number(value) < minimumCm || Number(value) > 2000)}
    value={text} onChange={event => {
      const text = event.target.value
      const canonical = text === '' ? '' : String(Number(text) * factor)
      setDraft({ source: canonical, system, text })
      onChange(canonical)
    }} /><span aria-hidden="true">{unit}</span></div>
}

export function DimensionInputs({ values, onChange, prefix, url, invalid }: {
  values: DimensionFields; onChange: (value: DimensionFields) => void; prefix: string; url?: string; invalid: boolean
}) {
  const { t } = useTranslation('assets')
  const { system, formatDimensions } = useUnits()
  const unit = system === 'imperial' ? 'in' : 'cm'
  const errorId = invalid ? `${prefix}-dimension-error` : undefined
  const minimumHeight = isMonsteraUrl(url) ? 1.5 : 5
  return <fieldset className="workshop-dimensions">
    <legend>{t('form.dimensions')}</legend>
    <div>{(['width', 'height', 'depth'] as const).map((axis, index) => <label key={axis} htmlFor={`${prefix}-${axis}`}>
      <span>{t(`form.${axis}`)} <span className="sr-only">({unit})</span></span>
      <DimensionInput id={`${prefix}-${axis}`} errorId={errorId} minimumCm={axis === 'height' ? minimumHeight : 5} value={values[index]} onChange={value => {
        const next: DimensionFields = [...values]
        next[index] = value
        onChange(next)
      }} />
    </label>)}</div>
    {invalid && <p className="workshop-error" id={errorId} role="alert">
      {values.every(Boolean) ? t('form.invalidDimensions', {
        min: formatDimensions([minimumHeight / 100], 'compact'), max: formatDimensions([20], 'compact'),
      }) : t('workshop.incomplete')}
    </p>}
  </fieldset>
}

const options = ['details', 'dimensions', 'photos'] as const
const collapsed = { details: false, dimensions: false, photos: false }
type Option = typeof options[number]

interface CreatorProps {
  urlInput: RefObject<HTMLInputElement | null>
  connected: boolean
  blocked: boolean
  issue?: WorkshopIssue
  busy: string | null
  canGenerate: boolean
  onCreate: (input: CreateJobInput, accepted: () => void) => Promise<void>
}

export function WorkshopCreator({ urlInput, connected, blocked, issue, busy, canGenerate, onCreate }: CreatorProps) {
  const { t, i18n } = useTranslation('assets')
  const [url, setUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [dimensions, setDimensions] = useState<DimensionFields>(['', '', ''])
  const [references, setReferences] = useState<ReferenceImage[]>([])
  const [uploading, setUploading] = useState(false)
  const [expanded, setExpanded] = useState(collapsed)
  const [invalid, setInvalid] = useState<'url' | 'source' | 'dimensions'>()
  const draftVersion = useRef(0)
  const photoPicker = useRef<ReferencePickerHandle>(null)
  const [dragging, setDragging] = useState(false)
  const photosDisabled = !connected || busy !== null
  const disabled = !canGenerate || uploading
  const submitLabel = t(busy === 'create' ? 'form.sending' : 'form.submit')
  const sourceError = invalid === 'url' || invalid === 'source'
  const filled = { details: !!notes.trim(), dimensions: dimensions.every(Boolean) && invalid !== 'dimensions', photos: references.length > 0 }
  const removeLink = t('form.clearLink')

  function attach(files: FileList) {
    if (photosDisabled || uploading || !files.length) return
    setExpanded(previous => ({ ...previous, photos: true }))
    void photoPicker.current?.upload(Array.from(files))
  }

  function changeUrl(value: string) {
    draftVersion.current += 1
    setUrl(value)
    setInvalid(undefined)
  }

  function toggle(option: Option) {
    setExpanded(previous => ({ ...previous, [option]: !previous[option] }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const form = event.currentTarget
    const product = url.trim()
    let measured: CreateJobInput['dimensions']
    // A native validation bubble cannot focus a field inside a collapsed panel.
    try {
      measured = dimensionsFromCentimetres(dimensions, product)
      if (form.querySelector('input[type=number]:invalid')) throw new Error('Invalid measurement')
    } catch {
      setExpanded(previous => ({ ...previous, dimensions: true }))
      setInvalid('dimensions')
      requestAnimationFrame(() => {
        const fields = Array.from(form.querySelectorAll<HTMLInputElement>('input[type=number]'))
        const field = fields.find(input => !input.validity.valid || !input.value) ?? fields[0]
        field?.focus()
      })
      return
    }
    const input = CreateJobInputSchema.safeParse({
      ...(product ? { url: product } : {}), notes: notes.trim(),
      ...(measured ? { dimensions: measured } : {}),
      ...(references.length ? { referenceImageIds: references.map(image => image.id) } : {}),
    })
    if (!input.success) {
      setInvalid(product ? 'url' : 'source')
      if (!product) setExpanded(previous => ({ ...previous, photos: true }))
      urlInput.current?.focus()
      return
    }
    setInvalid(undefined)
    const version = draftVersion.current
    await onCreate(input.data, () => {
      if (version !== draftVersion.current) return
      setUrl('')
      setNotes('')
      setDimensions(['', '', ''])
      setReferences([])
      photoPicker.current?.clearError()
      setExpanded(collapsed)
      draftVersion.current += 1
    })
  }

  return <form className="workshop-create" noValidate onSubmit={event => { void submit(event) }} aria-labelledby="create-heading">
    <div className="creator-heading">
      <h1 id="create-heading">{t('form.title')}</h1>
      {blocked && connected && <button type="button" className="creator-unavailable" aria-haspopup="dialog"
        title={t('workshop.blocked')} onClick={() => window.dispatchEvent(new Event('t3:open-generation-settings'))}>
        {t('connection.unavailable')}<WorkspaceIcon name="arrow" size={15} />
      </button>}
    </div>
    <div className="creator-link" data-dragging={dragging || undefined}
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        const allowed = !photosDisabled && !uploading && references.length < 4
        event.dataTransfer.dropEffect = allowed ? 'copy' : 'none'
        setDragging(allowed)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => {
        setDragging(false)
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        attach(event.dataTransfer.files)
      }}>
      <WorkspaceIcon name="link" size={20} />
      <input ref={urlInput} id="asset-product-url" type="url" maxLength={2048} autoComplete="url" inputMode="url"
        aria-label={t('form.url')} placeholder={t(filled.photos ? 'form.urlPlaceholder' : 'form.sourcePlaceholder')}
        value={url} title={t('form.missingSource')}
        aria-invalid={sourceError} aria-describedby={sourceError ? 'create-url-error' : undefined}
        onPaste={event => {
          if (!event.clipboardData.files.length) return
          event.preventDefault()
          attach(event.clipboardData.files)
        }}
        onChange={event => changeUrl(event.target.value)} />
      {url && <button type="button" className="creator-clear" title={removeLink} aria-label={removeLink}
        onClick={() => { changeUrl(''); urlInput.current?.focus() }}>
        {filled.photos && <span>{removeLink}</span>}<WorkspaceIcon name="close" size={17} />
      </button>}
    </div>
    <button type="submit" className="workshop-primary" disabled={disabled} aria-label={submitLabel} aria-busy={busy === 'create'}
      title={blocked ? t('workshop.blocked') : submitLabel} aria-describedby={blocked ? 'create-blocked create-disclosure' : 'create-disclosure'}>
      <StudioIcon name="assets" size={23} />
    </button>
    {blocked && (issue
      ? <p className="workshop-error" id="create-blocked" role="status">{t(`provider.${issue}`)}</p>
      : <span className="sr-only" id="create-blocked">{t('workshop.blocked')}</span>)}
    {sourceError && <p className="workshop-error" role="alert" id="create-url-error">
      {t(invalid === 'source' ? 'form.missingSource' : filled.photos ? 'form.invalidLinkWithPhotos' : 'form.invalidUrl')}
    </p>}
    <p className="workshop-disclosure" id="create-disclosure">{transferCopy(i18n.resolvedLanguage).asset}</p>
    <div className="creator-options">
      {options.map(option => <button key={option} type="button" aria-controls={`create-${option}-panel`}
        aria-expanded={expanded[option]} onClick={() => toggle(option)} data-filled={filled[option] || undefined}>
        {option === 'details' ? <StudioIcon name="documentation" size={20} /> : <WorkspaceIcon name={option === 'dimensions' ? 'ruler' : 'photo'} size={20} />}
        {t(`workshop.${option}`)}
        {filled[option] && !expanded[option] ? <WorkspaceIcon name="check" size={16} /> : <StudioIcon name="down" size={18} />}
      </button>)}
    </div>
    <div className="creator-fields" id="create-details-panel" hidden={!expanded.details}>
      <label htmlFor="asset-notes">{t('form.notes')}</label>
      <textarea id="asset-notes" value={notes} onChange={event => { draftVersion.current += 1; setNotes(event.target.value) }}
        placeholder={t('form.notesPlaceholder')} maxLength={12000} rows={3} />
    </div>
    <div className="creator-fields" id="create-dimensions-panel" hidden={!expanded.dimensions}>
      <DimensionInputs prefix="create" url={url.trim()} values={dimensions} invalid={invalid === 'dimensions'}
        onChange={value => { draftVersion.current += 1; setDimensions(value); setInvalid(undefined) }} />
    </div>
    <div className="creator-fields" id="create-photos-panel" hidden={!expanded.photos}>
      <ReferenceImagePicker id="create-photos" ref={photoPicker} values={references} onChange={value => {
        draftVersion.current += 1
        setReferences(value)
        if (value.length && invalid === 'source') setInvalid(undefined)
      }}
        onUploading={setUploading} disabled={photosDisabled} />
    </div>
  </form>
}
