import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { libraryName, type Asset } from '@t3-designer/asset-schema'
import { assetRevisions, libraryEntries } from '../lib/asset-versions'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../i18n/useLocale'
import { attachLibraryModel } from './attach-library-model'
import { request } from './api'
import { getPrivateCopy } from './copy'
import { button, Feedback, input, muted, panel } from './ui'

type Props = {
  projectId: string; scene: ProjectSnapshot; disabled: boolean; inline?: boolean
  onChange: (scene: ProjectSnapshot, assetId: string) => void; onBusyChange: (busy: boolean) => void
}

const copy = {
  es: { title: 'Agregar desde mis assets', add: 'Agregar al proyecto', empty: 'Tu biblioteca está vacía. Creá un asset en el taller para usarlo acá.', note: 'Al agregarlo, compartís el modelo con los miembros del proyecto.' },
  fr: { title: 'Ajouter depuis mes assets', add: 'Ajouter au projet', empty: 'Votre bibliothèque est vide. Créez un asset dans l’atelier.', note: 'En ajoutant ce modèle, vous le partagez avec les membres du projet.' },
  en: { title: 'Add from my assets', add: 'Add to project', empty: 'Your library is empty. Create an asset in the workshop to use it here.', note: 'Adding this model shares it with the members of the project.' },
}

/** Every entry point uses the same explicit project attachment. The personal
 * library ID never becomes a placement or a planning reference. */
export function ProjectAssetPicker({ projectId, scene, disabled, inline, onChange, onBusyChange }: Props) {
  const { locale } = useLocale()
  const { t } = useTranslation('assets')
  const c = getPrivateCopy(locale), words = copy[locale]
  const [assets, setAssets] = useState<Asset[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
  const groups = libraryEntries(assets ?? [], true)
  const current = groups.find(group => group.versions.some(item => item.id === selected))
  const revisions = current ? assetRevisions(current) : []
  const selectId = useId()
  const section = useRef<HTMLElement>(null)
  // Reveal the expanded controls after the library resolves. Scrolling the
  // trigger before insertion can leave the buttons behind the sticky footer.
  useLayoutEffect(() => {
    if (inline) section.current?.scrollIntoView({ block: 'center' })
  }, [inline, assets, error])
  useEffect(() => {
    const abort = new AbortController()
    void request<{ assets: Asset[] }>('/api/assets', { signal: abort.signal }).then(data => {
      if (abort.signal.aborted) return
      setAssets(data.assets)
      setSelected(libraryEntries(data.assets, true)[0]?.primary.id ?? '')
    }).catch(() => { if (!abort.signal.aborted) setError(c.unavailable) })
    return () => abort.abort()
  }, [c.unavailable])

  async function attach() {
    if (busy || disabled || !selected) return
    setBusy(true); onBusyChange(true); setError('')
    try {
      const source = assets?.find(item => item.id === selected)
      if (!source) return
      const result = await attachLibraryModel(projectId, scene, source)
      if (section.current && (result.scene !== scene || inline)) onChange(result.scene, result.assetId)
    } catch { setError(c.genericError) } finally { setBusy(false); onBusyChange(false) }
  }

  return <section ref={section} className={inline ? 'planning-library' : `${panel} tw:p-5`}>
    {!inline && <h2 className="tw:mt-0 tw:text-lg tw:font-medium">{words.title}</h2>}
    {assets?.length ? <div className="tw:flex tw:flex-col tw:gap-3">
      <label className="tw:sr-only" htmlFor={selectId}>{c.assets}</label>
      <select id={selectId} className={input} value={current?.primary.id ?? ''} onChange={event => setSelected(event.target.value)} disabled={busy || disabled}>
        {groups.map(({ primary }) => <option key={primary.id} value={primary.id}>{libraryName(primary)}</option>)}
      </select>
      {current && (current.modes.length > 1 || revisions.length > 1) && <label className="tw:flex tw:flex-col tw:gap-2">
        {t(current.modes.length > 1 ? 'edit.mode' : 'revision.history')}
        <select className={input} value={selected} onChange={event => setSelected(event.target.value)} disabled={busy || disabled}>
          {current.modes.length > 1 ? current.modes.map(({ mode, asset }) => {
            const versions = assetRevisions(current, asset)
            return versions.map(item => <option key={item.id} value={item.id}>
              {t(`edit.modes.${mode}`)}{versions.length > 1 && ' · ' + t('revision.version', { count: item.revision ?? 1 })}
            </option>)
          }) : revisions.map(item => <option key={item.id} value={item.id}>{t('revision.version', { count: item.revision ?? 1 })}</option>)}
        </select>
      </label>}
      <p className={`${muted} tw:m-0 tw:text-xs tw:leading-6`}>{words.note}</p>
      <button type="button" className={button} onClick={() => { void attach() }} disabled={busy || disabled}>
        {busy ? c.pending : words.add}
      </button>
    </div> : assets ? <p className={`${muted} tw:text-xs tw:leading-6`}>{words.empty}</p>
      : !error && <p role="status" className={`${muted} tw:text-xs`}>{c.loading}</p>}
    <Feedback message={error} error />
  </section>
}
