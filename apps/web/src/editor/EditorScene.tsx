import { RenovationContext, visitProfile, VisitMode } from '../components/visit/context'
import { FixtureModel } from '../components/FixtureModel'
import type { StorageControl } from '../components/useStorageControl'
import { useShadowUpdates } from '../components/useShadowUpdates'
import { worktopInset, type WorktopInset } from '../lib/worktop'
import { fittedT3, fixturePose } from '../lib/fixture-sizing'
import { pendantDrop } from '../lib/pendant-light'
import { isRiceLamp } from '../lib/rice-paper-lamp'
import { ApartmentWalls } from '../components/ApartmentWalls'
import { ServiceDetails } from '../components/ServiceDetails'
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { apartmentBounds } from '@t3-designer/geometry'
import { fixtureDimensions, type Fixture, type ProjectSnapshot, type StairGeometry } from '@t3-designer/scene-schema'
import { Group, PCFShadowMap, PerspectiveCamera } from 'three'
import { SceneTools, type SceneToolState } from './SceneTools'
import { useTranslation } from 'react-i18next'
import { useResolvedTheme } from '../lib/theme'
import { apartmentBackdrop, selectionColor } from '../components/apartment-backdrop'
import { Floor } from '../components/Floor'
import { ApartmentSurfaces } from '../components/ApartmentSurfaces'
import { Staircase } from '../components/Staircase'
import { Wall } from '../components/Wall'
import { projectModelUrl } from '../private/project-scene'
import { sceneCopy } from '../private/scene-copy'
import { DesignEnvelope, DesignLighting, LightEmitter } from '../components/DesignLighting'
import { activeFixtureLightIds, fixtureLight } from '../lib/design-lighting'
import { roomFinish } from '../materials/floor-finish'
import { ObjectInteractions } from './ObjectInteractions'
import { DrawerBedStudio, InspectionWall } from './DrawerBedInspection'

export type EditorSceneProps = {
  scene: ProjectSnapshot
  selectedId: string | null
  storage?: StorageControl
  onSelect: (id: string | null) => void
  onMove: (id: string, position: [number, number, number]) => void
  mode: '3d' | 'top'
  tools?: SceneToolState
  cover?: boolean
  editable: boolean
  /** Grid spacing in metres; zero turns snapping off. */
  snap: number
  projectId: string
  /** Frame one fixture in a planning comparison or a local inspection. */
  focus?: Pick<Fixture, 'id' | 'position' | 'rotation'> & { dimensions: NonNullable<Fixture['dimensions']>; detail?: 'storage' | 'drawers' | 'drawer' | 'mirror' | 'furniture' | 'visit' | 'pendant' | 'floor-lamp' | 'rug'; roomView?: boolean }
  /** A non-serializable private preview. Project URLs retain their ordinary allowlist. */
  visitPreview?: { replaceId?: string; content: ReactNode }
  cutaway?: boolean
  /** Neutral studio light is a viewing option. The saved solar study stays intact. */
  lighting?: 'scene' | 'studio'
  stairs?: { geometry: StairGeometry; yOffset: number }[]
}

type SceneAsset = ProjectSnapshot['assets'][number]
type Controls = ComponentRef<typeof OrbitControls>
type ObjectMap = RefObject<Map<string, Group>>

class ModelBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function Placeholder({ asset, label }: { asset: SceneAsset; label?: string }) {
  const gl = useThree(state => state.gl)
  // Suspense and model errors can swap casters without rendering EditorWorld.
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true
    return () => { gl.shadowMap.needsUpdate = true }
  }, [gl])
  return <group>
    <mesh position={[0, asset.dimensions[1] / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={asset.dimensions} />
      <meshStandardMaterial color="#a4aa95" roughness={.85} transparent opacity={.8} />
    </mesh>
    {label && <Html center position={[0, asset.dimensions[1] + .12, 0]} style={{ pointerEvents: 'none' }}>
      <span className="tw:block tw:w-28 tw:rounded tw:bg-[var(--settings-bg)] tw:p-1 tw:text-center tw:text-xs tw:text-[color:var(--settings-text)]">{label}</span>
    </Html>}
  </group>
}

function PlacedObject({ inset, fitted, fixture, asset, selected, projectId, objects, lightActive, storage, liveReflection }: { inset?: WorktopInset; fitted: boolean; fixture: Fixture; asset: SceneAsset; selected: boolean; projectId: string; objects: ObjectMap; lightActive: boolean; storage?: StorageControl; liveReflection: boolean }) {
  const { i18n } = useTranslation('common')
  const locale = i18n.resolvedLanguage === 'es' || i18n.resolvedLanguage === 'fr' ? i18n.resolvedLanguage : 'en'
  const url = projectModelUrl(asset.url, projectId)
  const fallback = <Placeholder asset={asset} label={sceneCopy[locale].modelUnavailable} />
  const light = fixtureLight(fixture)
  const drop = pendantDrop(asset, fixture)
  const { anchorScale, model } = fixturePose(fixture, asset)
  const footprint = fixture.pitch || fixture.roll ? fixtureDimensions(fixture, asset.dimensions) : asset.dimensions
  const size = drop && fixture.dimensions ? fixture.dimensions : asset.dimensions
  return <group ref={node => { if (node) objects.current.set(fixture.id, node); else objects.current.delete(fixture.id) }}
    name={fixture.id} scale={anchorScale} position={fixture.position} rotation={[0, fixture.rotation, 0]} userData={{ fixtureId: fixture.id }}>
    <group {...model}>
      {url ? <ModelBoundary key={url} fallback={fallback}>
        <Suspense fallback={<Placeholder asset={asset} />}><FixtureModel url={url} fixture={fixture} asset={asset} lightActive={lightActive} inset={inset} fullHeight={fitted} storage={storage} liveReflection={liveReflection} /></Suspense>
      </ModelBoundary> : fallback}
      {light && <LightEmitter showBulb={!drop && !isRiceLamp(asset)} source={{ ...light, enabled: lightActive }} position={light.offset} />}
      {/* A stable pick volume also makes thin legs and partially loaded models usable. */}
      <mesh position={[0, size[1] / 2, 0]}>
        <boxGeometry args={size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      {selected && <mesh position={[0, size[1] / 2, 0]} renderOrder={10} raycast={() => {}}>
        <boxGeometry args={size.map(value => value + .035) as [number, number, number]} />
        <meshBasicMaterial color={selectionColor} toneMapped={false} wireframe depthTest={false} depthWrite={false} />
      </mesh>}
    </group>
    {selected && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, .008, 0]} renderOrder={9} raycast={() => {}}>
      <planeGeometry args={[footprint[0] + .06, footprint[2] + .06]} />
      <meshBasicMaterial color={selectionColor} toneMapped={false} transparent opacity={.25} depthWrite={false} />
    </mesh>}
  </group>
}

