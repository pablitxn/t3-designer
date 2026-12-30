import { button, input } from '../private/ui'
import { useTranslation } from 'react-i18next'
import { enabledFixtureLight } from '../lib/design-lighting'
import { dropStep, pendantDrop, pendantSteps } from '../lib/pendant-light'
import { isRiceLamp } from '../lib/rice-paper-lamp'
import { isMonsteraRug } from '../lib/monstera-rug'
import { surveyCopy } from '../private/survey/copy'
import { roomReadings } from '../private/survey/measurements'
import { pageWithFallback } from '../lib/route-page'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { fixtureDimensions, isFixtureMovable, withinTurn, type Fixture, type FoundationModels, type ProjectSnapshot, type HomePlan } from '@t3-designer/scene-schema'
import { OrientationControls } from '../components/OrientationControls'
import { polygonCentroid } from '@t3-designer/geometry'
import { useLocale } from '../i18n/useLocale'
import { useUnits } from '../lib/useUnits'
import './editor.css'
import { LengthInput } from '../components/LengthInput'
import { type BedLayer, useStorageControl } from '../components/useStorageControl'
import { editorCopy } from './copy'
import type { EditorSceneProps } from './EditorScene'
import { inspectPlacement, mirrorMount, rehangMirror } from './wall-mirror'
import { walkCopy } from '../walkthrough/copy'
import { renovationCopy } from './renovation-copy'
import { applyRenovation, type RenovationDraft } from './renovations'
import type { WalkMemory } from '../walkthrough/Walkthrough'
import type { WalkFoundationContext } from '../walkthrough/navigation'
import { CustomizationPanel } from './CustomizationPanel'
import { DesignCanvas } from '../private/studio/DesignCanvas'
import { Thumbnail, type CatalogProps } from '../private/studio/DesignPanels'
import { Button } from '../private/studio/controls'
import { configureCouchie, couchieOptions } from './couchie'
import { LayoutList } from '../private/studio/LayoutList'
import { designCopy } from '../private/studio/copy'
import type { StudioControls } from '../private/studio/navigation'
import { type EditorSnapshot, type TrialSelection, setFixtureLight, addFixture, addPartition, duplicateFixture, ensureEditor, getActiveArchitecture, getActiveLayout, orientFixture, removeFixture, removePartition, rotateFixture, selectArchitecture, selectLayout, updateFixture } from './model'

const label = 'tw:grid tw:gap-1.5 tw:text-xs tw:font-medium'
const muted = 'tw:text-[color:var(--settings-muted)] tw:text-xs tw:leading-5'
const heading = 'tw:m-0 tw:text-xs tw:font-semibold tw:uppercase tw:tracking-wide'
type History = { past: ProjectSnapshot[]; future: ProjectSnapshot[] }
// A linked layout and its measurements are usable while WebGL starts up.
const EditorScene = pageWithFallback(
  () => import('./EditorScene').then(module => module.EditorScene),
  function Loading() {
    const { t } = useTranslation('assets')
    return <p className="tw:grid tw:h-full tw:place-items-center tw:m-0 tw:text-sm" role="status">{t('library.loading')}</p>
  },
)
function LoadingTour() {
  const { locale } = useLocale()
  return <p role="status">{walkCopy[locale].loading}</p>
}
const Walkthrough = pageWithFallback(() => import('../walkthrough/Walkthrough').then(module => module.Walkthrough), LoadingTour)
const RenovationTour = pageWithFallback(() => import('./RenovationTour').then(module => module.RenovationTour), LoadingTour)

const StudioLibrary = pageWithFallback(() => import('../private/studio/StudioLibrary').then(module => module.StudioLibrary), LoadingTour)
const ProjectOverview = pageWithFallback(() => import('../private/studio/ProjectOverview').then(module => module.ProjectOverview), LoadingTour)
const Dossier = pageWithFallback(() => import('../private/studio/Dossier').then(module => module.Dossier), LoadingTour)

