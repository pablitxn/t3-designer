import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, type ComponentRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Line, OrbitControls } from '@react-three/drei'
import { Color, DirectionalLight, Object3D, Vector3, type Group } from 'three'
import { BUILDING_SITE, SITE_BUILDINGS } from '../data/building-site'
import { localSite } from '../data/local-site'
import { viewerSite } from '../lib/viewer-site'
import { apartmentToSite } from '../data/apartment-placement'
import { previewApartment, previewPlacement, previewFixtures, previewLayout } from '../data/demo-preview'
import type { Fixture } from '@t3-designer/scene-schema'
import { Apartment } from './Apartment'
import { ApartmentPendant } from './DemoPendant'
import { DemoBalcony } from './DemoBalcony'
import { SiteShadowCoverage } from './site-shadows'
import { WalkSky } from '../walkthrough/WalkSky'
import { BuildingContext, SiteGround, type BuildingCutaway } from './BuildingContext'
import { BuildingLabelOverlay, BuildingLabelProjection, type BuildingLabel } from './BuildingLabels'
import type { SolarDay, SolarPosition } from '@t3-designer/scene-model/solar'
import { SOLAR_ORBIT_BASE_M, solarOrbit } from '../lib/solar-orbit'
import { advanceCameraTransition, type CameraTransition } from '../lib/camera-transition'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/useLocale'
import { Riverside } from './Riverside'
import { BuildingFallback } from './BuildingFallback'
import { WebGLGuard } from './WebGLGuard'
import { ViewerShadows } from './ViewerShadows'
import { PublicCanvas } from './PublicCanvases'
import { PrepareShaders } from './PrepareShaders'
import { RooftopSolarPanels } from './RooftopSolarPanels'
import type { RoofSolarLayout } from '../energy/roof-layout'

export type BuildingSceneProps = {
  fixtures: Fixture[]
  day: SolarDay
  sun: SolarPosition
  showNeighbors: boolean
  showSunPath: boolean
  showLabels: boolean
  cutaway: BuildingCutaway
  focusApartment: boolean
  focusRoof?: boolean
  solarLayout?: RoofSolarLayout
  view: { mode: '3d' | 'top' | 'district' | 'river'; revision: number }
}

const courtyard = previewApartment.walls.find(wall => wall.id === 'exterior-south')!
const facadeCenter = (courtyard.from[0] + courtyard.to[0]) / 2
const facadeZ = courtyard.from[1] + courtyard.thickness / 2
const facadePin = apartmentToSite([facadeCenter, previewPlacement.wallHeight - .15, facadeZ + .04])
const sectionPin = apartmentToSite([previewPlacement.bounds.maxX - 1, 1, previewPlacement.bounds.minZ])
const cardinals = [['N', 'building.north', 0, -34], ['S', 'building.south', 0, 34],
  ['E', 'building.east', 34, 0], ['W', 'building.west', -34, 0]] as const

