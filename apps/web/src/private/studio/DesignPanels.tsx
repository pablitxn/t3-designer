import { Component, lazy, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { PreviewContext } from './preview-context'
import { projectModelUrl } from '../project-scene'
import { defaultDesignCustomization, isFixtureMovable, type Fixture, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { editorCopy } from '../../editor/copy'
import { CustomizationPanel } from '../../editor/CustomizationPanel'
import { SolarDesignControls } from '../../editor/SolarDesignControls'
import { setFixtureLight, updateCustomization, type EditorSnapshot } from '../../editor/model'
import { matchText, previewImage, type CatalogAsset } from '../planning/model'
import { Button, Field, Icon, Row, Search, Tabs, Toggle } from './controls'
import { designCopy, studioCopy } from './copy'
import { FinishSamples } from './FinishSamples'
import { findFinish, finishes } from './surfaces'
import { useRooms } from './useRooms'

type PanelProps = {
  scene: EditorSnapshot; roomId: string | null; readOnly: boolean
  apply: (change: (current: ProjectSnapshot) => ProjectSnapshot) => boolean
}
export type CatalogProps = {
  projectId: string; onBusyChange: (busy: boolean) => void; onCatalogChange: (next: ProjectSnapshot) => void
}

const OrientedThumbnail = lazy(() => import('../../components/OrientedThumbnail'))
const ModelThumbnail = lazy(() => import('../../editor/ModelThumbnail'))

class PreviewBoundary extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export function Thumbnail({ asset, large }: { asset?: CatalogAsset; large?: boolean }) {
  const view = useContext(PreviewContext)
  const url = asset && previewImage(asset)
  const [failed, setFailed] = useState('')
  const [visible, setVisible] = useState(false)
  const host = useRef<HTMLSpanElement>(null)
  const image = url && failed !== url ? url : null
  const model = !image && asset && view && projectModelUrl(asset.url, view.projectId)
  useEffect(() => {
    if (!model || !host.current || visible) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(item => item.isIntersecting)) {
        observer.disconnect()
        setVisible(true)
      }
    }, { rootMargin: '80px' })
    observer.observe(host.current)
    return () => observer.disconnect()
  }, [model, visible])
  const icon = <Icon name="cube" size={large ? 52 : 25} />
  return <span ref={host} className={large ? 'product' : 'thumb'}>
    {image ? <img src={image} alt="" loading="lazy" onError={() => setFailed(image)} />
      : model && visible
        ? <PreviewBoundary key={model} fallback={icon}><Suspense fallback={icon}>
          {view?.gl ? <ModelThumbnail url={model} gl={view.gl} fallback={icon} />
            : <OrientedThumbnail url={model} orientation={asset.defaultOrientation ?? [0, 0, 0]} fallback={icon} />}
        </Suspense></PreviewBoundary>
        : icon}
  </span>
}

export function Furniture({ scene, roomId, readOnly, open, library }: PanelProps & {
  open: (id: string) => void; library: () => void
}) {
  const { locale } = useLocale(), d = designCopy[locale], s = studioCopy[locale], c = editorCopy[locale]
  const { name } = useRooms(scene.apartment)
  const [query, search] = useState('')
  const assets = new Map(scene.assets.map(asset => [asset.id, asset]))
  const items = scene.fixtures.filter(o => (!roomId || o.roomId === roomId) &&
    matchText(o.label + ' ' + name(o.roomId) + ' ' + o.id).includes(matchText(query)))
  return <div className="stack">
    {!readOnly && <Button className="primary" icon="plus" onClick={library}>{d.place}</Button>}
    <Search label={d.search} value={query} change={search} />
    <span className="smallover">{roomId ? name(roomId) : s.all} · {items.length}</span>
    <div>{items.map(o => <Row key={o.id} art={<Thumbnail asset={assets.get(o.assetId)} />} title={o.label}
      sub={name(o.roomId) + (!isFixtureMovable(o, assets.get(o.assetId)) ? ' · ' + c.fixed : '')}
      onClick={() => open(o.id)} />)}
      {!items.length && <p>{d.noResults}</p>}
    </div>
  </div>
}

