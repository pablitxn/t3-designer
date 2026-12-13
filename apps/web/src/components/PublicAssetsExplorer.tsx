import { AssetModelPreview } from './DeferredAssetPreview'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { publicAssetFile, publicAssets, type PublicAsset } from '../data/public-assets'
import { useLocale } from '../i18n/useLocale'
import { useUnits } from '../lib/useUnits'
import { backendEnabled } from '../lib/build-mode'
import { PublicCategoryFilter, type CategoryFilter } from './PublicCategoryFilter'
import './assets.css'

type PreviewMode = 'perspective' | 'front' | 'side' | 'model'
const imageFiles = { perspective: 'preview.png', front: 'front.png', top: 'front.png', side: 'side.png' } as const

function useGalleryDimensions() {
  const { formatDimensions, system } = useUnits()
  // Preserve millimetres and avoid rounding thin rugs or frames down to zero inches.
  return (values: number[]) => {
    if (system === 'imperial') return formatDimensions(values, values.some(m => m < .0254) ? 2 : 0)
    return formatDimensions(values, values.some(m => Math.round(m * 1000) % 10) ? 1 : 0)
  }
}

function Dimensions({ dimensions, view }: { dimensions: PublicAsset['dimensions']; view: 'front' | 'top' | 'side' }) {
  const formatDimensions = useGalleryDimensions()
  const [width, height, depth] = dimensions
  const horizontal = view === 'side' ? depth : width
  const vertical = view === 'top' ? depth : height
  // Match the square orthographic camera in scripts/blender/generate_asset.py.
  const span = 1.3 * Math.max(...dimensions)
  return <div className="public-dimensions" aria-hidden="true">
    <div style={{ width: `${100 * horizontal / span}%`, height: `${100 * vertical / span}%` }}>
      <span data-short={horizontal / span < .1}>{formatDimensions([horizontal])}</span>
      <span data-short={vertical / span < .1}>{formatDimensions([vertical])}</span>
    </div>
  </div>
}

function PreviewImage({ url, alt, mode, dimensions }: {
  url: string; alt: string; mode: keyof typeof imageFiles; dimensions: PublicAsset['dimensions']
}) {
  const { t } = useTranslation('assets')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  return failed ? <div className="public-preview-error">
    <p role="status">{t('publicDemo.imageFailed')}</p>
    <button type="button" className="workshop-primary" onClick={() => { setAttempt(previous => previous + 1); setFailed(false) }}>{t('publicDemo.retryImage')}</button>
  </div> : <>
    <img key={attempt} src={url} alt={alt} width="512" height="512" onError={() => setFailed(true)} />
    {mode !== 'perspective' && <Dimensions dimensions={dimensions} view={mode} />}
  </>
}

