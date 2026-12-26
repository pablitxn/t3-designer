import { Component, Suspense, memo, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useThree } from '@react-three/fiber'
import { apartmentBounds, polygonBounds } from '@t3-designer/geometry'
import { defaultDesignCustomization, fixtureLightPosition, type DesignCustomization, type Fixture, type Point2D, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { Color, DirectionalLight, DoubleSide, Object3D, PMREMGenerator, Vector3 } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { ArchitecturalDetails } from '../components/ArchitecturalDetails'
import { worktopInset } from '../lib/worktop'
import { fittedT3, fixtureScale } from '../lib/fixture-sizing'
import { FixtureModel } from '../components/FixtureModel'
import { previewApartment } from '../data/demo-preview'
import { DemoPendant } from '../components/DemoPendant'
import { DemoBalcony } from '../components/DemoBalcony'
import { ServiceDetails } from '../components/ServiceDetails'
import { Floor } from '../components/Floor'
import { ApartmentSurfaces } from '../components/ApartmentSurfaces'
import { Staircase } from '../components/Staircase'
import { Wall } from '../components/Wall'
import type { SolarPosition } from '@t3-designer/scene-model/solar'
import { kelvinColor, lumensToCandela } from '../lib/design-lighting'
import { projectModelUrl, siteDirectionInProject } from '../private/project-scene'
import { WalkSky } from './WalkSky'
import { NeighborDetails } from '../components/NeighborDetails'
import { neighborFinish, polygonShape } from '../components/site-geometry'
import { SiteLandscape } from '../components/SiteLandscape'
import { InteriorLight } from './InteriorLight'
import { resolveWalkDoorOpenness, walkEntityId, walkLevelOffset, type WalkFoundationContext } from './navigation'

type SceneAsset = ProjectSnapshot['assets'][number]

type WalkthroughWorldProps = {
  snapshot: ProjectSnapshot
  reference?: boolean
  sun: SolarPosition
  /** Temporary master switch, initialized by the tour from the saved master setting. */
  artificialLights: boolean
  /** Transient opening fractions, shared with the tour's collision world. */
  doorStates: Record<string, number>
  context?: WalkFoundationContext
}

function Volume({ polygon, holes, base, height, color }: {
  polygon: Point2D[]; holes?: Point2D[][]; base: number; height: number; color: string
}) {
  const shape = useMemo(() => polygonShape(polygon, holes), [polygon, holes])
  if (height <= 0 || polygon.length < 3) return null
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, base, 0]} castShadow>
    <extrudeGeometry args={[shape, { depth: height, bevelEnabled: false }]} />
    <meshStandardMaterial color={color} roughness={.94} side={DoubleSide} />
  </mesh>
}

/** Entire context remains in the persisted site frame, including its vertical datum. */
function SiteContext({ snapshot, context, sun }: Pick<WalkthroughWorldProps, 'snapshot' | 'context' | 'sun'>) {
  const { placement, geometry } = snapshot
  const sections = geometry.contextSections
  const below = context ? Math.min(...context.levels.map(level => level.scene.placement.position[1] + level.scene.geometry.floor.elevation - level.scene.geometry.floor.thickness)) : sections.belowTop
  // Keep the surrounding building above the slab rather than coplanar with
  // its underside. The architectural ceiling carries the level's light map.
  const above = Math.max(...(context?.levels.map(level => level.scene) ?? [snapshot]).map(scene =>
    scene.placement.position[1] + (scene.apartment.floorRegions?.length
      ? Math.max(...scene.apartment.floorRegions.map(region => region.ceilingElevation))
      : scene.geometry.ceiling.elevation) + scene.geometry.ceiling.thickness))
  const groundHoles = useMemo(() => context || snapshot.apartment.floorRegions?.length ? (context?.levels.map(level => level.scene) ?? [snapshot]).map(scene => {
    const placement = scene.placement, cos = Math.cos(placement.rotationY), sin = Math.sin(placement.rotationY)
    return scene.apartment.perimeter.map(([x, z]): Point2D => [placement.position[0] + cos * x + sin * z, placement.position[2] - sin * x + cos * z])
  }) : undefined, [context, snapshot])
  return <group rotation={[0, -placement.rotationY, 0]}>
    <group position={[-placement.position[0], -placement.position[1], -placement.position[2]]}>
      <SiteLandscape sun={sun} buildings={snapshot.buildings} roads={snapshot.roads} parcel={snapshot.parcel} holes={groundHoles} />
      <NeighborDetails buildings={snapshot.buildings} altitude={sun.altitude} />
      {snapshot.buildings.map(building => building.isTarget ? <group key={building.id}>
        <Volume polygon={building.footprint} holes={building.holes} base={building.groundOffset}
          height={below - building.groundOffset} color="#d4ceb9" />
        {!context && [sections.before, sections.after].map((polygon, index) => <Volume key={index} polygon={polygon}
          base={sections.belowTop} height={building.groundOffset + building.height - sections.belowTop} color="#d4ceb9" />)}
        <Volume polygon={context ? building.footprint : sections.apartmentBand} holes={context ? building.holes : undefined} base={above}
          height={building.groundOffset + building.height - above} color="#d4ceb9" />
      </group> : <Volume key={building.id} polygon={building.footprint} holes={building.holes}
        base={building.groundOffset} height={building.height} color={neighborFinish(building).plaster} />)}
    </group>
  </group>
}

class ModelBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

function ModelPlaceholder({ asset, failed = false }: { asset: SceneAsset; failed?: boolean }) {
  return <group name={failed ? 'unavailable-model-placeholder' : 'loading-model-placeholder'}>
    <mesh position={[0, asset.dimensions[1] / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={asset.dimensions} />
      <meshStandardMaterial color={failed ? '#b88d65' : '#a0a995'} roughness={.9} transparent opacity={.7} />
    </mesh>
    <mesh position={[0, asset.dimensions[1] / 2, 0]}>
      <boxGeometry args={asset.dimensions.map(value => value + .002) as [number, number, number]} />
      <meshBasicMaterial color={failed ? '#815329' : '#dce5d2'} wireframe />
    </mesh>
  </group>
}

function PlacedObject({ inset, fixture, asset, projectId, preview }: { inset?: [number, number]; fixture: Fixture; asset: SceneAsset; projectId: string; preview: boolean }) {
  const url = projectModelUrl(asset.url, projectId)
  const fallback = <ModelPlaceholder asset={asset} failed />
  return <group name={fixture.id} scale={fixtureScale(fixture, asset)} position={fixture.position} rotation={[0, fixture.rotation, 0]}>
    {url ? <ModelBoundary key={url} fallback={fallback}>
      <Suspense fallback={<ModelPlaceholder asset={asset} />}><FixtureModel url={url} inset={inset} fullHeight={preview} /></Suspense>
    </ModelBoundary> : fallback}
  </group>
}

function ArtificialLighting({ snapshot, enabled, limit = 8 }: { snapshot: ProjectSnapshot; enabled: boolean; limit?: number }) {
  const lighting = snapshot.customization?.lighting
  const lights = useMemo(() => [
    ...(lighting?.lights ?? []).filter(light => light.enabled && light.lumens > 0).map(light => ({ ...light, fixture: false })),
    ...snapshot.fixtures.flatMap(fixture => {
      const position = fixtureLightPosition(fixture)
      return fixture.light?.enabled && fixture.light.lumens > 0 && position ? [{ ...fixture.light, id: fixture.id, position, fixture: true }] : []
    }),
  ].slice(0, limit), [lighting, snapshot.fixtures, limit])
  if (!enabled) return null
  return <group name="saved-design-lights">
    {lights.map(light => <group key={`${light.fixture ? 'fixture' : 'fixed'}-${light.id}`} position={light.position}>
      <pointLight color={kelvinColor(light.kelvin)} intensity={lumensToCandela(light.lumens)} distance={18} decay={2}
        castShadow shadow-mapSize={[256, 256]} shadow-camera-near={.04} shadow-camera-far={18} shadow-bias={-.0001} shadow-normalBias={.015} />
      {!light.fixture && <mesh>
        <sphereGeometry args={[.045, 12, 8]} /><meshBasicMaterial color={kelvinColor(light.kelvin)} />
      </mesh>}
    </group>)}
  </group>
}

function skyIntensity(snapshot: ProjectSnapshot, sun: SolarPosition) {
  return snapshot.customization?.lighting.naturalEnabled === false ? 0 : Math.max(0, Math.min(1, (sun.altitude + 5) / 18))
}

function NaturalLighting({ snapshot, sun, context }: Pick<WalkthroughWorldProps, 'snapshot' | 'sun' | 'context'>) {
  const light = useRef<DirectionalLight>(null)
  const { gl, scene, invalidate } = useThree()
  const bounds = useMemo(() => context ? polygonBounds(context.levels.flatMap(level => {
    const [dx, , dz] = walkLevelOffset(context, level.id)
    const rotation = level.scene.placement.rotationY - snapshot.placement.rotationY
    const c = Math.cos(rotation), s = Math.sin(rotation)
    return level.scene.apartment.perimeter.map(([x, z]): Point2D => [c * x + s * z + dx, -s * x + c * z + dz])
  })) : apartmentBounds(snapshot.apartment), [snapshot.apartment, snapshot.placement, context])
  const minY = context ? Math.min(...context.levels.map(level => walkLevelOffset(context, level.id)[1] + level.scene.geometry.floor.elevation)) : snapshot.geometry.floor.elevation
  const maxY = context ? Math.max(...context.levels.map(level => walkLevelOffset(context, level.id)[1] + level.scene.geometry.ceiling.elevation)) : snapshot.geometry.ceiling.elevation
  const daylight = sun.isDaylight && snapshot.customization?.lighting.naturalEnabled !== false
  const skyLight = skyIntensity(snapshot, sun)
  const target = useMemo(() => {
    const object = new Object3D()
    object.position.set(bounds.center[0], (minY + maxY) / 2, bounds.center[1])
    return object
  }, [bounds, minY, maxY])
  const direction = siteDirectionInProject(snapshot, sun.direction)

  useEffect(() => {
    const environment = new RoomEnvironment()
    const generator = new PMREMGenerator(gl)
    const output = generator.fromScene(environment, .04)
    const previous = scene.environment
    scene.environment = output.texture
    environment.dispose()
    generator.dispose()
    invalidate()
    return () => { scene.environment = previous; output.dispose() }
  }, [gl, scene, invalidate])

  useLayoutEffect(() => {
    const previous = scene.environmentIntensity
    scene.environmentIntensity = .031 + skyLight * .127
    invalidate()
    return () => { scene.environmentIntensity = previous }
  }, [skyLight, scene, invalidate])

  useLayoutEffect(() => {
    const source = light.current
    if (!source) return
    source.updateMatrixWorld(true)
    target.updateMatrixWorld(true)
    source.shadow.updateMatrices(source)
    const camera = source.shadow.camera
    const corners: Vector3[] = []
    for (const x of [bounds.min[0], bounds.max[0]]) for (const z of [bounds.min[1], bounds.max[1]]) {
      for (const y of [minY, maxY + .3]) {
        corners.push(new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse))
      }
    }
    // Shadow resolution belongs to the receiving apartment; upstream buildings
    // still cast into this frustum, even though they are outside the plan bounds.
    camera.left = Math.min(...corners.map(point => point.x)) - 1.5
    camera.right = Math.max(...corners.map(point => point.x)) + 1.5
    camera.bottom = Math.min(...corners.map(point => point.y)) - 1.5
    camera.top = Math.max(...corners.map(point => point.y)) + 1.5
    camera.updateProjectionMatrix()
    source.shadow.needsUpdate = true
    invalidate()
  }, [bounds, snapshot, sun, target, invalidate, minY, maxY])

  const color = new Color('#ffaf63').lerp(new Color('#fff1d5'), Math.min(1, Math.max(0, sun.altitude / 35)))
  return <>
    <primitive object={target} />
    <WalkSky sun={sun} rotationY={snapshot.placement.rotationY} />
    <ambientLight color={daylight ? '#fff5e8' : '#b0c7f5'} intensity={.07 + skyLight * .23} />
    <hemisphereLight args={['#e0ecff', '#f7e3c9', .12 + skyLight * .48]} />
    <directionalLight ref={light} target={target} position={[target.position.x + direction[0] * 300, target.position.y + direction[1] * 300, target.position.z + direction[2] * 300]}
      intensity={daylight ? 5.2 * Math.min(1, sun.altitude / 8) : 0} color={color} castShadow={daylight}
      shadow-mapSize={[2048, 2048]} shadow-camera-near={.1} shadow-camera-far={700}
      shadow-bias={-.000015} shadow-normalBias={.006} shadow-radius={1.7} />
  </>
}

/** Camera motion does not change this static world's shadow casters or lights. */
function useStaticShadows({ snapshot, sun, artificialLights, doorStates, context }: WalkthroughWorldProps) {
  const { gl, invalidate } = useThree()
  useLayoutEffect(() => {
    const previous = gl.shadowMap.autoUpdate
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    invalidate()
    return () => { gl.shadowMap.autoUpdate = previous; gl.shadowMap.needsUpdate = true }
  }, [gl, invalidate])
  useLayoutEffect(() => {
    gl.shadowMap.needsUpdate = true
    invalidate()
  }, [gl, invalidate, snapshot, sun, artificialLights, doorStates, context])
}

// Pose/minimap updates occur ten times per second in the parent. Stable scene
// inputs should not rebuild the entire apartment's React mesh tree each time.
function ApartmentInterior({ snapshot, doorStates, levelId, sun }: Pick<WalkthroughWorldProps, 'snapshot' | 'doorStates' | 'sun'> & { levelId?: string }) {
  const { apartment, geometry, customization } = snapshot
  const assetMap = useMemo(() => new Map(snapshot.assets.map(asset => [asset.id, asset])), [snapshot.assets])
  const touringCustomization = useMemo<DesignCustomization>(() => ({
    ...(customization ?? defaultDesignCustomization()),
    // Door interactions apply immediately to both geometry and collision. Never
    // mutate the saved version or animate beyond its current collision state.
    doors: Object.fromEntries(apartment.doors.map(door => [door.id, {
      style: door.appearance ?? 'panel',
      color: door.finish === 'blue-gray' ? '#d0d5ca' : '#b7c0b6',
      ...customization?.doors[door.id],
      ...(apartment === previewApartment && door.id === 'bathroom-entry' && { color: '#426e99' }),
      openness: resolveWalkDoorOpenness(doorStates, levelId ? walkEntityId(levelId, door.id) : door.id, customization?.doors[door.id]?.openness ?? 1),
    }])),
  }), [apartment, customization, doorStates, levelId])
  const doors = useMemo(() => Object.fromEntries(apartment.doors.map(door => [door.id, touringCustomization.doors[door.id].openness])), [apartment.doors, touringCustomization])
  return <>
    <InteriorLight snapshot={snapshot} doors={doors} daylight={skyIntensity(snapshot, sun)}>
      <ApartmentSurfaces apartment={apartment} floor={geometry.floor} ceiling={geometry.ceiling} customization={customization} includeCeiling />
      {apartment.balcony && <Floor polygon={apartment.balcony.polygon} color="#c1c3b6" elevation={geometry.floor.elevation}
        thickness={geometry.floor.thickness} finish="balcony" />}
      {apartment.walls.map(wall => <Wall key={wall.id} wall={wall} doors={apartment.doors.filter(door => door.wallId === wall.id)}
        windows={apartment.windows.filter(window => window.wallId === wall.id)} cutaway={false} customization={touringCustomization} />)}
      <ArchitecturalDetails apartment={apartment} cutaway={false} />
    </InteriorLight>
    {fittedT3(apartment) && <ServiceDetails apartment={apartment} fixtures={snapshot.fixtures} cutaway={false} />}
    {snapshot.fixtures.map(fixture => {
      const asset = assetMap.get(fixture.assetId)
      return asset ? <PlacedObject inset={worktopInset(snapshot, fixture)} key={fixture.id} fixture={fixture} asset={asset} projectId={snapshot.project.id} preview={apartment === previewApartment || fittedT3(apartment)} /> : null
    })}
  </>
}

export const WalkthroughWorld = memo(function WalkthroughWorld({ snapshot, sun, artificialLights, doorStates, context, reference }: WalkthroughWorldProps) {
  useStaticShadows({ snapshot, sun, artificialLights, doorStates, context })
  const active = context?.levels.find(level => level.id === context.activeLevelId)
  return <>
    <NaturalLighting snapshot={snapshot} sun={sun} context={context} />
    <SiteContext snapshot={snapshot} context={context} sun={sun} />
    {reference && <>
      <DemoPendant on={artificialLights} />
      <DemoBalcony />
      <ServiceDetails apartment={snapshot.apartment} fixtures={snapshot.fixtures} cutaway={false} />
    </>}
    {context ? context.levels.map((level, index) => <group key={level.id} name={`walk-level-${level.id}`} position={walkLevelOffset(context, level.id)}
      rotation={[0, level.scene.placement.rotationY - snapshot.placement.rotationY, 0]}>
      <ApartmentInterior sun={sun} snapshot={level.scene} doorStates={doorStates} levelId={level.id} />
      <ArtificialLighting snapshot={level.scene} enabled={artificialLights} limit={Math.floor(8 / context.levels.length) + (index < 8 % context.levels.length ? 1 : 0)} />
    </group>) : <><ApartmentInterior sun={sun} snapshot={snapshot} doorStates={doorStates} /><ArtificialLighting snapshot={snapshot} enabled={artificialLights} /></>}
    {context?.connections.map((connection, index) => connection.geometry && <Staircase key={connection.id ?? index} geometry={connection.geometry} yOffset={-(active?.elevation ?? 0)} />)}
  </>
})