export function Finishes({ scene, roomId, readOnly, apply, choose, remodel }: PanelProps & {
  choose: (room: string) => void; remodel: (room: string) => void
}) {
  const { locale } = useLocale(), d = designCopy[locale]
  const { name } = useRooms(scene.apartment)
  const room = scene.apartment.rooms.find(r => r.id === roomId) ?? scene.apartment.rooms.find(r => r.id === 'living') ?? scene.apartment.rooms[0]
  const selected = findFinish(scene.customization?.floors[room.id])
  return <div className="stack">
    <Field name={d.room}><select value={room.id} onChange={event => choose(event.target.value)}>
      {scene.apartment.rooms.map(r => <option key={r.id} value={r.id}>{name(r.id)}</option>)}
    </select></Field>
    <h3>{d.floor}</h3>
    <FinishSamples room={room.id} current={selected} disabled={readOnly} onChoose={key => apply(current => {
      const custom = current.customization ?? defaultDesignCustomization()
      return updateCustomization(current, { ...custom, floors: { ...custom.floors, [room.id]: finishes[key] } })
    })} />
    <Row icon="paint" title={d.remodel} onClick={() => remodel(room.id)} />
    <details className="extra-options"><summary>{d.showMore}</summary>
      <div className="native-ui"><CustomizationPanel key={room.id} section="finish" roomId={room.id} scene={scene}
        selectedFixtureId={null} readOnly={readOnly} onApply={apply} /></div>
    </details>
  </div>
}

export function Openings({ scene, readOnly, apply, light, showSun }: PanelProps & { light: () => void; showSun: () => void }) {
  const { locale } = useLocale(), d = designCopy[locale]
  return <div className="stack">
    <div className="native-ui"><CustomizationPanel section="openings" scene={scene} selectedFixtureId={null} readOnly={readOnly}
      onApply={change => { const changed = apply(change); if (changed) showSun(); return changed }} /></div>
    <Row icon="sun" title={d.changeTime} onClick={light} />
  </div>
}

function Lamp({ item, apply, room, readOnly }: Pick<PanelProps, 'apply' | 'readOnly'> & { item: Fixture; room: string }) {
  const { locale, formatNumber } = useLocale(), d = designCopy[locale]
  const light = item.light
  if (!light) return null
  const change = (patch: Partial<typeof light>) => apply(current => setFixtureLight(current, item.id, { ...light, ...patch }))
  return <details className="lampFixture">
    <summary>{item.label} · {room}</summary>
    <Toggle title={d.lamp} on={light.enabled} change={enabled => change({ enabled })} disabled={readOnly} />
    {light.enabled && <>
      <Field name={d.lampIntensity + ' · ' + light.lumens + ' lm'}><input aria-label={d.lampIntensity} type="range"
        min="0" max="3000" step="1" disabled={readOnly} value={light.lumens} onChange={e => change({ lumens: e.target.valueAsNumber })} /></Field>
      <Field name={d.lampTemperature + ' · ' + formatNumber(light.kelvin) + ' K'}><input aria-label={d.lampTemperature}
        type="range" min="1800" max="6500" step="100" disabled={readOnly} value={light.kelvin}
        onChange={e => change({ kelvin: e.target.valueAsNumber })} /></Field>
    </>}
  </details>
}

export function LightPanel({ scene, roomId, apply, readOnly, studio, setStudio, energy }: PanelProps & {
  studio: boolean; setStudio: (value: boolean) => void; energy: () => void
}) {
  const { locale } = useLocale(), s = studioCopy[locale], d = designCopy[locale]
  const { name } = useRooms(scene.apartment)
  const { lighting } = scene.customization ?? defaultDesignCustomization()
  const change = (patch: Partial<typeof lighting>) => apply(current => {
    const custom = current.customization ?? defaultDesignCustomization()
    return updateCustomization(current, { ...custom, lighting: { ...custom.lighting, ...patch } })
  })
  return <div className="stack">
    <Tabs values={{ solar: d.solar, studio: d.studio }} value={studio ? 'studio' : 'solar'} change={key => setStudio(key === 'studio')} />
    {!studio && <>
      <SolarDesignControls scene={scene} readOnly={readOnly} onApply={apply} />
      <Toggle title={d.natural} on={lighting.naturalEnabled} change={naturalEnabled => change({ naturalEnabled })} disabled={readOnly} />
    </>}
    <Toggle title={d.lamps} on={lighting.artificialEnabled} change={artificialEnabled => change({ artificialEnabled })} disabled={readOnly} />
    {lighting.artificialEnabled && scene.fixtures.filter(item => item.light).map(item =>
      <Lamp key={item.id} item={item} room={name(item.roomId)} apply={apply} readOnly={readOnly} />)}
    <details className="extra-options"><summary>{d.showMore}</summary>
      <div className="native-ui"><CustomizationPanel section="light" roomId={roomId ?? undefined} scene={scene} selectedFixtureId={null}
        readOnly={readOnly} onApply={apply} /></div>
    </details>
    <Row icon="bolt" title={s.sun} sub={d.openInfo} onClick={energy} />
  </div>
}
