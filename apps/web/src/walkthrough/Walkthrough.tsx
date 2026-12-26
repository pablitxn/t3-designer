import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ComponentProps, type RefObject } from 'react'
import { Canvas, useFrame, type RootState } from '@react-three/fiber'
import { useTranslation } from 'react-i18next'
import { PCFShadowMap, PerspectiveCamera, PointLight } from 'three'
import { polygonArea } from '@t3-designer/geometry'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../i18n/useLocale'
import { walkthroughPreferences } from '../lib/view-preferences'
import { useUnits } from '../lib/useUnits'
import { roomLabel } from '../i18n/workspace-labels'
import { WebGLGuard } from '../components/WebGLGuard'
import { PrepareShaders } from '../components/PrepareShaders'
import { DemoMirror } from '../components/DemoMirror'
import { DemoLampButton } from '../components/DemoLampButton'
import { useDemoLamp } from '../lib/demo-lamp'
import { ViewerIcon, ViewerPanel } from '../components/ViewerPanel'
import { getSolarPosition, resolveLocalDateTime } from '@t3-designer/scene-model/solar'
import { fittedT3 } from '../lib/fixture-sizing'
import { demoServiceView, withShowerStep } from './demo-service-view'
import { demoLampLabel, walkCopy } from './copy'
import { aimsAtDemoSwitch, withDemoPendant } from './demo-switches'
import { captureWalkPointer, type WalkRouteEnd } from './walk-motion'
import { buildWalkWorld, canSetWalkDoorOpenness, findWalkDoorTarget, findWalkSpawn, initialWalkDoorStates, frameWalkRoom, withWalkDoorStates, type WalkWorld, type WalkFoundationContext } from './navigation'
import { WalkController, type WalkInput, type WalkPose } from './WalkController'
import { WalkthroughWorld } from './WalkthroughWorld'
import { selectArchitecture, selectLayout } from '../editor/model'
import { editorCopy } from '../editor/copy'
import { planWalkRoute, type WalkDestination, type WalkWaypoint } from './route'
import { WalkIcon } from './WalkIcon'
import { RoomPicker, WalkMap } from './WalkMap'
import './walkthrough.css'

const emptyInput = (): WalkInput => ({ forward: 0, right: 0, turn: 0, lookX: 0, lookY: 0, fast: false, crouch: false, jump: false, interact: false })
const clockValue = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

function CameraSettings({ fov, torch }: { fov: number; torch: boolean }) {
  const light = useRef<PointLight>(null)
  useFrame(({ camera }) => {
    if (camera instanceof PerspectiveCamera && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    if (torch) light.current?.position.copy(camera.position)
  })
  return <pointLight ref={light} visible={torch} intensity={7} distance={8} decay={2} color="#fff3df" />
}

// The minimap tracks pose at 10 Hz. Those DOM updates must not reconfigure
// the renderer or reconcile the separate R3F root during a walk.
type WalkCanvasProps = ComponentProps<typeof WalkthroughWorld> & ComponentProps<typeof WalkController> & {
  fov: number; torch: boolean; title: string; onCreated: (state: RootState) => void
}
const WalkCanvas = memo(function WalkCanvas({
  fov, torch, title, onCreated, snapshot, sun, artificialLights, doorStates, context, reference, ...controller
}: WalkCanvasProps) {
  const destination = controller.route?.at(-1)
  const mirror = (reference || fittedT3(snapshot.apartment)) && snapshot.fixtures.find(item => item.id === 'b-mirror')
  return <Canvas frameloop="demand" shadows={{ type: PCFShadowMap }} dpr={[1, 1.5]} camera={{ fov, near: .04, far: 600 }} fallback={title} onCreated={onCreated}>
    {reference && <PrepareShaders />}
    <WalkthroughWorld snapshot={snapshot} sun={sun} artificialLights={artificialLights} doorStates={doorStates} context={context} reference={reference} />
    <WalkController {...controller} />
    {/* Read the updated camera even on a single frame after a room change. */}
    {mirror && <DemoMirror fixture={mirror} />}
    {destination && <mesh position={[destination.x, controller.collisionWorld.floorElevation + destination.feetOffset + .022, destination.z]}
      rotation={[-Math.PI / 2, 0, 0]} userData={{ ignoreFloorPick: true }}>
      <ringGeometry args={[.114, .14, 48]} /><meshBasicMaterial color="#eefff1" transparent opacity={.95} toneMapped={false} />
    </mesh>}
    <CameraSettings fov={fov} torch={torch} />
  </Canvas>
})

function HoldButton({ label, children, field, value, input }: { label: string; children: React.ReactNode; field: 'forward' | 'right' | 'turn'; value: number; input: RefObject<WalkInput> }) {
  const press = () => { input.current[field] = value; input.current.requestFrame?.() }
  const release = () => { input.current[field] = 0; input.current.requestFrame?.() }
  return <button type="button" aria-label={label} title={label} onPointerDown={event => {
    event.preventDefault()
    if (captureWalkPointer(event.currentTarget, event.pointerId)) press()
  }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
    onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); press() } }}
    onKeyUp={release} onBlur={release}>{children}</button>
}