/** The public gallery never connects to the private workshop or starts a job. */
export function PublicAssetsExplorer() {
  const { t } = useTranslation('assets')
  const { formatDate } = useLocale()
  const formatDimensions = useGalleryDimensions()
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [selectedId, setSelectedId] = useState(publicAssets[0].id)
  const [versionId, setVersionId] = useState<string | null>(null)
  const [mode, setMode] = useState<PreviewMode>('perspective')
  const detail = useRef<HTMLDivElement>(null)
  const items = category === 'all' ? publicAssets : publicAssets.filter(asset => asset.category === category)
  const selected = publicAssets.find(asset => asset.id === selectedId) ?? publicAssets[0]
  const revision = selected.revisions.find(item => item.id === versionId) ?? selected.revisions[0]
  const front = selected.category === 'rugs' ? 'top' : 'front'
  const view = mode === 'front' ? front : mode

  function filterBy(next: CategoryFilter) {
    setCategory(next)
    if (next === 'all' || next === selected.category) return
    const first = publicAssets.find(asset => asset.category === next)
    if (first) {
      setSelectedId(first.id)
      setVersionId(null)
      setMode('perspective')
    }
  }

  function showPreview() {
    requestAnimationFrame(() => {
      detail.current?.focus({ preventScroll: true })
      detail.current?.scrollIntoView({ block: 'nearest' })
    })
  }

  return <div className="asset-workshop public-asset-gallery">
    <header className="workshop-heading">
      <div><h2>{t('publicDemo.title')}</h2><p>{t('publicDemo.description')}</p></div>
      {backendEnabled && <a className="workshop-primary public-gallery-create" href="/app/assets">{t('publicDemo.create')} <span aria-hidden="true">↗</span></a>}
    </header>
    <section className="workshop-library" aria-label={t('publicDemo.library')}>
      <div className="workshop-library-heading"><h3>{t('publicDemo.library')}</h3><span aria-live="polite">{t('library.count', { count: items.length })}</span></div>
      <PublicCategoryFilter value={category} onChange={filterBy} />
      <div className="workshop-grid public-gallery-grid" key={category}>
        {items.map(asset => <button key={asset.id} className="workshop-card" aria-pressed={asset.id === selected.id} aria-label={t('library.select', { label: asset.name })} onClick={() => {
          setSelectedId(asset.id)
          setVersionId(null)
          showPreview()
        }}>
          <img src={publicAssetFile(asset.revisions[0], 'preview.png')} alt="" width="512" height="512" loading="lazy" decoding="async" style={{ backgroundColor: asset.studioBackground }} />
          <div><span className="workshop-card-title">{asset.name}</span><span className="public-gallery-variant">{t(`publicDemo.items.${asset.id}.variant`)}</span><span className="workshop-card-versions">{t('revision.versions', { count: asset.revisions.length })}</span></div>
        </button>)}
      </div>
    </section>
    <section className="workshop-detail" aria-label={t('library.selected')}>
      <div className="workshop-detail-heading">
        <div aria-live="polite"><h3>{selected.name}</h3><p className="public-gallery-variant">{t(`publicDemo.items.${selected.id}.variant`)}</p></div>
        <div className="workshop-version-navigation">
          <select id="public-asset-version" aria-label={t('revision.history')} value={revision.id} onChange={event => setVersionId(event.target.value)}>
            {selected.revisions.map(item => <option key={item.id} value={item.id}>{t('revision.version', { count: item.version })} · {formatDate(new Date(item.createdAt), { dateStyle: 'medium', timeZone: 'UTC' })}</option>)}
          </select>
        </div>
      </div>
      <div className="workshop-detail-body">
        <div ref={detail} tabIndex={-1} className="public-gallery-stage workshop-focus-target" role="group"
          style={{ backgroundColor: mode === 'perspective' || mode === 'model' ? selected.studioBackground : undefined }}
          data-grounded={mode === 'perspective' && revision.contactShadow}
          aria-label={`${selected.name} · ${t('revision.version', { count: revision.version })}`}>
          <div className="workshop-preview-tabs" role="group" aria-label={t('library.preview')}>
            {(['perspective', 'front', 'side', 'model'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value}
              onPointerEnter={value === 'model' ? AssetModelPreview.preload : undefined}
              onFocus={value === 'model' ? AssetModelPreview.preload : undefined}
              onClick={() => setMode(value)}>{value === 'model' ? t('library.model') : t(`publicDemo.${value === 'front' ? front : value}`)}</button>)}
          </div>
          <div className="workshop-preview">
            {view === 'model' ? <AssetModelPreview url={publicAssetFile(revision, 'model.glb')} background={selected.studioBackground} overhead={selected.category === 'rugs'} /> : <PreviewImage
              key={publicAssetFile(revision, imageFiles[view])} url={publicAssetFile(revision, imageFiles[view])}
              mode={view} dimensions={selected.dimensions}
              alt={`${selected.name} · ${t('revision.version', { count: revision.version })} · ${t(`publicDemo.${view}`)}`}
            />}
          </div>
        </div>
        <div className="workshop-specs">
          <dl>
            <div><dt>{t('library.dimensions')}</dt><dd>{formatDimensions(selected.dimensions)}</dd></div>
            <div><dt>{t('library.measurements')}</dt><dd className="public-gallery-evidence-date">
              {t('publicDemo.measurements', { date: formatDate(new Date(selected.sourceCheckedAt), { dateStyle: 'long', timeZone: 'UTC' }) })}
            </dd></div>
          </dl>
          <div className="workshop-downloads"><a href={publicAssetFile(revision, 'model.glb')} download>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" /></svg>
            {t('library.glb')}
          </a></div>
          <span className="workshop-draft">{t('library.draft')}</span>
          <p className="workshop-draft-help">{t('publicDemo.draftHelp')}</p>
          <p className="workshop-source-description">{t(`publicDemo.items.${selected.id}.description`)}</p>
          <a className="workshop-source-link" href={selected.sourceUrl} target="_blank" rel="noreferrer">{t('library.source')} ↗</a>
          <details className="workshop-review-notes"><summary>{t('library.evidence')}</summary><p>{t(`publicDemo.items.${selected.id}.evidence`)}</p></details>
          {revision.needsCorrection && <div className="workshop-visual-review"><span className="workshop-draft">{t('publicDemo.correction')}</span><p>{t('publicDemo.correctionHelp')}</p></div>}
        </div>
      </div>
      <section className="workshop-detail-followup" aria-label={t('publicDemo.history')}>
        <h4>{t('publicDemo.history')}</h4><p className="public-gallery-history-help">{t('publicDemo.historyHelp')}</p>
        <ol className="public-gallery-history">
          {selected.revisions.map(item => <li key={item.id} aria-current={item.id === revision.id ? 'true' : undefined}>
            <button type="button" onClick={() => { setVersionId(item.id); showPreview() }} aria-pressed={item.id === revision.id}>{t('revision.version', { count: item.version })}</button>
            <div><time dateTime={item.createdAt}>{t('publicDemo.generated')} · {formatDate(new Date(item.createdAt), { dateStyle: 'medium', timeZone: 'UTC' })}</time><p>{t(`publicDemo.versions.${item.id}`)}</p></div>
          </li>)}
        </ol>
      </section>
    </section>
    {backendEnabled && <aside className="workshop-panel public-gallery-account">
      <div><h3>{t('publicDemo.accountTitle')}</h3><p>{t('publicDemo.accountHelp')}</p></div>
      <a className="workshop-primary" href="/app/assets">{t('publicDemo.signIn')} <span aria-hidden="true">↗</span></a>
    </aside>}
    <p className="workshop-footnote public-gallery-curated">{t('publicDemo.curated')}</p>
  </div>
}
