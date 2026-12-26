import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Asset } from '@t3-designer/asset-schema'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../i18n/useLocale'
import { mutate, request } from './api'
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

/** Both entry points use the same explicit project attachment. The personal
 * library ID never becomes a placement or a planning reference. */
export function ProjectAssetPicker({ projectId, scene, disabled, inline, onChange, onBusyChange }: Props) {
  const { locale } = useLocale()
  const c = getPrivateCopy(locale), words = copy[locale]
  const [assets, setAssets] = useState<Asset[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')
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
      setSelected(data.assets[0]?.id ?? '')
    }).catch(() => { if (!abort.signal.aborted) setError(c.unavailable) })
    return () => abort.abort()
  }, [c.unavailable])

  async function attach() {
    if (busy || disabled || !selected) return
    setBusy(true); onBusyChange(true); setError('')
    try {
      const { asset } = await mutate<{ asset: { id: string; label: string; dimensions: [number, number, number]; url: string } }>(
        `/api/projects/${projectId}/assets`, { assetId: selected })
      if (!section.current) return
      const added: ProjectSnapshot['assets'][number] = {
        id: asset.id, label: asset.label, dimensions: asset.dimensions, url: asset.url,
        repoPath: `private/${asset.id}/model.glb`, evidence: 'Imported from your library',
        dimensionalStatus: 'estimated', mobility: 'movable',
      }
      // The server returns the same attachment when this revision is already in the project.
      const existing = scene.assets.some(entry => entry.id === asset.id)
      if (!existing || inline) onChange(existing ? scene : { ...scene, assets: [...scene.assets, added] }, asset.id)
    } catch { setError(c.genericError) } finally { setBusy(false); onBusyChange(false) }
  }

  return <section ref={section} className={inline ? 'planning-library' : `${panel} tw:p-5`}>
    {!inline && <h2 className="tw:mt-0 tw:text-lg tw:font-medium">{words.title}</h2>}
    {assets?.length ? <div className="tw:flex tw:flex-col tw:gap-3">
      <label className="tw:sr-only" htmlFor={selectId}>{c.assets}</label>
      <select id={selectId} className={input} value={selected} onChange={event => setSelected(event.target.value)} disabled={busy || disabled}>
        {assets.map(asset => <option key={asset.id} value={asset.id}>{asset.label}</option>)}
      </select>
      <p className={`${muted} tw:m-0 tw:text-xs tw:leading-6`}>{words.note}</p>
      <button type="button" className={button} onClick={() => { void attach() }} disabled={busy || disabled}>
        {busy ? c.pending : words.add}
      </button>
    </div> : assets ? <p className={`${muted} tw:text-xs tw:leading-6`}>{words.empty}</p>
      : !error && <p role="status" className={`${muted} tw:text-xs`}>{c.loading}</p>}
    <Feedback message={error} error />
  </section>
}