function Sunlight({ sun, focusApartment }: Pick<BuildingSceneProps, 'sun' | 'focusApartment'>) {
  const light = useRef<DirectionalLight>(null)
  const sceneTarget = useMemo(() => new Object3D(), [])
  useLayoutEffect(() => {
    if (!light.current) return
    const source = light.current, camera = source.shadow.camera
    source.updateMatrixWorld(true)
    sceneTarget.updateMatrixWorld(true)
    source.shadow.updateMatrices(source)
    const points = focusApartment ? [previewPlacement.bounds.minX - 2, previewPlacement.bounds.maxX + 2].flatMap(x =>
      [previewPlacement.bounds.minZ - 2, previewPlacement.bounds.maxZ + 2].flatMap(z =>
        [0, previewPlacement.wallHeight + 1].map(y => new Vector3(...apartmentToSite([x, y, z]))))) : SITE_BUILDINGS.flatMap(building => building.footprint.flatMap(([x, z]) => [
      new Vector3(x, 0, z), new Vector3(x, building.height + Math.min(5, building.roofHeight), z),
    ]))
    // Include the visible receiving ground, including low-winter-sun shadows.
    if (!focusApartment) for (const x of [-165, 165]) for (const z of [-165, 165]) points.push(new Vector3(x, 0, z))
    points.forEach(point => point.applyMatrix4(camera.matrixWorldInverse))
    camera.left = Math.min(...points.map(point => point.x)) - 3
    camera.right = Math.max(...points.map(point => point.x)) + 3
    camera.bottom = Math.min(...points.map(point => point.y)) - 3
    camera.top = Math.max(...points.map(point => point.y)) + 3
    camera.updateProjectionMatrix()
    source.shadow.needsUpdate = true
  }, [sun, focusApartment, sceneTarget])
  const warm = Math.max(0, Math.min(1, sun.altitude / 22))
  const color = new Color('#ffd098').lerp(new Color('#fff8e9'), warm)
  return <>
    <primitive object={sceneTarget} />
    <ambientLight intensity={sun.isDaylight ? .16 : .105} />
    <hemisphereLight args={[sun.isDaylight ? '#dfedff' : '#9db7ef', '#b6a48b', sun.isDaylight ? .63 : .19]} />
    <directionalLight ref={light} position={sun.direction.map(n => n * 450) as [number, number, number]} target={sceneTarget}
      intensity={sun.isDaylight ? 3.8 * Math.min(1, sun.altitude / 8) : 0} color={color} castShadow={sun.isDaylight}
      shadow-mapSize={[4096, 4096]} shadow-camera-left={-115} shadow-camera-right={115} shadow-camera-top={115} shadow-camera-bottom={-115}
      shadow-camera-near={1} shadow-camera-far={1100} shadow-bias={focusApartment ? -.00001 : -.00008} shadow-normalBias={focusApartment ? .012 : .035} shadow-radius={2} />
  </>
}

function SolarOrbit({ points, sunPoint }: {
  points: [number, number, number][]
  sunPoint?: [number, number, number]
}) {
  const radius = 32
  const ring = Array.from({ length: 97 }, (_, i) => [Math.sin(i / 96 * Math.PI * 2) * radius, .16, Math.cos(i / 96 * Math.PI * 2) * radius] as [number, number, number])
  return <group>
    <Line points={ring} color="#ffffff" lineWidth={1.8} dashed dashSize={1} gapSize={.7} />
    {points.length > 1 && <Line points={points} color="#ffae00" lineWidth={2.2} depthTest={false} transparent renderOrder={12} />}
    {sunPoint && <>
      <mesh position={sunPoint}><sphereGeometry args={[.66, 32, 24]} /><meshBasicMaterial color="#ffbd13" toneMapped={false} /></mesh>
      <Line points={[[0, SOLAR_ORBIT_BASE_M, 0], sunPoint]} color="#ffbd13" lineWidth={1} dashed dashSize={.55} gapSize={.5} transparent opacity={.6} />
    </>}
  </group>
}

