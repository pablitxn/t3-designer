import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { WebGLRenderer } from 'three'
import { PreviewContext } from './preview-context'
import { useTranslation } from 'react-i18next'
import { isFixtureMovable, type Fixture, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { useUnits } from '../../lib/useUnits'
import { fittedT3 } from '../../lib/fixture-sizing'
import { editorCopy } from '../../editor/copy'
import { getActiveArchitecture, getActiveLayout, rotateFixture, type EditorSnapshot } from '../../editor/model'
import type { CameraActions, SceneToolState } from '../../editor/SceneTools'
import type { useStorageControl } from '../../components/useStorageControl'
import { Button, Field, Hint, Icon, Row, Toggle } from './controls'
import { designCopy, studioCopy } from './copy'
import { dimensions, roomIcon } from './spatial'
import { useRooms } from './useRooms'
import type { StudioControls } from './navigation'
import { Finishes, Furniture, LightPanel, Openings, Thumbnail, type CatalogProps } from './DesignPanels'

const dock = [['furniture', 'sofa'], ['finish', 'paint'], ['openings', 'door'], ['light', 'sun']] as const
type Panel = typeof dock[number][0] | 'rooms' | 'item' | 'options' | 'partitions'
type Props = Pick<CatalogProps, 'projectId'> & {
  showItem: boolean; showLight: boolean; initialMeasurements: boolean; onMeasurements: (visible: boolean) => void
  workspace: StudioControls; scene: EditorSnapshot; selected?: Fixture; select: (id: string | null) => void
  readOnly: boolean; inspection: boolean; detail: boolean; clearDetail: () => void
  mode: '3d' | 'top'; setMode: (mode: '3d' | 'top') => void
  studio: boolean; setStudio: (studio: boolean) => void; fullWalls: boolean; setFullWalls: (on: boolean) => void
  snap: number; setSnap: (n: number) => void; storage: ReturnType<typeof useStorageControl>
  apply: (change: (current: ProjectSnapshot) => ProjectSnapshot) => boolean
  duplicate: () => void; undo?: () => void; redo?: () => void
  roomId: string | null; setRoom: (id: string | null) => void; remodel: (id: string) => void
  inspector: ReactNode; partitions: ReactNode; quickTools: ReactNode; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
  renderScene: (tools: SceneToolState, choose: (id: string | null) => void) => ReactNode
}

export function DesignCanvas({ workspace, scene, selected, select, readOnly, inspection, mode, setMode, detail, clearDetail,
  studio, setStudio, fullWalls, setFullWalls, snap, setSnap, storage, apply, duplicate, undo, redo, roomId, setRoom,
  remodel, inspector, partitions, quickTools, onKeyDown, renderScene, showItem, showLight, initialMeasurements: ruler, onMeasurements: measure, ...catalog }: Props) {
  const { locale } = useLocale(), c = editorCopy[locale], d = designCopy[locale], s = studioCopy[locale]
  const { t } = useTranslation('assets'), units = useUnits()
  const { name } = useRooms(scene.apartment)
  const [panel, setPanel] = useState<Panel | null>(inspection || showItem ? 'item' : showLight ? 'light' : null)
  const [hand, setHand] = useState(false), [grid, setGrid] = useState(true)
  const [gl, setRenderer] = useState<WebGLRenderer | null>(null)
  const previews = useMemo(() => ({ gl, projectId: catalog.projectId }), [gl, catalog.projectId])
  const cameraApi = useRef<CameraActions | null>(null), sheet = useRef<SVGSVGElement>(null), zoomLabel = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const room = scene.apartment.rooms.find(r => r.id === roomId)?.id ?? null
  const fixture = hand ? undefined : selected
  const model = scene.assets.find(asset => asset.id === fixture?.assetId)
  const movable = !!fixture && isFixtureMovable(fixture, model)
  const selectedId = fixture?.id ?? null
  const architecture = getActiveArchitecture(scene)
  const lines = useMemo(() => ruler ? dimensions(scene, architecture.survey, room, selectedId, length =>
    units.formatDimensions([length], 'compact')) : [], [ruler, scene, architecture.survey, room, selectedId, units])
  const active = panel === 'item' && !fixture ? null : panel
  const open = active && active !== 'rooms' && active
  const state = useMemo<SceneToolState>(() => ({
    grid, room, lines, sheet, zoomLabel, cameraApi, inspecting: !!open && open !== 'options', locked: hand, setRenderer,
  }), [grid, room, lines, open, hand])
  const side = state.inspecting
  const props = { roomId: room, scene, readOnly, apply }
  const labels = { ...d, item: fixture?.label ?? d.item, light: d.lightTitle, partitions: s.partitions }
  const reset = () => { select(null); setPanel(null) }
  const setTool = (locked: boolean) => { setHand(locked); reset() }
  function fit() {
    if (detail) clearDetail()
    else cameraApi.current?.fit()
  }
  function changeRoom(id: string | null) {
    if (id === room) fit()
    setRoom(id)
    reset()
  }
  function toggle(next: Panel) {
    setPanel(active === next ? null : next)
    if (next === 'light' && active !== next) setStudio(false)
    if (next !== 'item' && next !== 'options') select(null)
  }
  function choose(id: string | null) {
    if (hand) return
    select(id)
    if (active !== 'item' || !id) setPanel(null)
  }
  function toggleMeasures() {
    measure(!ruler)
    if (!ruler && active !== 'item') setPanel(null)
  }
  useEffect(() => {
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return
      if (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable=true]')) return
      switch (event.key.toLowerCase()) {
        case 'm': toggleMeasures(); break
        case 'v': setTool(false); break
        case 'h': setTool(true); break
        case 'e': if (fixture && storage.kind) storage.toggle(); break
        case 'escape':
          if (active) setPanel(null)
          else if (fixture) reset()
          else if (ruler) measure(false)
          else if (room) changeRoom(null)
          break
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const title = room ? name(room) : s.all
  return <PreviewContext.Provider value={previews}><section className={`studioGrid${side ? ' hasSide' : ''}${open ? ' hasPanel' : ''}${hand ? ' locked' : ''}`}
    aria-label={c.title} onKeyDown={event => {
      if (!hand || event.ctrlKey || event.metaKey) onKeyDown(event)
    }}>
    <div className={'workspace' + (ruler ? ' measuring' : '')} tabIndex={0} ref={canvas} aria-label={c.selected}
      onPointerDown={event => { if (event.target instanceof HTMLCanvasElement) canvas.current?.focus({ preventScroll: true }) }}>
      {renderScene(state, choose)}
      {ruler && <svg ref={sheet} className="rulers" aria-label={d.ruler} role="img">{lines.map(line => {
        const half = line.text.length * 3.65 + 9
        return <g key={line.key} className={line.local ? 'local' : line.approximate ? 'approx' : ''}>
          <path /><g><rect x={-half} y="-12" width={2 * half} height="24" rx="6" /><text y="4.3" textAnchor="middle">{line.text}</text></g>
        </g>
      })}</svg>}
      <div className="topzone">
        <div className="roomanchor">
          <Button icon={roomIcon(room ?? '')} className="glass roomButton" onClick={() => toggle('rooms')}
            aria-expanded={active === 'rooms'} aria-label={title}>
            <span className="roomFull">{title}</span><span className="roomShort">{room ? title : s.rooms}</span><Icon name="down" size={15} />
          </Button>
          {active === 'rooms' && <>
            <button type="button" className="dismiss" aria-label={s.close} onClick={() => setPanel(null)} />
            <div className="pop roompop"><h3>{s.rooms}</h3>
              <Row title={s.all} icon="home" active={!room} onClick={() => changeRoom(null)} />
              {scene.apartment.rooms.map(r => <Row key={r.id} title={name(r.id)} icon={roomIcon(r.id)}
                active={room === r.id} onClick={() => changeRoom(r.id)} />)}
            </div>
          </>}
        </div>
        <div className="flex toggles">
          <div className="glass group">
            <Button icon="cube" active={mode === '3d'} onClick={() => setMode('3d')}>3D</Button>
            <Button icon="plan" active={mode === 'top'} onClick={() => setMode('top')}>{d.plan}</Button>
          </div>
          <Button icon="tune" label={d.options} className="glass" active={active === 'options'} onClick={() => toggle('options')} />
        </div>
      </div>
      <div className="glass rail" role="group" aria-label={d.tools}>
        <Button icon="cursor" label={d.cursor + ' (V)'} active={!hand} onClick={() => setTool(false)} />
        <Button icon="hand" label={d.hand + ' (H)'} active={hand} onClick={() => setTool(true)} />
        <span />
        <Button icon="ruler" label={d.ruler + ' (M)'} active={ruler} onClick={toggleMeasures} />
        <Button icon="layers" label={s.layouts + ' · ' + getActiveLayout(scene).name} onClick={() => workspace.showLayouts(true)} />
      </div>
      {hand && <span className="locknotice glass"><Icon name="lock" size={14} />{d.locked}</span>}
      {ruler && <span className="rulernote glass">{units.system === 'metric' ? 'cm' : 'in'} <b /> ≈ {d.approx} <b /> ∼ {d.derived}</span>}
      {inspection && <Button className="glass inspect-back" icon="back" onClick={() => { window.location.hash = 'editor' }}>
        {t('library.exitPreview')}
      </Button>}
      {quickTools}
      <div className="lowleft flex">
        <Button className="glass" icon="undo" label={c.undo} disabled={!undo} onClick={undo} />
        <Button className="glass" icon="redo" label={c.redo} disabled={!redo} onClick={redo} />
      </div>
      <div className="lowright flex">
        <div className="glass group">
          <Button icon="min" label={s.smaller} onClick={() => cameraApi.current?.zoom(1.2)} />
          <Button className="zoomNum" label={s.zoomReset} onClick={fit}><span ref={zoomLabel}>100%</span></Button>
          <Button icon="plus" label={s.greater} onClick={() => cameraApi.current?.zoom(1 / 1.2)} />
        </div>
        <Button className="glass expand" icon="fit" label={s.fit} onClick={fit} />
      </div>
      {fixture ? <div className="editing glass">
        <Button className="objectButton" active={active === 'item'} onClick={() => toggle('item')}>
          <Thumbnail asset={model} /><span><strong>{fixture.label}</strong><small>{movable ? readOnly ? s.readOnly : d.item : d.fixed}</small></span>
          <Icon name="right" size={15} />
        </Button>
        {movable && !readOnly && <>
          <Button icon="rotate" label={c.rotate + ' (R)'} onClick={() => apply(current => rotateFixture(current, fixture.id, Math.PI / 2))} />
          <Button icon="copy" label={c.duplicate + ' · ' + fixture.label} onClick={duplicate} />
        </>}
        {storage.kind && <Button icon="layers" label={t(storage.label) + ' (E)'} onClick={storage.toggle} />}
        <Button icon="close" label={d.clear} onClick={reset} />
      </div> : <div className="dock glass">{dock.map(([key, icon]) =>
        <Button icon={icon} size={21} key={key} active={active === key} onClick={() => toggle(key)}>{d[key]}</Button>)}</div>}
    </div>
    {open && <aside className={'toolsPanel ' + open + 'Panel'} aria-label={labels[open]}>
      <div className="bar dialoghead"><h2>{labels[open]}</h2><Button label={s.close} icon="close" onClick={() => setPanel(null)} /></div>
      <div key={open} className="scroll">
        {open === 'options' && <>
          <Toggle title={d.grid} on={grid} change={setGrid} />
          <Toggle title={d.walls} on={fullWalls} change={setFullWalls} disabled={detail} />
          {fittedT3(scene.apartment) && <Toggle title={d.studioLight} on={studio} change={setStudio} />}
          <Field name={d.setup}><select value={snap} onChange={event => setSnap(Number(event.target.value))}>
            <option value="0">{c.free}</option>
            {[.01, .05, .1, .25].map(value => <option key={value} value={value}>{units.formatDimensions([value], 'compact')}</option>)}
          </select></Field>
          <Row icon="fit" title={d.resetView} onClick={() => { fit(); setPanel(null) }} />
          <Row icon="sun" title={d.natural} sub={scene.solar.date} onClick={() => toggle('light')} />
          <Row icon="info" title={d.info} sub={d.details} onClick={() => workspace.go('info')} />
          {!inspection && <Row icon="plan" title={s.partitions} sub={c.architecture} onClick={() => toggle('partitions')} />}
          <details className="extra-options"><summary>{d.shortcuts}</summary>
            <Hint>{c.camera} · {c.drag}{c.shortcuts}</Hint>
          </details>
        </>}
        {open === 'partitions' && <div className="native-ui">{partitions}</div>}
        {open === 'light' && <LightPanel {...props} studio={studio} setStudio={setStudio} energy={() => workspace.go('info/energy')} />}
        {open === 'furniture' && <Furniture {...props} library={() => workspace.go('library')} open={id => {
          setHand(false); select(id); setPanel('item')
        }} />}
        {open === 'item' && fixture && <div className="stack">
          {model && <Thumbnail asset={model} large />}
          <div className="pieceSpecs"><small>{name(fixture.roomId)} · {movable ? c.movable : c.fixed}</small></div>
          {inspector}
        </div>}
        {open === 'finish' && <Finishes {...props} choose={setRoom} remodel={remodel} />}
        {open === 'openings' && <Openings {...props} light={() => toggle('light')} showSun={() => setStudio(false)} />}
      </div>
    </aside>}
  </section></PreviewContext.Provider>
}
