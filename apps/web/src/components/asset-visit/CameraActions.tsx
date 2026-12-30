import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Asset } from '@t3-designer/asset-schema'
import type { Group } from 'three'
import { quickLookFile, visitPlatform, type VisitPlatform } from './quick-look'
import { runVisitXR, type Tracking } from './webxr'

type CameraProps = { asset: Asset; model: Group; setCamera: (busy: boolean) => void; onCompare?: () => void }
type Problem = 'denied' | 'failed' | 'exportError'

export function CameraActions({ asset, model, setCamera, onCompare }: CameraProps) {
  const { t } = useTranslation('assets')
  const [platform, setPlatform] = useState<VisitPlatform>()
  const [problem, setProblem] = useState<Problem>()
  const [tracking, setTracking] = useState<Tracking>()
  const [prepare, setPrepare] = useState(false)
  const [file, setFile] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [visited, setVisited] = useState(false)
  const overlay = useRef<HTMLDivElement>(null)
  const active = useRef<AbortController | null>(null)

  useEffect(() => {
    let current = true
    void visitPlatform().then(value => { if (current) { setPlatform(value); if (value === 'apple') setPrepare(true) } })
    return () => { current = false; active.current?.abort() }
  }, [])

  useEffect(() => {
    if (!prepare) return
    let current = true
    let url: string | undefined
    void quickLookFile(model).then(blob => {
      if (!current) return
      url = URL.createObjectURL(blob)
      setFile(url)
    }).catch(() => { if (current) { setPrepare(false); setProblem('exportError') } })
    return () => { current = false; if (url) URL.revokeObjectURL(url) }
  }, [model, prepare])

  async function launch() {
    if (active.current || !overlay.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true); setCamera(true); setProblem(undefined)
    try {
      await runVisitXR({ model, overlay: overlay.current, signal: controller.signal, onTracking: setTracking })
      if (!controller.signal.aborted) setVisited(true)
    } catch (reason) {
      if (controller.signal.aborted) return
      const denied = reason instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(reason.name)
      setProblem(denied ? 'denied' : 'failed')
    } finally {
      if (!controller.signal.aborted) {
        setTracking(undefined); setBusy(false); setCamera(false)
        active.current = null
      }
    }
  }

  return <div className="visit-actions">
    {platform === 'webxr' && <button type="button" className="workshop-primary" disabled={busy} onClick={() => { void launch() }}>
      {t(busy ? 'visit.opening' : 'visit.launch')}
    </button>}
    {platform === 'apple' && file && <a className="workshop-primary" rel="ar" href={file + '#allowsContentScaling=0'}
      aria-label={t('visit.launch')} onClick={() => setVisited(true)}>
      <img src={asset.files.preview} alt="" />
    </a>}
    {(!platform || (prepare && !file)) && <p role="status">{t('visit.preparing')}</p>}
    {problem && <p className="visit-error" role="alert">{t(`visit.${problem}`)}</p>}
    {!problem && platform && <p role="status">{t(visited ? 'visit.returned' : `visit.${platform}`)}</p>}
    {(asset.kind === 'wall-mirror' || asset.kind === 'pendant-light') && <p>{t('visit.floorOnly')}</p>}
    {visited && onCompare && <button className="asset-button" type="button" disabled={busy} onClick={onCompare}>{t('visit.compare')}</button>}
    {file ? <a className="visit-download" href={file} download={`${asset.id}.usdz`}>{t('visit.download')}</a>
      : platform && !prepare && platform !== 'webxr' && <button className="visit-download" type="button"
          onClick={() => { setProblem(undefined); setPrepare(true) }}>{t('visit.prepare')}</button>}
    <div ref={overlay} className="visit-xr" hidden={!tracking}>
      <p role="status">{tracking && t(`visit.${tracking}`)}</p>
      <div>
        {tracking === 'placed' && <button type="button" data-xr="left" aria-label={t('visit.left')}>↶ 15°</button>}
        {(tracking === 'placed' || tracking === 'ready') && <button type="button" data-xr="place">{t(tracking === 'placed' ? 'visit.move' : 'visit.place')}</button>}
        {tracking === 'placed' && <button type="button" data-xr="right" aria-label={t('visit.right')}>↷ 15°</button>}
        <button type="button" data-xr="exit">{t('visit.exit')}</button>
      </div>
    </div>
  </div>
}