function Camera({ view, focusApartment, focusRoof, cutaway }: Pick<BuildingSceneProps, 'view' | 'focusApartment' | 'focusRoof' | 'cutaway'>) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const goal = useRef<CameraTransition | null>(null)
  const initialized = useRef(false)
  const { camera, size, invalidate } = useThree()
  useEffect(() => {
    const control = controls.current
    if (!control) return
    const factor = Math.max(1, .95 / (Math.max(1, size.width) / Math.max(1, size.height)))
    const bounds = previewPlacement.bounds
    const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2
    const district = view.mode === 'district', river = view.mode === 'river'
    const { eye, target } = viewerSite.riverView
    // Locate the closed flat on its elevation. Only the cutaway needs a
    // steep view toward the center of the plan.
    const exterior = focusApartment && cutaway === 'none' && view.mode === '3d'
    const targetPosition = focusRoof ? new Vector3(0, 15.5, 0) : exterior ? new Vector3(...apartmentToSite([facadeCenter, 1, facadeZ]))
      : focusApartment ? new Vector3(...apartmentToSite([cx, .7, cz]))
      : district ? new Vector3(-31 + Math.min(6, (factor - 1) * 9), 29 + Math.min(5, (factor - 1) * 12), -12) : river ? new Vector3(target[0], .2, target[1]) : new Vector3(0, 7, 0)
    const position = focusRoof ? (view.mode === 'top' ? new Vector3(0, 75 * factor, .01) : new Vector3(-35 * factor, 42 * factor, 44 * factor))
      : exterior ? new Vector3(...apartmentToSite([facadeCenter + 3 * factor, 1 + 4.5 * factor, facadeZ + 16 * factor]))
      : focusApartment
      ? new Vector3(...apartmentToSite(view.mode === 'top' ? [cx, 26 * factor, cz + .01] : [cx + (cutaway === 'apartment' ? 0 : 9 * factor), 17 * factor, cz + 18 * factor]))
      : district ? new Vector3(-33, 94, 213).multiplyScalar(Math.min(1.42, factor)).add(targetPosition)
      : river ? new Vector3(eye[0], 9.5, eye[1])
      : view.mode === 'top' ? new Vector3(0, 125 * factor, .01) : new Vector3(-49, 32, 51).multiplyScalar(Math.max(1, 1.29 * size.height / Math.max(1, size.width))).add(targetPosition)
    control.enableDamping = false
    control.update()
    if (!initialized.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      goal.current = null
      camera.position.copy(position)
      control.target.copy(targetPosition)
      initialized.current = true
    }
    else goal.current = { position, target: targetPosition }
    control.update()
    control.enableDamping = true
    invalidate()
  }, [camera, size.width, size.height, view, focusApartment, focusRoof, cutaway, invalidate])
  useFrame((_, delta) => {
    if (!goal.current || !controls.current) return
    const arrived = advanceCameraTransition(camera.position, controls.current.target, goal.current, delta)
    controls.current.update()
    if (arrived) goal.current = null
    else invalidate()
  })
  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={.08} minDistance={focusApartment ? 3 : 12} maxDistance={340} maxPolarAngle={Math.PI / 2.04} onStart={() => { goal.current = null }} />
}

function ApartmentMarker() {
  return <Line points={previewApartment.perimeter.concat([previewApartment.perimeter[0]]).map(([x, z]) => [x, .045, z])}
    color="#125bff" lineWidth={2.4} />
}

// Keep the reflector's foreground ref with its canvas across workspace visits.
function Scenery({ sun, showNeighbors, focusApartment, cutaway, children }:
  Pick<BuildingSceneProps, 'sun' | 'showNeighbors' | 'focusApartment' | 'cutaway'> & { children: ReactNode }) {
  const foreground = useRef<Group>(null)
  return <>
    <SiteShadowCoverage.Provider value={!focusApartment}>
      <SiteGround sun={sun}>
        <Riverside sun={sun} showNeighbors={showNeighbors} foreground={foreground} />
      </SiteGround>
      <BuildingContext altitude={sun.altitude} cutaway={cutaway} showNeighbors={showNeighbors} />
    </SiteShadowCoverage.Provider>
    <group ref={foreground}>{children}</group>
  </>
}