function NumberField({ name, value, disabled, onChange, minimum = -1000, maximum = 1000, step = .05, length = false }: { name: string; value: number; disabled: boolean; onChange: (value: number) => void; minimum?: number; maximum?: number; step?: number; length?: boolean }) {
  const units = useUnits()
  const displayed = length ? units.toDisplayLength(value) : value
  const rounded = Number(displayed.toFixed(3))
  return <label className={label}>{length ? name.replace('(m)', `(${units.lengthUnit})`) : name}<input key={`${value}-${length ? units.system : 'number'}`} className={input} type="number" min={length ? units.toDisplayLength(minimum) : minimum} max={length ? units.toDisplayLength(maximum) : maximum} step={length ? 'any' : step} defaultValue={rounded} disabled={disabled}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
    onBlur={event => {
      const raw = event.currentTarget.valueAsNumber
      const next = length ? units.toMeters(raw) : raw
      if (raw !== rounded && Number.isFinite(next) && next >= minimum && next <= maximum && Math.abs(next - value) > .0001) onChange(next)
      event.currentTarget.value = String(rounded)
    }} /></label>
}

/** Controlled scene editor: the project owner supplies persistence and revision
 * checks. No private scene content is copied to localStorage or analytics. */
export function ApartmentEditor({ snapshot, onChange, readOnly: locked, foundationModels, workspace, onPlan, trialSelection,
  surveyDraft = false, onSurveyDraft, planning, building, energy, ...catalog }: CatalogProps & {
  snapshot: ProjectSnapshot; onChange: (snapshot: ProjectSnapshot) => void; readOnly: boolean; foundationModels?: FoundationModels | null
  workspace: StudioControls; onPlan?: (id: string) => void; trialSelection?: TrialSelection
  surveyDraft?: boolean; onSurveyDraft: (draft: boolean) => void; planning: HomePlan; building: ReactNode; energy: ReactNode
}) {
  const { locale } = useLocale(), c = editorCopy[locale]
  const units = useUnits()
  const visit = useRef<WalkMemory | null>(null)
  const { section, go, onProposalChange, previewName } = workspace
  const [room, setRoom] = useState<string | null>(null)
  const [reviewRoom, setReviewRoom] = useState<string>()
  const [drafts, setDrafts] = useState<Record<string, RenovationDraft>>({})
  const [showMeasurements, setShowMeasurements] = useState(false)
  const [previous, setPrevious] = useState(section)
  useEffect(() => { if (section !== 'walkthrough') setPrevious(section) }, [section])
  useEffect(() => {
    onProposalChange(Object.keys(drafts).length > 0 && workspace.role !== 'viewer')
    return () => onProposalChange(false)
  }, [drafts, onProposalChange, workspace.role])
  // An inspection uses the viewer's local layout switcher. Never mark the
  // owner's project dirty or change the shared layout when following a link.
  const [inspection, setInspection] = useState(() => inspectPlacement(snapshot, window.location.hash))
  const readOnly = locked || !!inspection
  const [selectedId, selectId] = useState<string | null>(inspection?.fixtureId ?? null)
  const storage = useStorageControl()
  const [preview, setPreview] = useState<{ source: ProjectSnapshot; scene: EditorSnapshot } | null>(null)
  const [detail, setDetail] = useState(!!inspection)
  const [roomView, setRoomView] = useState(false)
  const setSelectedId = useCallback((id: string | null) => {
    selectId(id)
    setPreview(null)
    setRoomView(false)
    setDetail(false)
  }, [])
  const { t: assetText } = useTranslation('assets')
  const [mode, setMode] = useState<'3d' | 'top'>('3d')
  const [snap, setSnap] = useState(0)
  const [fullWalls, setFullWalls] = useState(false)
  const [studio, setStudio] = useState(true)
  const [showLight, setShowLight] = useState(false)
  const [showItem, setShowItem] = useState(false)
  useEffect(() => {
    if (section === 'editor') { setShowLight(false); setShowItem(false) }
  }, [section])

  const [error, setError] = useState('')
  const [history, setHistory] = useState<History>({ past: [], future: [] })
  const [appliedLayout, setAppliedLayout] = useState<string>()
  useEffect(() => {
    if (!appliedLayout) return
    const id = window.setTimeout(() => setAppliedLayout(undefined), 4500)
    return () => window.clearTimeout(id)
  }, [appliedLayout])
  const [viewSelection, setViewSelection] = useState<{ architectureId: string; layoutId?: string } | null>(inspection)
  const expected = useRef(snapshot)
  useEffect(() => {
    const navigate = () => {
      const hash = window.location.hash
      if (surveyDraft) return

      const next = inspectPlacement(snapshot, hash)
      if (!next && !inspection) return
      setInspection(next)
      setPreview(null)
      setRoomView(false)
      setViewSelection(next)
      selectId(next?.fixtureId ?? null)
      setDetail(!!next)
      if (next) { setMode('3d'); setFullWalls(false) }
    }
    window.addEventListener('hashchange', navigate)
    window.addEventListener('popstate', navigate)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('popstate', navigate)
    }
  }, [snapshot, inspection, surveyDraft])
  useEffect(() => {
    // Server reloads/imports establish a new undo boundary; our own controlled
    // edits retain their history. Saving never replays a stale local timeline.
    if (expected.current !== snapshot) {
      setAppliedLayout(undefined)
      setHistory({ past: [], future: [] })
      setPreview(null)
      // Other editors can add a layout while this drawer is open. Keep the
      // local inspection only if the saved link still identifies this object.
      const current = inspection && inspectPlacement(snapshot, window.location.hash)
      if (!inspection || !current || current.architectureId !== inspection.architectureId
        || current.layoutId !== inspection.layoutId || current.fixtureId !== inspection.fixtureId) {
        setViewSelection(null)
        setInspection(null)
        if (inspection) setSelectedId(null)
      }
    }
    expected.current = snapshot
  }, [snapshot, inspection, setSelectedId])
  const savedScene = useMemo(() => {
    const current = ensureEditor(snapshot)
    if (!readOnly || !viewSelection) return current
    try {
      const variant = selectArchitecture(current, viewSelection.architectureId)
      return viewSelection.layoutId ? selectLayout(variant, viewSelection.layoutId) : variant
    } catch { return current }
  }, [snapshot, readOnly, viewSelection])
  const scene = inspection && preview?.source === savedScene ? preview.scene : savedScene
  const architecture = getActiveArchitecture(scene), layout = getActiveLayout(scene)
  useEffect(() => {
    if (trialSelection?.layoutId === layout.id) setSelectedId(trialSelection.fixtureId)
  }, [trialSelection, layout.id, setSelectedId])
  const walkContext = useMemo<WalkFoundationContext | undefined>(() => {
    const candidate = foundationModels?.dwelling?.candidate
    if (!foundationModels?.activeLevelId || candidate?.target !== 'dwelling' || !foundationModels.levels.length) return undefined
    return { activeLevelId: foundationModels.activeLevelId, connections: candidate.connections, levels: foundationModels.levels.map(level => ({ ...level,
      elevation: candidate.levels.find(source => source.levelId === level.id)?.elevation ?? level.scene.placement.floorElevation,
      scene: level.id === foundationModels.activeLevelId ? scene : level.scene,
    })) }
  }, [foundationModels, scene])
  useEffect(() => { previewName(layout.name) }, [previewName, layout.name])
  const draftKey = JSON.stringify([architecture.id, layout.id])
  function onDraft(value?: RenovationDraft) {
    setDrafts(current => {
      const next = { ...current }
      if (value) next[draftKey] = value
      else delete next[draftKey]
      return next
    })
  }
  const stairs = useMemo(() => walkContext?.connections.filter(connection => connection.fromLevelId === walkContext.activeLevelId || connection.toLevelId === walkContext.activeLevelId).flatMap(connection => connection.geometry ? [{ geometry: connection.geometry, yOffset: -(walkContext.levels.find(level => level.id === walkContext.activeLevelId)?.elevation ?? 0) }] : []), [walkContext])
  const selected = scene.fixtures.find(fixture => fixture.id === selectedId)
  const selectedAsset = scene.assets.find(asset => asset.id === selected?.assetId)
  const selectedSize = useMemo(() => selected && selectedAsset && fixtureDimensions(selected, selectedAsset.dimensions), [selected, selectedAsset])
  const precision = selectedSize?.some(metres => Math.round(metres * 1000) % 10 !== 0) ? 1 : 0
  const mirror = useMemo(() => selected && mirrorMount(scene, selected), [scene, selected])
  const bakedRoll = mirror?.bakedRoll ?? 0
  // Open a linked furniture trial at the item, keeping ordinary editing at room scale.
  const linkedFurniture = inspection?.layoutId === layout.id && inspection.fixtureId === selected?.id
  const hasStorage = storage.kind !== null
  const drop = selected && selectedAsset && pendantDrop(selectedAsset, selected)
  const tiltedPendant = !!(drop && (selected?.pitch || selected?.roll))
  const steps = drop && !tiltedPendant && pendantSteps(drop)
  const lamp = selected?.light
  const lampOn = lamp?.enabled && lamp.lumens > 0
  const floorLamp = isRiceLamp(selectedAsset)
  const rug = isMonsteraRug(selectedAsset, selected)
  const canFocus = (!!mirror || !!drop || floorLamp || ((rug || hasStorage || linkedFurniture) && !fullWalls)) && mode === '3d'

  const position3d = selected?.position, yaw = selected?.rotation
  const focus = useMemo<EditorSceneProps['focus']>(() => canFocus && detail && selectedId && position3d && yaw !== undefined && selectedSize
    ? { id: selectedId, position: position3d, rotation: yaw, dimensions: selectedSize, roomView,
      detail: rug ? 'rug' : drop ? 'pendant' : floorLamp ? 'floor-lamp' : mirror ? 'mirror' : storage.kind === 'lift' ? 'storage' : storage.kind ?? 'furniture' }
    : undefined, [canFocus, detail, selectedId, position3d, yaw, selectedSize, mirror, storage.kind, drop, roomView, floorLamp, rug])
  const lampView = focus?.detail === 'pendant' || focus?.detail === 'floor-lamp'
  const interiorView = lampView || focus?.detail === 'mirror'
  const selectedMovable = selected ? isFixtureMovable(selected, selectedAsset) : false
  const placementRoom = scene.apartment.rooms.find(item => item.id === room) ?? scene.apartment.rooms[0]
  const center = polygonCentroid(placementRoom.polygon)

  function apply(change: (current: ProjectSnapshot) => ProjectSnapshot): boolean {
    if (readOnly) return false
    try {
      const next = change(scene)
      if (JSON.stringify(next) === JSON.stringify(snapshot)) return true
      expected.current = next
      setHistory(previous => ({ past: [...previous.past.slice(-49), snapshot], future: [] }))
      setError(''); onChange(next)
      return true
    } catch (error) {
      setError(error instanceof Error && /Partition crosses (different floor regions|a stair opening)/.test(error.message) ? c.partitionRegionError : c.error)
      return false
    }
  }
  function travel(direction: 'past' | 'future') {
    if (readOnly || surveyDraft) return
    const source = history[direction], next = source.at(-1)
    if (!next) return
    expected.current = next
    setHistory(direction === 'past'
      ? { past: source.slice(0, -1), future: [...history.future, snapshot] }
      : { past: [...history.past, snapshot], future: source.slice(0, -1) })
    setError(''); onChange(next)
  }
  function switchVariant(id: string) {
    if (readOnly) setViewSelection({ architectureId: id })
    else apply(current => selectArchitecture(current, id))
    setSelectedId(null)
  }
  function switchLayout(id: string) {
    if (readOnly) setViewSelection({ architectureId: architecture.id, layoutId: id })
    else apply(current => selectLayout(current, id))
    setSelectedId(null)
  }

  function position(axis: number, value: number) {
    if (!selected || !selectedMovable) return
    const next = [...selected.position] as Fixture['position']; next[axis] = value
    apply(current => updateFixture(current, selected.id, { position: next }))
  }
  function duplicateObject() {
    if (!selected || !selectedMovable) return
    const id = crypto.randomUUID()
    if (apply(current => duplicateFixture(current, selected.id, id))) setSelectedId(id)
  }
  function changeLamp(change: (current: ProjectSnapshot) => EditorSnapshot) {
    if (!drop && !floorLamp) return
    if (!inspection) { apply(change); return }
    // Inspection edits stay local and disappear when leaving the preview.
    try {
      setPreview({ source: savedScene, scene: change(scene) })
      setError('')
    } catch { setError(c.error) }
  }
  function adjustDrop(delta: number) {
    if (!selected || !drop || !selectedMovable) return
    const [x, y, z] = selected.position
    changeLamp(current => updateFixture(current, selected.id, { position: [x, y - delta, z] }))
  }
  function changeMount() {
    if (!selected || !mirror || !inspection) return
    // An inspection can compare both orientations without editing the saved layout.
    try {
      setPreview(scene === savedScene ? { source: savedScene, scene: rehangMirror(scene, selected.id) } : null)
      setError('')
    } catch { setError(c.error) }
  }
  function removeObject() { if (selected && selectedMovable && apply(current => removeFixture(current, selected.id))) setSelectedId(null) }
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    const target = event.target as HTMLElement
    if (readOnly || event.defaultPrevented || target.closest('input, textarea, select, [contenteditable="true"]')) return
    const command = event.ctrlKey || event.metaKey
    if (command && event.key.toLowerCase() === 'z') { event.preventDefault(); travel(event.shiftKey ? 'future' : 'past'); return }
    if (target.closest('button')) return
    if (!selected || !selectedMovable || command || event.altKey) return
    if (event.key.toLowerCase() === 'r') { event.preventDefault(); apply(current => rotateFixture(current, selected.id, Math.PI / 2)); return }
    if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeObject(); return }
    const axis = event.key === 'ArrowLeft' || event.key === 'ArrowRight' ? 0 : event.key === 'ArrowUp' || event.key === 'ArrowDown' ? 2 : null
    if (axis !== null) { event.preventDefault(); position(axis, selected.position[axis] + (event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1) * (snap || .05) * (event.shiftKey ? 10 : 1)) }
  }
  function partition(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget), number = (key: string) => units.toMeters(Number(data.get(key)))
    apply(current => addPartition(current, { id: `partition-${crypto.randomUUID()}`, from: [number('fromX'), number('fromZ')], to: [number('toX'), number('toZ')], height: number('height'), thickness: number('thickness') }))
  }
  if (section === 'planning') return null
  const layoutDialog = workspace.layouts && <LayoutList scene={scene} readOnly={readOnly || surveyDraft} close={() => workspace.showLayouts(false)}
    save={workspace.save} switchVariant={switchVariant} switchLayout={switchLayout} apply={change => {
      if (!apply(change)) return false
      setSelectedId(null)
      return true
    }} />
  function planModel(assetId: string, name: string, roomId: string) {
    const model = { assetId, levelId: foundationModels?.activeLevelId ?? null }
    const label = scene.apartment.rooms.find(item => item.id === roomId)?.name.slice(0, 80) ?? ''
    const existing = planning.items.find(row => row.model?.assetId === assetId &&
      row.model.levelId === model.levelId && row.room === label)
    return workspace.addToBudget?.([{
      id: existing?.id ?? crypto.randomUUID(), name: name.slice(0, 120), room: label, category: 'furniture',
      status: 'wish', quantityMillis: 1000, unit: 'each', unitCents: null, spentCents: null, supplier: '', link: '', notes: '', model,
    }]) ?? false
  }
  if (section === 'library') return <>
    <StudioLibrary {...catalog} scene={scene} readOnly={readOnly} roomId={room} workspace={workspace}
      onPlan={workspace.addToBudget ? planModel : undefined} onPlace={(assetId, roomId) => {
        const id = crypto.randomUUID()
        if (!apply(current => addFixture(current, assetId, id, roomId))) return false
        setRoom(roomId)
        setSelectedId(id)
        setShowItem(true)
        go('editor')
        return true
      }} />
    {layoutDialog}
  </>
  if (section === 'projects') return <>
    <ProjectOverview workspace={workspace} scene={scene}>
      <EditorScene scene={scene} selectedId={null} onSelect={() => {}} onMove={() => {}} mode="3d" editable={false}
        snap={0} projectId={catalog.projectId} stairs={stairs} lighting="studio" cutaway cover />
    </ProjectOverview>
    {layoutDialog}
  </>
  const feedback = error ? <div className="toast design-feedback error" role="alert">{error}</div>
    : layout.id === appliedLayout && !readOnly ? <div className="toast design-feedback" role="status">{layout.name} · {renovationCopy[locale].applied}</div> : null
  if (section === 'walkthrough' || section === 'renovations') {
    const labels = surveyCopy(locale)
    const roomDetails = Object.fromEntries(scene.editor.architectures.flatMap(arch => arch.survey
      ? [[arch.id, roomReadings(arch.survey, units.formatDimensions, labels.pending, labels.bathAisle)]] : []))
    if (section === 'walkthrough') return <Walkthrough memory={visit} snapshot={scene} context={walkContext} roomDetails={roomDetails}
      onClose={() => go(previous === 'walkthrough' ? 'editor' : previous)} />
    return <>
      <RenovationTour key={draftKey} snapshot={scene} roomDetails={roomDetails} onClose={() => go('editor')}
        startRoom={reviewRoom} onRoom={setReviewRoom} draft={drafts[draftKey]} onDraft={onDraft} plan={planning} onPlan={readOnly ? undefined : workspace.addToBudget}
        onApply={readOnly || surveyDraft ? undefined : proposal => {
          const id = 'layout-' + crypto.randomUUID()
          if (!apply(current => applyRenovation(current, id, renovationCopy[locale].layout, proposal))) return false
          onDraft()
          setSelectedId(null)
          setRoom(null)
          setAppliedLayout(id)
          go('editor')
          return true
        }} />
      {layoutDialog}
    </>
  }
  if (section.startsWith('info')) return <>
    <Dossier key={architecture.id} workspace={workspace} scene={scene} readOnly={readOnly} building={building} energy={energy}
      surveyDraft={surveyDraft} onSurveyDraft={onSurveyDraft} apply={apply}
      onSurvey={next => {
        const applied = apply(() => next)
        if (applied) { setSelectedId(null); visit.current = null }
        return applied
      }}
      viewSun={() => { setSelectedId(null); setStudio(false); setMode('3d'); setShowLight(true); go('editor') }}
      viewRoom={id => { setRoom(id); setSelectedId(null); setMode('3d'); setShowMeasurements(true); go('editor') }} />
    {layoutDialog}{error && feedback}
  </>
  const bedPreview = focus?.detail === 'drawers'
  const drawerPreview = focus?.detail === 'drawer' || bedPreview
  const storageButton = hasStorage && <button className={button} type="button" onClick={storage.toggle}>{assetText(storage.label)}</button>
  const d = designCopy[locale]
  const modes = selected && !inspection ? couchieOptions(scene, selected) : []
  const placed = <div className="native-ui"><label className={label}>{c.objects} ({scene.fixtures.length})<select className={input} value={selected?.id ?? ''} onChange={event => setSelectedId(event.target.value || null)}><option value="">—</option>{scene.fixtures.map(fixture => <option key={fixture.id} value={fixture.id}>{fixture.label} · {isFixtureMovable(fixture, scene.assets.find(asset => asset.id === fixture.assetId)) ? c.movable : c.fixed} · {fixture.id.slice(-6)}</option>)}</select></label></div>
  const inspector = <div className="stack itemControls">
        {inspection && <h3 className={heading}>{layout.name}</h3>}
        {selected ? <div className="stack" aria-label={c.selected}>
          {selectedSize && <div className="itemDimensions"><h3>{units.formatDimensions(selectedSize, precision)}</h3>
            <small>{d.dimensions}</small></div>}
          {modes.length > 1 && <>
            <h3>{d.sofa}</h3>
            <div className="sofamodes" role="group" aria-label={d.sofa}>
              {modes.map(({ mode, asset }) => <Button key={asset.id} active={asset.id === selected.assetId}
                disabled={readOnly} onClick={() => apply(current => configureCouchie(current, selected.id, asset.id))}>
                <Thumbnail asset={asset} />{assetText(`edit.modes.${mode}`)}
              </Button>)}
            </div>
          </>}
          {drop && steps && selectedMovable && <div className="native-ui tw:grid tw:gap-2">
            <div className="tw:flex tw:items-center tw:justify-between tw:gap-2 tw:text-xs">
              <span>{c.pendantDrop}</span><strong aria-live="polite">{units.formatDimensions([drop], units.system === 'metric' ? precision : 1)}</strong>
            </div>
            <div className="tw:grid tw:grid-cols-2 tw:gap-2" role="group" aria-label={c.pendantDrop}>
              <button type="button" className={button} disabled={readOnly && !inspection || !steps.shorter}
                onClick={() => adjustDrop(-steps.shorter)}>− {units.formatDimensions([steps.shorter || dropStep], units.system === 'metric' ? precision : 1)}</button>
              <button type="button" className={button} disabled={readOnly && !inspection || !steps.longer}
                onClick={() => adjustDrop(steps.longer)}>+ {units.formatDimensions([steps.longer || dropStep], units.system === 'metric' ? precision : 1)}</button>
            </div>
          </div>}
          {(floorLamp || (drop && selectedMovable)) && lamp && (scene.customization?.lighting.artificialEnabled === false
            ? <span className={muted}>{c.lampsDisabled}</span>
            : <button className="btn outline" type="button" disabled={readOnly && !inspection}
                onClick={() => changeLamp(current => setFixtureLight(current, selected.id,
                  lampOn ? { ...lamp, enabled: false } : enabledFixtureLight(lamp, selectedAsset?.light)))}>
                {lampOn ? c.lampOff : c.lampOn}
              </button>)}
          {(hasStorage || (mirror && inspection) || canFocus) && <div className="native-ui tw:flex tw:flex-wrap tw:gap-2">
            {lampView && <button className={button} type="button" onClick={() => setRoomView(value => !value)}>
              {roomView ? c.lampDetail : c.roomView}
            </button>}
            {mirror && inspection && <button className={button} type="button" onClick={changeMount}>
              {c.previewMirror[mirror.target]}
            </button>}
            {storageButton}
            {canFocus && <button className={button} type="button" onClick={() => setDetail(value => !value)}>
              {assetText(detail ? 'library.overview' : 'library.closeUp')}
            </button>}
          </div>}
          {!inspection && <>
          {!selectedMovable && <small>{c.fixedHint}</small>}
          <h3>{d.position}</h3>
          <div className="native-ui xyz">{[c.x, c.y, c.z].map((name, axis) => <NumberField key={`${selected.id}-${axis}`} name={name} length value={selected.position[axis]} disabled={readOnly || !selectedMovable || (axis === 1 && tiltedPendant)} minimum={axis === 1 ? scene.geometry.floor.elevation : undefined} onChange={value => position(axis, value)} />)}<NumberField key={`${selected.id}-rotation`} name={c.rotation} value={selected.rotation * 180 / Math.PI} disabled={readOnly || !selectedMovable} minimum={-360} maximum={360} step={15} onChange={rotation => { apply(current => updateFixture(current, selected.id, { rotation: rotation * Math.PI / 180 })) }} /></div>
          <div className="bar itemActions">
            <Button icon="rotate" label={c.rotate} disabled={readOnly || !selectedMovable}
              onClick={() => apply(current => rotateFixture(current, selected.id, Math.PI / 2))}>{d.turn}</Button>
            <Button icon="copy" label={c.duplicate} disabled={readOnly || !selectedMovable} onClick={duplicateObject}>{d.duplicate}</Button>
            <Button icon="trash" label={c.remove} disabled={readOnly || !selectedMovable} onClick={removeObject} />
          </div>
          {selectedMovable && <details className="native-ui placement-orientation">
            <summary>{assetText('edit.orientation')}</summary>
            <OrientationControls key={selected.id} placement disabled={readOnly}
              value={[selected.pitch ?? 0, selected.rotation, withinTurn((selected.roll ?? 0) + bakedRoll)]}
              onChange={([pitch, , roll]) => apply(current => orientFixture(current, selected.id, pitch, withinTurn(roll - bakedRoll)))} />
          </details>}
          </>}
        </div> : <p className={`${muted} tw:m-0`}>{c.empty}</p>}
    {selected && !inspection && <>
      {!readOnly && workspace.addToBudget && <Button icon="table" className="primary" onClick={() => {
        if (!planModel(selected.assetId, selected.label, selected.roomId)) setError(renovationCopy[locale].invalid)
      }}>{d.planning}</Button>}
      {onPlan && !readOnly && <Button className="outline" icon="swap" disabled={surveyDraft} onClick={() => onPlan(selected.id)}>
        {c.planChange}
      </Button>}
      {placed}
      <details className="native-ui extra-options"><summary>{d.light}</summary>
        <CustomizationPanel section="light" scene={scene} readOnly={readOnly} selectedFixtureId={selected.id} onApply={apply} />
      </details>
    </>}
    {inspection && placed}
  </div>
  const partitions = <>
    <label className={label}>{c.room}<select className={input} value={placementRoom.id} onChange={event => setRoom(event.target.value)}>
      {scene.apartment.rooms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <details open className="tw:border-0 tw:border-t tw:border-solid tw:border-[var(--settings-border)] tw:p-4"><summary className="tw:cursor-pointer tw:text-sm tw:font-medium">{c.partition} <span className={muted}>· {architecture.partitionWallIds.length}</span></summary><p className={muted}>{c.partitionHint}</p>
      <form onSubmit={partition} className="partition-form tw:grid tw:gap-3">
        {([{ key: 'fromX', title: c.fromX, value: center[0] - .75 }, { key: 'fromZ', title: c.fromZ, value: center[1] }, { key: 'toX', title: c.toX, value: center[0] + .75 }, { key: 'toZ', title: c.toZ, value: center[1] }, { key: 'height', title: c.height, value: Math.min(2.4, scene.geometry.ceiling.elevation) }, { key: 'thickness', title: c.thickness, value: .1 }]).map(field => <label className={label} key={`${placementRoom.id}-${field.key}`}>{field.title.replace('(m)', `(${units.lengthUnit})`)}<LengthInput className={input} name={field.key} defaultMeters={field.value} required minMeters={field.key === 'height' ? .2 : field.key === 'thickness' ? .05 : -1000} maxMeters={field.key === 'height' ? scene.geometry.ceiling.elevation : field.key === 'thickness' ? .5 : 1000} disabled={readOnly} /></label>)}
        <button className={`${button} tw:self-end`} disabled={readOnly}>+ {c.addPartition}</button>
      </form>
      {!!architecture.partitionWallIds.length && <ul className="tw:mb-0 tw:grid tw:list-none tw:gap-2 tw:pl-0" aria-label={c.partitions}>{architecture.partitionWallIds.map((id, index) => <li key={id} className="tw:flex tw:items-center tw:justify-between tw:gap-3 tw:text-xs"><span>{c.partition} {index + 1}</span><button className={button} disabled={readOnly} onClick={() => { apply(current => removePartition(current, id)) }}>{c.removePartition} {index + 1}</button></li>)}</ul>}
    </details>
  </>
  return <>
    <DesignCanvas key={inspection ? 'inspection' : 'design'} {...catalog} workspace={workspace} scene={scene} selected={selected} select={setSelectedId}
      readOnly={readOnly} inspection={!!inspection} detail={detail} clearDetail={() => setDetail(false)}
      mode={mode} setMode={setMode} studio={studio} setStudio={setStudio} fullWalls={fullWalls} setFullWalls={setFullWalls}
      snap={snap} setSnap={setSnap} storage={storage} apply={apply} duplicate={duplicateObject}
      undo={readOnly || !history.past.length ? undefined : () => travel('past')}
      redo={readOnly || !history.future.length ? undefined : () => travel('future')}
      roomId={room} setRoom={setRoom} remodel={id => { setReviewRoom(id); go('renovations') }}
      showLight={showLight} showItem={showItem} initialMeasurements={showMeasurements} onMeasurements={setShowMeasurements}
      inspector={inspector} partitions={partitions} onKeyDown={keyDown}
      quickTools={<>
          {drawerPreview && <div className="native-ui detail-controls">
            {bedPreview && <select className={`${input} tw:w-auto!`} aria-label={assetText('library.bedView')}
              value={storage.bedLayer} onChange={event => storage.setBedLayer(event.target.value as BedLayer)}>
              <option value="dressed">{assetText('library.dressedBed')}</option>
              <option value="mattress">{assetText('library.mattress')}</option>
              <option value="slats">{assetText('library.slats')}</option>
            </select>}
            {storageButton}
          </div>}
      </>}
      renderScene={(tools, choose) =>
          <EditorScene scene={scene} lighting={studio ? 'studio' : 'scene'} stairs={stairs}
            selectedId={selected?.id ?? null} onSelect={choose} tools={tools} focus={focus}
            storage={bedPreview ? { ...storage.control, bedLayer: storage.bedLayer } : storage.control}
            onMove={(id, next) => { apply(current => updateFixture(current, id, { position: next })) }}
            mode={mode} cutaway={!fullWalls && !interiorView} editable={!readOnly && !tools.locked} snap={snap} projectId={snapshot.project.id} />
      } />
    {layoutDialog}{feedback}
  </>
}