export type WalkMemory = { projectId: string; levelId?: string; pose: WalkPose }
type Panel = 'rooms' | 'light' | 'help' | 'settings'
type Guide = { world: WalkWorld; steps: WalkWaypoint[]; line: WalkWaypoint[]; roomId?: string }

/** All comparisons and door positions are local to this visit. */
export function Walkthrough({ snapshot: source, onClose, initialMoment, reference = false, context: levels, memory, roomDetails }: {
  snapshot: ProjectSnapshot; onClose: () => void; initialMoment?: { date: string; minutes: number }; reference?: boolean
  context?: WalkFoundationContext; memory?: RefObject<WalkMemory | null>
  roomDetails?: Record<string, Record<string, string>>
}) {
  const [preview, setPreview] = useState<{ source: ProjectSnapshot; scene: ProjectSnapshot }>()
  const snapshot = preview?.source === source ? preview.scene : source
  const context = useMemo(() => levels && snapshot !== source ? {
    ...levels, levels: levels.levels.map(level => level.id === levels.activeLevelId ? { ...level, scene: snapshot } : level),
  } : levels, [levels, snapshot, source])
  const [initialPose] = useState(() => {
    const saved = memory?.current
    return saved && saved.projectId === snapshot.project.id && saved.levelId === context?.activeLevelId ? saved.pose : null
  })
  const { locale } = useLocale()
  const settingsId = useId()
  const { formatLength } = useUnits(), c = walkCopy[locale]
  const { t } = useTranslation('workspace')
  const roomName = (room: ProjectSnapshot['apartment']['rooms'][number]) => reference || fittedT3(snapshot.apartment) ? roomLabel(t, room.id) : room.name
  const root = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement | null>(null)
  const input = useRef<WalkInput>(emptyInput())
  function requestAction(action: 'jump' | 'interact') {
    input.current[action] = true
    input.current.requestFrame?.()
  }
  const initialDoors = useMemo(() => {
    const doors = initialWalkDoorStates(snapshot, context)
    // Keep the entry hall clear beside the outward-opening WC leaf.
    if (reference || (fittedT3(snapshot.apartment) && !snapshot.customization?.doors['main-entry'])) doors['main-entry'] = 0
    return doors
  }, [snapshot, context, reference])
  const [visitDoors, setVisitDoors] = useState(() => ({ initialDoors, entry: initialDoors, values: initialDoors }))
  const doorStates = useMemo(() => {
    if (visitDoors.initialDoors === initialDoors) return visitDoors.values
    // Keep an opened door through furniture edits. The design wins when its saved opening changes.
    return Object.fromEntries(Object.entries(initialDoors).map(([id, start]) =>
      [id, visitDoors.initialDoors[id] === start ? visitDoors.values[id] : start]))
  }, [visitDoors, initialDoors])
  // Freeze the entry point between design edits. A retained open leaf may
  // occupy a different spot from the door in the original snapshot.
  const [reset, setReset] = useState(0)
  const entryDoors = visitDoors.initialDoors === initialDoors ? visitDoors.entry : doorStates
  const initialWorld = useMemo(() => {
    const world = buildWalkWorld(snapshot, entryDoors, context)
    if (fittedT3(snapshot.apartment)) return withShowerStep(world, snapshot.fixtures)
    return reference ? withDemoPendant(withShowerStep(world, snapshot.fixtures)) : world
  }, [snapshot, entryDoors, context, reference])
  const world = useMemo(() => withWalkDoorStates(initialWorld, doorStates), [initialWorld, doorStates])
  const [roomId, setRoomId] = useState(() => {
    if (initialPose) return ''
    if (fittedT3(snapshot.apartment) && findWalkSpawn(initialWorld, 'living')) return 'living'
    if (!reference) return ''
    // Open the demo on its largest navigable room. Private homes retain their entrance.
    const rooms = [...initialWorld.rooms].sort((a, b) => polygonArea(b.polygon) - polygonArea(a.polygon))
    return rooms.find(room => findWalkSpawn(initialWorld, room.id))?.id ?? ''
  })
  const savedView = walkthroughPreferences.useValue()
  const [localEyeHeight, setLocalEyeHeight] = useState(1.65)
  const [localSensitivity, setLocalSensitivity] = useState(1)
  // Three uses vertical degrees. A wide viewport otherwise exaggerates depth
  // in the demo. Retain the visitor's adjustment through changes of orientation.
  const [defaultFov] = useState(() => (reference || fittedT3(snapshot.apartment)) && window.matchMedia('(orientation: landscape)').matches ? 60 : 70)
  const [localFov, setLocalFov] = useState(defaultFov)
  const eyeHeight = reference ? savedView.eyeHeight : localEyeHeight
  const sensitivity = reference ? savedView.sensitivity : localSensitivity
  const fov = reference ? savedView.fov ?? defaultFov : localFov
  // Once a visit begins, changing eye height must animate in place, not search
  // for a new spawn in the initial door configuration and teleport the visitor.
  const [spawnHeight, setSpawnHeight] = useState(eyeHeight)
  const spawn = useMemo(() => {
    const room = initialWorld.rooms.find(room => room.id === roomId)
    const start = findWalkSpawn(initialWorld, room?.id, spawnHeight)
    if (!room || !start || room.levelId !== initialWorld.activeLevelId) return start
    const serviceView = (reference || fittedT3(snapshot.apartment)) && demoServiceView(initialWorld, room.id, spawnHeight, fittedT3(snapshot.apartment))
    if (serviceView) return serviceView
    const view = frameWalkRoom(initialWorld, room, snapshot, spawnHeight, start)
    // Keep the balcony, floor and suspended shade in the opening view.
    return (reference || fittedT3(snapshot.apartment)) && room.id === 'living' ? { ...view, pitch: -.045 } : view
  }, [snapshot, initialWorld, roomId, spawnHeight, reference])
  const [active, setActive] = useState(false), [entered, setEntered] = useState(false)
  const [ready, setReady] = useState(false), [pose, setPose] = useState<WalkPose | null>(null)
  const onCreated = useCallback(({ gl, invalidate }: RootState) => {
    input.current.requestFrame = invalidate
    canvas.current = gl.domElement
    gl.domElement.tabIndex = 0
    setReady(true)
  }, [])
  useEffect(() => {
    if (ready) canvas.current?.setAttribute('aria-label', c.title)
  }, [ready, c.title])
  const [guide, setGuide] = useState<Guide | null>(null)
  const route = guide?.world === world ? guide : null
  const destinationRoom = world.rooms.find(room => room.id === route?.roomId)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [lightOverride, setLightOverride] = useState<boolean>()
  const [lampOn, setLampOn] = useDemoLamp()
  const artificialLights = reference ? lampOn : lightOverride ?? (snapshot.customization?.lighting.artificialEnabled !== false)
  const setArtificialLights = reference ? setLampOn : setLightOverride
  const [torch, setTorch] = useState(false)
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const [screenControls, setScreenControls] = useState(coarse)
  const [fullscreen, setFullscreen] = useState(false), [message, setMessage] = useState('')
  const [mouseCaptured, setMouseCaptured] = useState(false)
  const [visitMoment, setMoment] = useState<{ date: string; minutes: number }>()
  const moment = visitMoment ?? initialMoment ?? { date: snapshot.solar.date, minutes: snapshot.solar.selected.minutes }
  const solar = useMemo(() => {
    try {
      const resolution = resolveLocalDateTime(moment.date, moment.minutes, snapshot.site.timeZone)
      return { resolution, sun: resolution.instants[0] ? getSolarPosition(resolution.instants[0], snapshot.site.latitude, snapshot.site.longitude) : snapshot.solar.selected }
    } catch { return { resolution: null, sun: snapshot.solar.selected } }
  }, [moment.date, moment.minutes, snapshot.site, snapshot.solar.selected])
  const validMoment = !!solar.resolution?.instants.length
  const architecture = snapshot.editor?.architectures.find(item => item.id === snapshot.editor?.activeArchitectureId)
  const layout = architecture?.layouts.find(item => item.id === architecture.activeLayoutId)
  const currentRoom = world.rooms.find(room => room.id === pose?.roomId)
  const currentLevel = context?.levels.find(level => level.id === (pose?.levelId ?? context.activeLevelId))
  const switchTarget = reference && active && pose && aimsAtDemoSwitch(world, pose)
  const interaction = active && pose && !switchTarget ? findWalkDoorTarget(world, doorStates, pose) : null
  const doorBlocked = interaction && pose && !canSetWalkDoorOpenness(world, doorStates, interaction.id, interaction.open ? 0 : 1, pose)
  const interact = useCallback((currentPose: WalkPose) => {
    if (reference && aimsAtDemoSwitch(world, currentPose)) {
      setLampOn(!artificialLights)
      return
    }
    const target = findWalkDoorTarget(world, doorStates, currentPose)
    if (!target) return
    const openness = target.open ? 0 : 1
    if (!canSetWalkDoorOpenness(world, doorStates, target.id, openness, currentPose)) return
    setVisitDoors({ initialDoors, entry: entryDoors, values: { ...doorStates, [target.id]: openness } })
    setPose(currentPose)
  }, [world, doorStates, initialDoors, entryDoors, reference, artificialLights, setLampOn])
  const pause = useCallback(() => {
    setGuide(null); setActive(false); Object.assign(input.current, emptyInput())
    if (document.pointerLockElement === canvas.current && document.pointerLockElement) document.exitPointerLock()
  }, [])
  const mapProps = { snapshot, world, doorStates, pose, levelId: currentLevel?.id, context }
  const lastDesign = useRef(initialDoors)
  useEffect(() => {
    if (lastDesign.current === initialDoors) return
    lastDesign.current = initialDoors
    setGuide(null)
    setVisitDoors({ initialDoors, entry: doorStates, values: doorStates })
    setMessage(value => value === c.relocated ? value : c.updated)
    if (!spawn) {
      pause()
      setPose(null)
      setRoomId('')
    } else if (roomId && !initialWorld.rooms.some(room => room.id === roomId)) setRoomId('')
  }, [initialWorld, initialDoors, doorStates, spawn, roomId, pause, c])

  const publishPose = useCallback((next: WalkPose) => {
    setPose(next)
    if (memory && next.grounded) memory.current = { projectId: snapshot.project.id, levelId: context?.activeLevelId, pose: next }
  }, [memory, snapshot.project.id, context?.activeLevelId])

  useEffect(() => {
    if (!message || panel) return
    const id = window.setTimeout(() => setMessage(''), 4000)
    return () => window.clearTimeout(id)
  }, [message, panel])
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (!active || event.defaultPrevented || event.repeat || event.metaKey || event.altKey || event.ctrlKey) return
      if (reference && event.code === 'KeyL') {
        if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"], dialog')) return
        event.preventDefault()
        setLampOn(current => !current)
      }
      if (event.code === 'KeyM' || event.code === 'KeyH') {
        event.preventDefault()
        pause()
        setPanel(event.code === 'KeyM' ? 'rooms' : 'help')
      }
    }
    window.addEventListener('keydown', shortcuts)
    return () => window.removeEventListener('keydown', shortcuts)
  }, [active, pause, reference, setLampOn])
  useEffect(() => {
    function changed() { setFullscreen(document.fullscreenElement === root.current) }
    document.addEventListener('fullscreenchange', changed)
    const element = root.current
    return () => {
      document.removeEventListener('fullscreenchange', changed)
      if (document.fullscreenElement === element && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    }
  }, [])
  useEffect(() => () => { if (document.pointerLockElement === canvas.current && document.pointerLockElement) document.exitPointerLock() }, [])
  useEffect(() => {
    const changed = () => setMouseCaptured(!!canvas.current && document.pointerLockElement === canvas.current)
    document.addEventListener('pointerlockchange', changed)
    return () => document.removeEventListener('pointerlockchange', changed)
  }, [])

  const start = useCallback(() => {
    if (!ready || !spawn || !validMoment) return
    setPanel(null); setMessage(coarse && !entered ? c.touchPoint : '')
    Object.assign(input.current, emptyInput()); setActive(true); setEntered(true)
    canvas.current?.focus({ preventScroll: true })
    if (!coarse) {
      // Browsers require the initial entry gesture to capture the mouse. The
      // embedded browser may omit this API; hover look works there immediately.
      try { const request = canvas.current?.requestPointerLock?.(); if (request) void request.catch(() => undefined) } catch { /* browser denied capture */ }
    }
  }, [ready, spawn, validMoment, coarse, entered, c])
  function restart() {
    pause(); setMessage(''); setPose(null); setEntered(false); setSpawnHeight(eyeHeight)
    setVisitDoors({ initialDoors, entry: initialDoors, values: initialDoors }); setReset(value => value + 1)
  }
  function toggle(next: Panel) {
    pause(); setMessage(''); setPanel(previous => previous === next ? null : next)
  }
  const navigate = useCallback((target: WalkDestination | null, from: WalkPose) => {
    if (!target) { setGuide(null); setMessage(c.floor); return }
    const steps = planWalkRoute(world, from, target)
    if (!steps) { setGuide(null); setMessage(c.noRoute); return }
    if (!steps.length) { setGuide(null); setMessage(c.arrived); return }
    if (!active) start()
    setMessage('')
    setGuide({ world, steps, line: [from, ...steps], roomId: 'roomId' in target ? target.roomId : undefined })
  }, [world, active, start, c])
  const onRelocate = useCallback(() => setMessage(c.relocated), [c])
  const onRouteEnd = useCallback((reason: WalkRouteEnd) => {
    setGuide(null)
    if (reason !== 'cancelled') setMessage(reason === 'blocked' ? c.noRoute : c.arrived)
  }, [c])
  async function toggleFullscreen() {
    pause(); setMessage('')
    try {
      if (document.fullscreenElement === root.current) await document.exitFullscreen()
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen()
      else setMessage(c.fullscreenError)
    } catch { setMessage(c.fullscreenError) }
  }
  const fallback = <div className="walk-fallback"><WalkMap {...mapProps} pose={null} /><p role="status">{c.fallback}</p></div>
  const closePanel = () => { setPanel(null); setMessage('') }
  return <section className={`walkthrough${active ? ' walk-running' : ''}${reference ? ' walk-demo' : ''}`} ref={root} aria-label={c.title} data-testid="walkthrough" data-active={active}>
    <header className="walk-header">
      <div><h2>{c.title}</h2><p>{c.intro}</p></div>
      <button className="walk-button" onClick={() => { pause(); onClose() }}><WalkIcon kind="back" />{c.back}</button>
    </header>
    <div className="walk-layout">
      <div className="walk-stage" data-testid="walk-stage">
        <WebGLGuard fallback={fallback}>
          <WalkCanvas fov={fov} torch={torch} title={c.title} onCreated={onCreated}
            snapshot={snapshot} sun={solar.sun} artificialLights={artificialLights} doorStates={doorStates} context={context} reference={reference}
            world={initialWorld} collisionWorld={world} spawn={spawn} resetKey={reset} active={active} input={input} eyeHeight={eyeHeight} sensitivity={sensitivity} initialPose={initialPose}
            onPose={publishPose} onPause={pause} onInteract={interact} onRelocate={onRelocate} route={route?.steps} onFloorPick={navigate} onRouteEnd={onRouteEnd} />
        </WebGLGuard>
        {ready && <button type="button" className="walk-location" aria-haspopup="dialog" aria-expanded={panel === 'rooms'} aria-controls="walk-rooms"
          title={c.rooms + ' · M'} onClick={() => toggle('rooms')}><WalkIcon kind="pin" />
          <span>{currentRoom ? roomName(currentRoom) : currentLevel?.name ?? c.rooms}</span><WalkIcon kind="down" />
        </button>}
        <div className="walk-viewer-toolbar" role="group" aria-label={c.viewerControls}>
          {active && <button type="button" aria-label={c.pause} title={c.pause + ' · Esc'} onClick={pause}><WalkIcon kind="pause" /></button>}
          {reference && ready && <DemoLampButton walkthrough label={demoLampLabel[locale]} on={lampOn} onChange={setLampOn} />}
          <button type="button" className="walk-clock" title={c.light} aria-label={c.light + ' · ' + clockValue(moment.minutes)} aria-expanded={panel === 'light'} onClick={() => toggle('light')}>
            {solar.sun.isDaylight ? <ViewerIcon kind="sun" /> : <WalkIcon kind="moon" />}<span>{clockValue(moment.minutes)}</span>
          </button>
          <button type="button" aria-label={c.guide} title={c.guide + ' · H'} aria-expanded={panel === 'help'} onClick={() => toggle('help')}><WalkIcon kind="keys" /></button>
          <button type="button" aria-label={c.settings} title={c.settings} aria-haspopup="dialog" aria-expanded={panel === 'settings'} aria-controls="walk-settings" onClick={() => toggle('settings')}><ViewerIcon kind="settings" /></button>
          <button type="button" aria-label={fullscreen ? c.exitFullscreen : c.fullscreen} title={fullscreen ? c.exitFullscreen : c.fullscreen} aria-pressed={fullscreen} onClick={() => { void toggleFullscreen() }}><ViewerIcon kind={fullscreen ? 'collapse' : 'expand'} /></button>
        </div>
        {message && !panel && <p className="walk-message" role="status">{message}</p>}
        {active && <div className={`walk-crosshair${switchTarget || interaction ? ' walk-crosshair-target' : ''}`} aria-hidden="true" />}
        {switchTarget && <div className="walk-interaction">
          <button type="button" className="walk-button" data-testid="walk-switch" aria-keyshortcuts="E"
            onClick={() => requestAction('interact')}><kbd aria-hidden="true">E</kbd> {lampOn ? c.lightOff : c.lightOn}</button>
        </div>}
        {interaction && <div className="walk-interaction">
          <button type="button" className="walk-button" data-testid="walk-interact" data-door-id={interaction.id} data-door-open={interaction.open}
            onClick={() => requestAction('interact')}><kbd>E</kbd> {interaction.open ? c.closeDoor : c.openDoor}</button>
          {doorBlocked && <span role="status">{c.doorBlocked}</span>}
        </div>}
        {!active && ready && !panel && <div className="walk-overlay"><div className="walk-start-card">
          <button className="walk-button walk-primary" disabled={!spawn || !validMoment} onClick={start}><WalkIcon kind="walk" />{entered ? c.resume : c.start}</button>
          <button className="walk-button walk-browse" onClick={() => toggle('rooms')} aria-label={c.rooms}><WalkIcon kind="map" /><span>{c.rooms}</span></button>
          {!spawn && <p role="alert">{c.noSpawn}</p>}
          {!validMoment && <p role="alert">{c.invalidTime}</p>}
        </div></div>}
        {active && screenControls && <div className="walk-screen-controls" aria-label={c.controls}>
          <div><HoldButton label={c.turnLeft} field="turn" value={-1} input={input}><span style={{ transform: 'rotate(0deg)' }}><WalkIcon kind="turn" /></span></HoldButton><HoldButton label={c.forward} field="forward" value={1} input={input}><span style={{ transform: 'rotate(-90deg)' }}><WalkIcon kind="arrow" /></span></HoldButton><HoldButton label={c.turnRight} field="turn" value={1} input={input}><span style={{ transform: 'rotate(180deg)' }}><WalkIcon kind="turn" /></span></HoldButton>
          <HoldButton label={c.left} field="right" value={-1} input={input}><span style={{ transform: 'rotate(180deg)' }}><WalkIcon kind="arrow" /></span></HoldButton><HoldButton label={c.backward} field="forward" value={-1} input={input}><span style={{ transform: 'rotate(90deg)' }}><WalkIcon kind="arrow" /></span></HoldButton><HoldButton label={c.right} field="right" value={1} input={input}><span style={{ transform: 'rotate(0deg)' }}><WalkIcon kind="arrow" /></span></HoldButton>
          <button type="button" className="walk-jump" aria-label={c.jump} onClick={() => requestAction('jump')}>{c.jump}</button></div>
        </div>}
        {ready && <div className={`walk-map-wrap${active && screenControls ? ' walk-map-right' : ''}`}>
          {currentLevel && <span className="walk-level-label" data-testid="walk-current-level">{currentLevel.name}</span>}
          <WalkMap {...mapProps} route={route?.line} />
          <button aria-label={c.rooms + ' · M'} onClick={() => toggle('rooms')} title={c.rooms + ' · M'}><ViewerIcon kind="expand" /></button>
        </div>}
        {active && route && <button className="walk-guidance" onClick={() => setGuide(null)} aria-label={c.stop} data-testid="walk-guidance">
          <WalkIcon kind="destination" /><span>{destinationRoom ? roomName(destinationRoom) : c.walking}</span><WalkIcon kind="pause" />
        </button>}
        {active && !route && !screenControls && <span className="walk-bottom-hint">
          {mouseCaptured ? c.mouse : c.mouseFree} · WASD {c.move} · M {c.rooms} · Esc {c.pause}
        </span>}
        {panel === 'rooms' && <RoomPicker {...mapProps} reference={reference} roomName={roomName} notice={message} details={architecture && roomDetails?.[architecture.id]}
          onClose={closePanel} canWalk={!!pose?.grounded && !!spawn && validMoment}
          onWalk={id => pose && navigate({ roomId: id }, pose)}
          onStart={id => { setRoomId(id); restart(); closePanel() }} />}
        {panel === 'help' && <ViewerPanel id="walk-help" title={c.guide} onClose={closePanel}>
          <div className="walk-key-guide">
            {reference && ready && <span><kbd>L</kbd>{demoLampLabel[locale]}</span>}
            {[[c.move, 'W A S D'], [c.look, '↑ ↓ ← →'], [c.rooms, 'M'], [c.interact, 'E'], [c.run, 'Shift'],
              [c.crouch, 'C'], [c.jump, c.space], [c.release, 'Esc']].map(([label, key]) => <span key={key}><kbd>{key}</kbd>{label}</span>)}
          </div>
          <p className="walk-help">{coarse ? c.touchPoint : c.point}</p><p className="walk-help">{coarse ? c.touchHint : c.hint}</p>
        </ViewerPanel>}
        {(panel === 'settings' || panel === 'light') && <ViewerPanel id="walk-settings" title={panel === 'settings' ? c.settings : c.light} onClose={closePanel} className="walk-settings-panel">
        <div className="walk-settings">
        {message && <p role="status">{message}</p>}
        {panel === 'settings' && <div className="walk-version">
          <span className="walk-eyebrow">{c.version}</span><strong>{reference ? c.reference : snapshot.project.name}</strong>
          {architecture && <span>{architecture.name} / {layout?.name}</span>}<p>{reference ? c.publicDraft : c.draft}</p>
          {architecture && snapshot.editor && snapshot.editor.architectures.length > 1 && <label>{editorCopy[locale].architecture}
            <select value={architecture.id} onChange={event => setPreview({ source, scene: selectArchitecture(snapshot, event.target.value) })}>
              {snapshot.editor.architectures.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>}
          {architecture && architecture.layouts.length > 1 && <label>{editorCopy[locale].layouts}
            <select value={architecture.activeLayoutId} onChange={event => setPreview({ source, scene: selectLayout(snapshot, event.target.value) })}>
              {architecture.layouts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>}
        </div>}
        <fieldset disabled={active}>
          {panel === 'settings' ? <>
            <label>{c.room}<select value={roomId} onChange={event => { setRoomId(event.target.value); restart() }}><option value="">{c.entrance}</option>
              {world.rooms.map(room => <option key={room.id} value={room.id}>{room.levelName && room.levelName + ' · '}{roomName(room)}</option>)}
            </select></label>
            <button className="walk-button" onClick={restart}><ViewerIcon kind="reset" />{c.reset}</button>
          </> : <label>{c.adjustTime}<output>{clockValue(moment.minutes)}</output>
            <input type="range" min="0" max="1439" step="1" value={moment.minutes} onChange={event => setMoment({ ...moment, minutes: Number(event.target.value) })} />
          </label>}
          <div className="walk-form-row"><label>{c.date}<input type="date" min="1900-01-01" max="2100-12-31" value={moment.date} onChange={event => setMoment({ ...moment, date: event.target.value })} /></label><label>{c.time}<input type="time" value={clockValue(moment.minutes)} onChange={event => { const [hours, minutes] = event.target.value.split(':').map(Number); if (Number.isFinite(hours + minutes)) setMoment({ ...moment, minutes: hours * 60 + minutes }) }} /></label></div>
          <small>{snapshot.site.timeZone}</small>
          {!validMoment && <p role="alert">{c.invalidTime}</p>}{solar.resolution?.status === 'ambiguous' && <small>{c.repeatedTime}</small>}
          <button className="walk-text-button" onClick={() => setMoment(undefined)}>{c.savedSun}</button>
          <label className="walk-check"><input type="checkbox" checked={artificialLights} onChange={event => setArtificialLights(event.target.checked)} />{c.artificial}</label>
          <label className="walk-check"><input type="checkbox" checked={torch} onChange={event => setTorch(event.target.checked)} />{c.torch}</label>
          {panel === 'settings' && <>
          <label htmlFor={`${settingsId}-height`}>{c.height} <output htmlFor={`${settingsId}-height`}>{formatLength(eyeHeight)}</output><input id={`${settingsId}-height`} type="range" min="1.2" max="1.9" step=".05" value={eyeHeight} onChange={event => {
            const height = Number(event.target.value)
            if (reference) walkthroughPreferences.update({ eyeHeight: height })
            else setLocalEyeHeight(height)
            if (!entered) setSpawnHeight(height)
          }} /></label>
          <label htmlFor={`${settingsId}-fov`}>{c.fov} <output htmlFor={`${settingsId}-fov`}>{fov}°</output><input id={`${settingsId}-fov`} type="range" min="50" max="95" step="1" value={fov} onChange={event => {
            const angle = Number(event.target.value)
            if (reference) walkthroughPreferences.update({ fov: angle })
            else setLocalFov(angle)
          }} /></label>
          <label htmlFor={`${settingsId}-sensitivity`}>{c.sensitivity} <output htmlFor={`${settingsId}-sensitivity`}>{sensitivity.toFixed(1)}×</output><input id={`${settingsId}-sensitivity`} type="range" min=".3" max="2" step=".1" value={sensitivity} onChange={event => {
            const speed = Number(event.target.value)
            if (reference) walkthroughPreferences.update({ sensitivity: speed })
            else setLocalSensitivity(speed)
          }} /></label>
          <label className="walk-check"><input type="checkbox" checked={screenControls} onChange={event => setScreenControls(event.target.checked)} />{c.controls}</label>
          </>}
        </fieldset>
        </div>
        </ViewerPanel>}
      </div>
    </div>
    <footer className="walk-footer">{reference && <>{t('apartment.previewScale')} </>}{c.notice}{context && ` ${locale === 'es' ? 'Las escaleras modeladas conectan las plantas durante el recorrido. La geometría y las barandas son aproximadas.' : locale === 'fr' ? 'Les escaliers modélisés relient les niveaux pendant la visite. Géométrie et garde-corps approximatifs.' : 'Modeled stairs connect floors during the visit. Geometry and guards are approximate.'}`}</footer>
  </section>
}
