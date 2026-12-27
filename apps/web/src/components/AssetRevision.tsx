import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Asset, ReferenceImage, RevisionInput } from '@t3-designer/asset-schema'
import { ReferenceImagePicker } from './ReferenceImages'
import { getAccountCopy } from '../private/account-copy'
import { WorkspaceIcon } from '../private/WorkspaceIcon'
import { StudioIcon } from './StudioIcon'

export interface RevisionDraft { feedback: string; references: ReferenceImage[] }

export function AssetRevision({ asset, draft, disabled, creditsUnavailable, error, onChange, onSubmit }: {
  asset: Asset; draft: RevisionDraft; disabled: boolean; creditsUnavailable: boolean; error?: string; onChange: (draft: RevisionDraft) => void; onSubmit: (input: RevisionInput) => Promise<void>;
}) {
  const { t, i18n } = useTranslation('assets')
  const copy = getAccountCopy(i18n.resolvedLanguage)
  const [expanded, setExpanded] = useState(Boolean(draft.feedback || draft.references.length || error))
  const [uploading, setUploading] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || uploading || !draft.feedback.trim()) return
    await onSubmit({ feedback: draft.feedback.trim(), ...(draft.references.length ? { referenceImageIds: draft.references.map(image => image.id) } : {}) })
  }
  return <div className="asset-improve">
    <button className="asset-improve-toggle" type="button" aria-expanded={expanded} aria-controls="asset-revision-form" onClick={() => setExpanded(!expanded)}>
      <WorkspaceIcon name="sparkle" size={22} />
      {t('revision.title')}
      <StudioIcon name="down" size={18} />
    </button>
    <form className="workshop-revision" id="asset-revision-form" hidden={!expanded} onSubmit={event => { void submit(event) }}>
      <p>{t('revision.help')}</p>
      <label htmlFor={`revision-feedback-${asset.id}`}>{t('revision.feedback')}</label>
      <textarea id={`revision-feedback-${asset.id}`} value={draft.feedback} maxLength={12000} rows={4} required placeholder={t('revision.placeholder')} onChange={event => onChange({ ...draft, feedback: event.target.value })} />
      <ReferenceImagePicker id={`revision-photos-${asset.id}`} values={draft.references} disabled={disabled} onUploading={setUploading} onChange={references => onChange({ ...draft, references })} />
      {creditsUnavailable && <p className="workshop-footnote">{copy.creditUnavailable}</p>}
      {error && <p className="workshop-error" role="alert">{error}</p>}
      <button className="workshop-primary" type="submit" disabled={disabled || uploading || !draft.feedback.trim()}>{t('revision.submit')} ↗</button>
    </form>
  </div>
}