function SceneCamera({ scene, mode, controls, cutaway, focus }: Pick<EditorSceneProps, 'scene' | 'mode' | 'cutaway' | 'focus'> & { controls: RefObject<Controls | null> }) {
  const { camera, gl, size, invalidate } = useThree()
  const bounds = useMemo(() => apartmentBounds(scene.apartment), [scene.apartment])
  const { width, depth, center: [centerX, centerZ] } = bounds
  const verticalFocus = cutaway === false ? Math.max(0, scene.geometry.ceiling.elevation - scene.geometry.floor.elevation) * .35 : 0
  useEffect(() => {
    const orbit = controls.current
    if (!(camera instanceof PerspectiveCamera) || !orbit) return
    const aspect = Math.max(size.width, 1) / Math.max(size.height, 1)
    const top = mode === 'top'
    // A rotated plan projects its depth onto screen width too. Give narrow
    // portrait canvases room for that diagonal without shrinking desktop views.
    const portraitPadding = !top && aspect < 1 ? 1 + Math.min(.5, (1 - aspect) * 1.5) : 1
    const span = Math.max(depth, width / aspect, 2) * portraitPadding
    // Clear inertia before a deliberate camera change.
    orbit.enableDamping = false
    orbit.update()
    camera.up.set(0, 1, 0)
    camera.position.set(centerX + (top ? 0 : span * .65), span * (top ? 1.6 : 1.2) + verticalFocus, centerZ + (top ? .01 : span * .85))
    orbit.target.set(centerX, scene.geometry.floor.elevation + verticalFocus, centerZ)
    if (focus) {
      const [x, y, z] = focus.position, [w, h, d] = focus.dimensions
      if (focus.detail === 'pendant') {
        // Start at eye level, low enough to see the bulb under the rim.
        const distance = focus.roomView ? 3.37 : Math.max(1.08, h * 1.64, w * 1.65 / aspect)
        const target = focus.roomView ? (y + h + scene.geometry.floor.elevation) / 2 + .15 : y + h * .46
        const eye = focus.roomView ? target : target - .29 * distance
        const angle = focus.rotation - .18
        orbit.target.set(x, target, z)
        camera.position.set(x + Math.sin(angle) * distance, eye, z + Math.cos(angle) * distance)
      } else if (focus.detail === 'floor-lamp') {
        // Look along the switch axis, keeping the feet visible between adjoining furniture.
        const distance = focus.roomView ? 2.85 : Math.max(h * 1.68, w * 1.65 / aspect)
        const angle = focus.rotation - .115
        orbit.target.set(x, y + h * (focus.roomView ? .64 : .55), z)
        camera.position.set(x + Math.sin(angle) * distance, y + h * .88, z + Math.cos(angle) * distance)
      } else if (focus.detail === 'drawers') {
        // Keep both 41 cm extensions and the wall above the pillows in view.
        const openWidth = w * 2.68 / 1.86
        const distance = Math.max(d * 2.1, (openWidth + d) * 1.12 / aspect)
        orbit.target.set(x, y + h * .88, z)
        camera.position.setFromSphericalCoords(distance, aspect < 1 ? .93 : 1.17, focus.rotation + .8).add(orbit.target)
      } else if (focus.detail === 'drawer') {
        // Leave enough room for the open tray beside the bed.
        const distance = Math.max(1, h * 2.15, (w + d * .48) * 1.76 / aspect)
        orbit.target.set(x, y + h * .54, z)
        camera.position.setFromSphericalCoords(distance, 1.13, focus.rotation - .31).add(orbit.target)
      } else if (focus.detail === 'rug') {
        // Look across the long axis so the tip and stem stay visible on
        // either side of a coffee table, including on portrait screens.
        const span = Math.max(w + .2*d, (d + .06*w)/aspect)
        const distance = .59 * span / Math.tan(camera.fov * Math.PI / 360)
        orbit.target.set(x, y + h, z)
        camera.position.setFromSphericalCoords(distance, .57, focus.rotation + 1.18).add(orbit.target)
      } else if (focus.detail === 'furniture' || focus.detail === 'visit') {
        // Fit the enclosing sphere even when the nearest splayed foot faces the camera.
        const framing = Math.tan(camera.fov * Math.PI / 360) * .88
        const halfFov = Math.atan(framing * Math.min(aspect, 1))
        const radius = Math.max(1, Math.hypot(w, h, d) / (2 * Math.sin(halfFov)))
        // Gain height on narrow screens so the extra distance does not put
        // the camera behind nearby cabinets or the balcony frame.
        const polar = aspect < 1 ? Math.asin(Math.sin(1.09) * Math.sin(halfFov) / Math.sin(Math.atan(framing))) : 1.09
        orbit.target.set(x, y + h / 2, z)
        // In the visit panel, keep the front and usable footprint in view.
        const angle = focus.rotation - (focus.detail === 'visit' ? .34 : 1.03)
        const low = focus.detail === 'visit' && h < Math.max(w, d) * .2
        camera.position.setFromSphericalCoords(radius, low ? Math.min(polar, .84) : polar, angle).add(orbit.target)
      } else {
        const mirror = focus.detail === 'mirror', storage = focus.detail === 'storage'
        const distance = mirror ? Math.max(1.1, h * 1.62, w * 1.62 / aspect)
          : Math.max(1.7, h * 1.65, (w + d * .45) * 1.6 / aspect, d * 1.7)
        const angle = focus.rotation + (mirror ? .12 : storage ? -.67 : .32)
        const target = y + h * (mirror ? .5 : storage ? .58 : .46)
        orbit.target.set(x, target, z)
        camera.position.set(x + Math.sin(angle) * distance, target + (mirror ? .07 : storage ? .44 : .68) * distance, z + Math.cos(angle) * distance)
      }
    }
    camera.updateProjectionMatrix()
    orbit.update()
    orbit.enableDamping = true
    invalidate()
  }, [camera, centerX, centerZ, controls, depth, focus, invalidate, mode, scene.geometry.floor.elevation, size.height, size.width, verticalFocus, width])
  return <OrbitControls ref={controls} domElement={gl.domElement} makeDefault enableDamping dampingFactor={.08}
    enableRotate={mode === '3d'} minDistance={focus?.detail === 'pendant' ? .35 : 1} maxDistance={120}
    minPolarAngle={.001} maxPolarAngle={focus?.detail === 'pendant' ? Math.PI * .92 : Math.PI / 2.05} />
}


