import { lazy, Suspense, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useGLTF } from '@react-three/drei'
import { useTranslation } from 'react-i18next'
import { assetConfiguration, libraryName, type Asset } from '@t3-designer/asset-schema'
import { libraryDimensions, modelOrientation, type LibraryEntry } from '../../lib/asset-versions'
import { useUnits } from '../../lib/useUnits'
import { WorkspaceIcon } from '../../private/WorkspaceIcon'
import { AssetModelPreview, PreviewBoundary } from '../AssetModelPreview'
import { metricModel } from './metric'
import { CameraActions } from './CameraActions'
import type { TrialSelection } from './Comparison'
import './visit.css'

const Comparison = lazy(() => import('./Comparison'))
type View = 'model' | 'design'
type VisitProps = { asset: Asset; entry: LibraryEntry; initialView: View; onClose: (id: string) => void }

export default function AssetVisit({ asset, entry, initialView, onClose }: VisitProps) {
  const { t } = useTranslation('assets')
  const [selected, select] = useState(asset)
  const [view, setView] = useState(initialView)
  const [camera, setCamera] = useState(false)
  const [trial, setTrial] = useState<TrialSelection>({ projectId: '' })
  const dialog = useRef<HTMLDialogElement>(null)
  const { formatDimensions } = useUnits()
  const [width, height, depth] = libraryDimensions(selected)
  const mode = assetConfiguration(selected)?.mode
  const close = () => { if (!camera) onClose(selected.id) }
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  return <dialog className="asset-visit" ref={dialog} aria-labelledby="asset-visit-title"
    onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="visit-shell">
      <header>
        <div>
          <p>{t('visit.title')}</p>
          <h2 id="asset-visit-title">{libraryName(selected)}</h2>
        </div>
        <button type="button" className="asset-icon" aria-label={t('visit.close')} disabled={camera} onClick={close}>
          <WorkspaceIcon name="close" size={22} />
        </button>
      </header>
      <div role="group" aria-label={t('visit.view')} className="visit-tabs">
        {(['model', 'design'] as const).map(item =>
          <button type="button" key={item} disabled={camera} aria-pressed={view === item} onClick={() => setView(item)}>
            {t(item === 'model' ? 'library.model' : 'visit.design')}
          </button>)}
      </div>
      <div className="visit-grid">
        <aside>
          <div className="visit-size">
            <span>1:1</span>
            <div><small>{t('visit.dimensions')}</small><strong>{formatDimensions([width, depth, height], 'compact')}</strong>
              <small>{selected.source.dimensionalStatus === 'estimated' ? t('visit.estimated') : t(`library.${selected.source.dimensionalStatus}`)}</small></div>
          </div>
          {entry.modes.length > 1 && <div className="visit-modes" role="group" aria-label={t('edit.mode')}>
            {entry.modes.map(item => {
              // Returning to the original mode must preserve a pinned historical revision.
              const target = item.mode === assetConfiguration(asset)?.mode ? asset : item.asset
              return <button type="button" key={item.mode} aria-pressed={item.mode === mode} disabled={camera}
                onClick={() => {
                  if (target.id === selected.id) return
                  select(target)
                  // Each configuration may have a different saved layout.
                  setTrial({ projectId: trial.projectId })
                }}>
                <img alt="" src={target.files.preview} /><span>{t(`edit.modes.${item.mode}`)}</span>
              </button>
            })}
          </div>}
        </aside>
        <PreviewBoundary key={selected.id} fallback={<p className="visit-empty" role="alert">{t('library.modelFailed')}</p>}>
          <Suspense fallback={<p className="visit-empty" role="status">{t('library.loading')}</p>}>
            {selected.files.model === `/api/assets/${encodeURIComponent(selected.id)}/files/model.glb`
              ? <VisitContent asset={selected} view={view} trial={trial} setTrial={setTrial}
                  setCamera={setCamera} onCompare={() => setView('design')} />
              : <p className="visit-empty" role="alert">{t('library.modelFailed')}</p>}
          </Suspense>
        </PreviewBoundary>
      </div>
    </div>
  </dialog>
}

function VisitContent({ asset, view, setCamera, trial, setTrial, onCompare }: {
  asset: Asset; view: View; setCamera: (busy: boolean) => void; onCompare: () => void
  trial: TrialSelection; setTrial: (value: TrialSelection) => void
}) {
  const { t } = useTranslation('assets')
  const { scene } = useGLTF(asset.files.model)
  const model = useMemo(() => metricModel(scene, asset.dimensions, modelOrientation(asset)), [asset, scene])
  return <>
    <div className="visit-stage">
      {view === 'model' || !model
        ? <AssetModelPreview url={asset.files.model} orientation={modelOrientation(asset)} background="#f3efe7"
            overhead={asset.kind === 'rug'} pendant={asset.kind === 'pendant-light'} />
        : <Suspense fallback={<p className="visit-empty" role="status">{t('library.loading')}</p>}>
            <Comparison asset={asset} model={model} trial={trial} setTrial={setTrial} />
          </Suspense>}
    </div>
    {model ? <CameraActions asset={asset} model={model} setCamera={setCamera} onCompare={view === 'model' ? onCompare : undefined} />
      : <p className="visit-error" role="alert">{t('visit.invalid')}</p>}
  </>
}