export const BuildingScene = memo(function BuildingScene(props: BuildingSceneProps) {
  const { t } = useTranslation('workspace')
  const { formatNumber } = useLocale()
  const { day, sun, showNeighbors, showSunPath, showLabels, view, cutaway, focusApartment, focusRoof, solarLayout } = props
  // Load the user's furniture in close-ups and sections, without loading
  // the entire furniture catalog for a distant neighborhood view.
  const furnished = focusApartment || cutaway !== 'none'
  const fixtures = useMemo(() => furnished ? previewLayout(props.fixtures) : previewFixtures, [furnished, props.fixtures])
  const { points, orbitPoint } = useMemo(() => {
    const path = day.path.filter(point => point.isDaylight)
    const orbitPoint = solarOrbit(path)
    return { points: path.map(point => orbitPoint(point.direction)), orbitPoint }
  }, [day])
  const visit = useId()
  const elements = useRef(new Map<string, HTMLDivElement>())
  // Use the east end of the roof in the wide view so the leader stays
  // clear of the winter sun over the center of the building.
  const buildingAnchor: [number, number, number] = view.mode === 'district' ? [21, 16.7, 11] : [1.72, 16.7, 1.02]
  const [riverX, riverZ] = viewerSite.riverView.label
  const labels: BuildingLabel[] = showLabels ? [
    ...(view.mode === 'district' ? [{ id: 'river', position: [riverX, -.5, riverZ] as [number, number, number], text: viewerSite.riverName, kind: 'river' as const }] : []),
    ...(!focusApartment && !focusRoof ? [{ id: 'building', position: buildingAnchor, text: t(localSite ? 'building.buildingPart' : 'building.demoName'), subtitle: localSite ? undefined : BUILDING_SITE.targetId, kind: 'building' as const }] : []),
    { id: 'apartment', position: cutaway === 'none' ? facadePin : sectionPin, text: t('building.apartmentLabel'), subtitle: t('building.apartmentFloor', { floor: formatNumber(previewPlacement.floorIndex) }), kind: 'building' },
    ...focusApartment ? [] : cardinals.map(([id, key, x, z]) => ({ id, position: [x, .3, z] as [number, number, number], text: t(key), kind: 'cardinal' as const })),
    ...(sun.isDaylight && showSunPath ? [{ id: 'sun', position: orbitPoint(sun.direction), text: t('building.sunLabel', { altitude: formatNumber(sun.altitude, 0) }), kind: 'sun' as const }] : []),
  ] : []
  return <div className="building-scene-surface">
    <WebGLGuard fallback={<BuildingFallback {...props} points={points} sunPoint={sun.isDaylight ? orbitPoint(sun.direction) : undefined} labels={labels} elements={elements} />}>
    <PublicCanvas viewer="building">
    <Canvas frameloop="demand" shadows="percentage" camera={{ fov: 36, near: .2, far: 1600, position: [-49, 39, 51] }} dpr={[1, 1.6]}
      fallback={<div className="canvas-fallback">{t('building.canvasFallback')}</div>}
      aria-label={t('building.canvasAria')}>
      <color attach="background" args={[sun.isDaylight ? '#f6f8ff' : '#29375a']} />
      <WalkSky sun={sun} fogRange={315} elevatedView />
      <PrepareShaders />
      <Sunlight sun={sun} focusApartment={focusApartment} />
      <ViewerShadows sun={sun} focusApartment={focusApartment} cutaway={cutaway} fixtures={fixtures}
        showNeighbors={showNeighbors} solarLayout={solarLayout} />
      <Scenery sun={sun} showNeighbors={showNeighbors} focusApartment={focusApartment} cutaway={cutaway}>
        {solarLayout && cutaway === 'none' && <RooftopSolarPanels layout={solarLayout} />}
        <group position={previewPlacement.position} rotation={[0, previewPlacement.rotationY, 0]}>
          <Apartment apartment={previewApartment} fixtures={fixtures} cutaway={cutaway !== 'none'} solarStudy />
          <ApartmentPendant cutaway={cutaway !== 'none'} />
          <DemoBalcony cutaway={cutaway !== 'none'} />
          {cutaway !== 'none' && <ApartmentMarker />}
        </group>
        {showSunPath && <SolarOrbit points={points} sunPoint={sun.isDaylight ? orbitPoint(sun.direction) : undefined} />}
      </Scenery>
      <Camera key={visit} view={view} focusApartment={focusApartment} focusRoof={focusRoof} cutaway={cutaway} />
      <BuildingLabelProjection labels={labels} elements={elements} />
    </Canvas>
    </PublicCanvas>
    </WebGLGuard>
    <BuildingLabelOverlay labels={labels} elements={elements} />
  </div>
})