function EditorWorld(props: EditorSceneProps) {
  // Inspections may hide walls according to the eye position. Visit previews
  // can also contain independently animated models.
  useShadowUpdates(!!props.focus?.detail || !!props.visitPreview)
  const backdrop = apartmentBackdrop[useResolvedTheme()]
  const { scene, selectedId, projectId } = props
  const controls = useRef<Controls>(null)
  const objects = useRef(new Map<string, Group>())
  const bounds = useMemo(() => apartmentBounds(scene.apartment), [scene.apartment])
  const assets = useMemo(() => new Map(scene.assets.map(asset => [asset.id, asset])), [scene.assets])
  const activeLights = useMemo(() => activeFixtureLightIds(scene), [scene])
  const cutaway = props.cutaway ?? true
  const visit = useMemo(() => visitProfile(scene.apartment, cutaway), [scene.apartment, cutaway])
  const renovations = useMemo(() => ({ ...scene.customization?.renovations, artificialEnabled: scene.customization?.lighting.artificialEnabled !== false }),
    [scene.customization?.renovations, scene.customization?.lighting.artificialEnabled])
  const fitted = fittedT3(scene.apartment)
  const bed = cutaway && props.focus?.detail === 'drawers' ? props.focus : undefined
  // Resolve the small tray with the local shadow map while keeping the
  // nearby pipes and walls visible in the nightstand inspection.
  const drawerFocus = props.focus?.detail === 'drawer' ? props.focus : bed
  const room = bed && scene.fixtures.find(item => item.id === bed.id)?.roomId
  const floor = scene.geometry.floor
  const regional = !!(scene.apartment.floorRegions?.length || scene.apartment.floorOpenings?.length)
  const gridSize = Math.max(20, Math.ceil(Math.max(bounds.width, bounds.depth) * 2))
  return <VisitMode.Provider value={visit}>
    <RenovationContext.Provider value={renovations}>
    {props.tools
      ? <SceneTools mode={props.mode} tools={props.tools} controls={controls} objects={objects} selected={selectedId}
          apartment={scene.apartment} focused={!!props.focus} elevation={floor.elevation}
          wallHeight={cutaway ? 1.18 : scene.geometry.ceiling.elevation - floor.elevation} />
      : !props.cover && <color attach="background" args={[backdrop.background]} />}
    {props.lighting === 'studio' && drawerFocus ? <DrawerBedStudio focus={drawerFocus} compact={drawerFocus.detail === 'drawer'} /> : props.lighting === 'studio' ? <>
      <ambientLight intensity={.7} />
      <hemisphereLight args={['#f4f8ff', '#c5bca4', 1.2]} />
      <directionalLight position={[bounds.center[0] + 4, 14, bounds.center[1] + 5]} intensity={2} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12} shadow-normalBias={.025} />
    </> : <><DesignLighting scene={scene} /><DesignEnvelope scene={scene} cutaway={cutaway} /></>}
    <SceneCamera scene={scene} mode={props.mode} controls={controls} cutaway={cutaway} focus={props.focus} />
    {!bed && !props.cover && (!props.tools || props.tools.grid) && <gridHelper position={[bounds.center[0], floor.elevation - floor.thickness - .01, bounds.center[1]]} args={props.tools ? [gridSize * 2, gridSize * 2, '#34373d', '#2c2f35'] : [gridSize, gridSize, backdrop.axis, backdrop.grid]} material-toneMapped={false} />}
    {regional || props.focus?.detail === 'pendant' ? <ApartmentSurfaces includeCeiling={props.focus?.detail === 'pendant'} apartment={scene.apartment} floor={floor} ceiling={scene.geometry.ceiling} customization={scene.customization} /> : <><Floor polygon={floor.polygon} color="#c5c8b9" thickness={floor.thickness} elevation={floor.elevation} />
    {scene.apartment.rooms.map(room => {
      const finish = scene.customization?.floors[room.id]
      return <Floor key={room.id} polygon={room.polygon} elevation={floor.elevation + .005} color={room.color} tint={finish?.color ?? '#ffffff'} finish={finish?.material === 'concrete' ? undefined : finish?.material ?? roomFinish(room.id)} />
    })}</>}
    {props.stairs?.map((stair, index) => <Staircase key={index} {...stair} />)}
    {scene.apartment.balcony && <Floor polygon={scene.apartment.balcony.polygon} color="#c9c7ae" elevation={floor.elevation} thickness={floor.thickness} />}
    {/* Keep camera-dependent inspection walls individually visible. Only fixed
        architecture shares draw calls, never movable or pickable fixtures. */}
    {bed ? scene.apartment.walls.map(wall => <InspectionWall key={wall.id} wall={wall} focus={bed}>
      <Wall wall={wall} doors={scene.apartment.doors.filter(door => door.wallId === wall.id)}
        windows={scene.apartment.windows.filter(window => window.wallId === wall.id)} cutaway={false} customization={scene.customization} />
    </InspectionWall>) : <ApartmentWalls apartment={scene.apartment} cutaway={cutaway} customization={scene.customization}
      railings={fitted ? cutaway ? 'cutaway' : 'full' : undefined} />}
    {!bed && fitted && <ServiceDetails apartment={scene.apartment} fixtures={scene.fixtures} cutaway={cutaway} />}
    {props.visitPreview?.content}
    {scene.fixtures.map(fixture => {
      if (fixture.id === props.visitPreview?.replaceId) return null
      // When the foreground wall is cut, furniture in the next room would
      // otherwise appear to occupy the same space as the open drawers.
      if (room && fixture.roomId !== room) return null
      if (cutaway && !room && fitted && selectedId !== fixture.id && props.focus?.id !== fixture.id && (fixture.position[1] >= 1 || fixture.id === 'b-mirror')) return null
      const asset = assets.get(fixture.assetId)
      const selected = selectedId === fixture.id
      if (!asset) return null
      const object = <PlacedObject inset={worktopInset(scene, fixture)} fitted={!cutaway && fitted}
        key={fixture.id} fixture={fixture} asset={asset} selected={selected && !props.focus?.detail}
        liveReflection={props.focus?.detail === 'mirror' && props.focus.id === fixture.id}
        projectId={projectId} objects={objects} lightActive={activeLights.has(fixture.id)}
        storage={selected ? props.storage : undefined} />
      return bed && fixture.roomId === room && fixture.position[1] >= 1 && fixtureDimensions(fixture, asset.dimensions)[2] <= .1
        ? <InspectionWall key={fixture.id} wall={fixture} focus={bed}>{object}</InspectionWall> : object
    })}
    {/* A drag in detail view should orbit without moving or changing the selected object. */}
    {!props.cover && !props.focus?.detail && !props.tools?.locked && <ObjectInteractions {...props} objects={objects} controls={controls} />}
    </RenovationContext.Provider>
  </VisitMode.Provider>
}

export function EditorScene(props: EditorSceneProps) {
  const { t } = useTranslation('workspace')
  const fallback = <div className="canvas-fallback">{t('apartment.canvasFallback')}</div>
  return <Canvas gl={{ alpha: true, antialias: true }} shadows={{ type: PCFShadowMap }} frameloop="demand" dpr={[1, 1.5]} camera={{ fov: 42, near: .05, far: 500 }}
    style={{ touchAction: 'none' }} fallback={fallback} aria-label={t('apartment.canvasAria')}>
    <EditorWorld {...props} />
  </Canvas>
}
