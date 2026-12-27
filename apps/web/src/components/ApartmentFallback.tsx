import { useEffect, useId, useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react'
import { apartmentBounds, polygonBounds, segmentWall, wallRotation } from '@t3-designer/geometry'
import { fixtureDimensions, type Apartment, type Fixture, type Point2D, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { SITE_BUILDINGS } from '../data/building-site'
import { siteDirectionToApartment, siteToApartment, type Point3 } from '../data/apartment-placement'
import { demoAssets, demoFixtureCatalog } from '../data/demo-catalog'
import { printWallSpans } from '../data/demo-decor'
import { currentFixtures } from '../data/current-state'
import { movableDemoFixture } from '../lib/demo-layout'
import { useResolvedTheme } from '../lib/theme'
import { useLocale } from '../i18n/useLocale'
import { wardrobeSlot } from '../lib/wardrobe-slot'
import type { ApartmentSceneProps } from './ApartmentScene'
import { apartmentBackdrop, selectionColor } from './apartment-backdrop'
import { path, useFallbackView, type FallbackLabels, type Projection } from './useFallbackView'

const demoCategories = new Map(demoFixtureCatalog.map(entry => [entry.fixture.id, entry.category]))

export type SchematicView = Pick<ReturnType<typeof useFallbackView>, 'camera' | 'scale' | 'bounds' | 'zoom' | 'zoomBy' | 'fit'>
type DrawingControls = {
  onView?: (view: SchematicView) => (() => void) | void
  focusRoomId?: string
  showGrid?: boolean
}
type PlanProps = DrawingControls & {
  apartment: Apartment
  assets: Pick<ProjectSnapshot['assets'][number], 'id' | 'dimensions'>[]
  fixtures: Fixture[]
  top: boolean
  cutaway?: boolean
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  onMove?: (id: string, position: Point3) => void
  showContext?: boolean
  sun?: ApartmentSceneProps['sun']
  overlay?: FallbackLabels
  customization?: ProjectSnapshot['customization']
}

export function ApartmentFallback(props: ApartmentSceneProps & FallbackLabels) {
  const { apartment, view, fixtures = currentFixtures, showFixtures = true, editing, cutaway, focusRoomId, showContext, sun } = props
  return <Drawing key={view.revision} apartment={apartment} assets={demoAssets} fixtures={showFixtures ? fixtures : []}
    top={view.mode === 'top'} cutaway={cutaway} focusRoomId={focusRoomId} showContext={showContext} sun={sun}
    overlay={props} {...(editing?.enabled && { selectedId: editing.selectedId, onSelect: editing.onSelect, onMove: editing.onMove })} />
}

/** Project mode uses only the supplied snapshot. Selecting a schematic object
 * hands control back to the editor without opening any private model URLs. */
export function FloorPlanFallback({ scene, mode, cutaway, selectedId, onSelect, ...controls }: DrawingControls & {
  scene: ProjectSnapshot; mode: '3d' | 'top'; cutaway?: boolean; selectedId: string | null; onSelect?: (id: string | null) => void
}) {
  return <Drawing key={mode + ':' + (controls.focusRoomId ?? '')} {...controls} apartment={scene.apartment} assets={scene.assets} fixtures={scene.fixtures} top={mode === 'top'}
    cutaway={cutaway} selectedId={selectedId} onSelect={onSelect} customization={scene.customization} />
}

function local([x, z]: Point2D, angle: number, along: number, across: number): Point2D {
  const c = Math.cos(angle), s = Math.sin(angle)
  return [x + c * along + s * across, z - s * along + c * across]
}

function Block({ camera, center, size: [width, height, depth], base, angle, color, selected }: {
  camera: Projection; center: Point2D; size: Point3; base: number; angle: number; color: string; selected?: boolean
}) {
  const x = width / 2, z = depth / 2
  const corners = [[-x, -z], [x, -z], [x, z], [-x, z]].map(([a, b]) => local(center, angle, a, b))
  const top = corners.map(point => camera.at(point, base + height))
  return <g fill={selected ? selectionColor : color} stroke={selected ? '#87390f' : '#475471'} strokeOpacity={selected ? 1 : .35} strokeWidth={selected ? .035 : .011} strokeLinejoin="round">
    {camera.rise > .001 && corners.map((a, i) => {
      const j = (i + 1) % corners.length
      if (top[j][0] > top[i][0]) return null
      const d = path([top[i], top[j], camera.at(corners[j], base), camera.at(a, base)]) + 'Z'
      return <g key={i}><path d={d} /><path d={d} fill="#162745" opacity={i % 2 ? .27 : .13} /></g>
    })}
    <path d={path(top) + 'Z'} />
  </g>
}

function PlanObject({ fixture, size, camera, scale, selectedId, onSelect, onMove }: Pick<PlanProps, 'selectedId' | 'onSelect' | 'onMove'> & {
  fixture: Fixture; size: Point3; camera: Projection; scale: number
}) {
  const [x, y, z] = fixture.position
  const movable = onMove && movableDemoFixture(fixture)
  const drag = useRef<{ id: number; x: number; y: number; cancel: () => void } | null>(null)
  useLayoutEffect(() => () => drag.current?.cancel(), [fixture, movable, camera, scale])
  function down(event: PointerEvent<SVGGElement>) {
    if (!onSelect || !event.isPrimary || event.button !== 0) return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.closest<HTMLElement>('[tabindex]')?.focus({ preventScroll: true })
    onSelect?.(fixture.id)
    if (!movable) return
    const node = event.currentTarget, id = event.pointerId
    const controller = new AbortController()
    const { signal } = controller
    function cancel() {
      drag.current = null
      controller.abort()
      node.removeAttribute('transform')
      if (node.hasPointerCapture(id)) node.releasePointerCapture(id)
    }
    node.setPointerCapture(id)
    drag.current = { id, x: event.clientX, y: event.clientY, cancel }
    // Cancel before the inspector or expanded viewer handles Escape. A second
    // touch transfers the gesture to the camera without moving any objects.
    window.addEventListener('keydown', key => {
      if (key.key !== 'Escape') return
      key.preventDefault()
      key.stopPropagation()
      cancel()
    }, { capture: true, signal })
    window.addEventListener('blur', cancel, { signal })
    window.addEventListener('pointerdown', cancel, { capture: true, signal })
  }
  function preview(event: PointerEvent<SVGGElement>) {
    if (drag.current?.id !== event.pointerId) return
    const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y
    if (Math.hypot(dx, dy) < 4) {
      event.currentTarget.removeAttribute('transform')
      return
    }
    const [east, south] = camera.groundDelta(dx / scale, dy / scale)
    const position: Point3 = [Math.round((x + east) * 10) / 10, y, Math.round((z + south) * 10) / 10]
    const delta = camera.at([position[0] - x, position[2] - z])
    event.currentTarget.setAttribute('transform', `translate(${delta.join(' ')})`)
    return position
  }
  function finish(event: PointerEvent<SVGGElement>) {
    if (drag.current?.id === event.pointerId) drag.current.cancel()
  }
  return <g className={movable ? 'movable-fixture' : onSelect ? 'selectable-fixture' : undefined}
    data-selected={selectedId === fixture.id || undefined}
    onPointerDown={down} onPointerMove={preview}
    onPointerUp={event => {
      const position = preview(event)
      finish(event)
      if (movable && position && (x !== position[0] || z !== position[2])) onMove(fixture.id, position)
    }}
    onPointerCancel={finish} onLostPointerCapture={finish}>
    <Block center={[x, z]} size={size} camera={camera} angle={fixture.rotation} base={y}
      selected={selectedId === fixture.id} color={fixture.mobility === 'movable' ? '#99b5cf' : '#e3e8ec'} />
  </g>
}

function Drawing({ apartment, fixtures, assets, focusRoomId, showGrid = true, onView, top, cutaway = true, showContext, sun, overlay, customization, selectedId, onSelect, onMove }: PlanProps) {
  const { locale } = useLocale()
  // The fallback already dims the entire SVG at night.
  const theme = useResolvedTheme()
  const { background, grid } = apartmentBackdrop[onView ? 'dark' : theme]
  const id = useId()
  const room = apartment.rooms.find(item => item.id === focusRoomId)
  const bounds = room ? polygonBounds(room.polygon) : apartmentBounds(apartment)
  const span = Math.max(bounds.width, bounds.depth, 2) * (showContext && !room ? 1.4 : 1)
  const view = useFallbackView({ top, overlay, angle: .57, tilt: .9,
    center: [bounds.center[0], cutaway ? .35 : 1, bounds.center[1]], reserveTimeline: overlay ? 'apartment' : undefined, onDeselect: onSelect,
    span: [span * (top ? 1.15 : 1.45), span * (top ? 1.08 : cutaway ? 1.13 : 1.36)] })
  const { camera, scale, svgProps } = view
  useEffect(() => onView?.(view), [onView, view])
  const objects = useMemo(() => new Map(assets.map(asset => [asset.id, asset.dimensions])), [assets])
  const openings = [...apartment.doors, ...apartment.windows]
  // Only the public demo is registered in this site's coordinate frame.
  const [east, up, south] = sun ? siteDirectionToApartment(sun.direction) : [0, 0, 0]
  const shadows: string[] = []
  const solids = apartment.walls.flatMap(wall => {
    const angle = wallRotation(wall)
    const visible = cutaway || top ? Math.min(1, wall.height) : wall.height
    const segments = segmentWall(wall, openings).map(({ offset, length, bottom, height }) => {
      // Project each solid interval separately so apertures let light through.
      if (up > 0) {
        const shade = (along: number, elevation: number): Point2D => {
          const [x, z] = local(wall.from, angle, along, 0)
          const factor = Math.min(elevation / up, span * 2)
          return [x - east * factor, z - south * factor]
        }
        shadows.push(path([shade(offset, bottom), shade(offset + length, bottom),
          shade(offset + length, bottom + height), shade(offset, bottom + height)]) + 'Z')
      }
      return { offset, length, bottom, height, color: customization?.wallColors[wall.id] ?? (top ? '#34405b' : '#fdfbf4') }
    })
    for (const window of apartment.windows) {
      if (window.wallId !== wall.id) continue
      segments.push({ offset: window.offset, length: window.width, bottom: top ? 0 : window.sillHeight, height: window.height, color: '#95cded' })
    }
    return segments.flatMap(({ offset, length, bottom, height, color }, index) => {
      if (bottom >= visible) return []
      const center = local(wall.from, angle, offset + length / 2, 0)
      return [{ depth: camera.depth(center), element: <Block key={`wall-${wall.id}-${index}`} camera={camera} angle={angle} center={center}
        size={[length, Math.min(height, visible - bottom), wall.thickness]} base={bottom + (wall.baseElevation ?? 0)} color={color} /> }]
    })
  })
  if (assets === demoAssets && cutaway && !top) {
    for (const [key, span] of printWallSpans(apartment, fixtures)) {
      solids.push({ depth: camera.depth(span.center), element: <Block key={key} camera={camera} {...span} base={1} color="#fdfbf4" /> })
    }
  }
  const slot = customization?.renovations?.wardrobe && wardrobeSlot(apartment)
  if (slot) {
    const center: Point2D = [(slot.west + slot.east) / 2, (slot.north + slot.south) / 2]
    solids.push({ depth: camera.depth(center), element: <Block key="wardrobe" camera={camera} center={center}
      size={[slot.depth, cutaway ? 1 : slot.height, slot.width]} angle={0} base={slot.bottom} color="#e6decb" /> })
  }
  for (const fixture of fixtures) {
    const natural = objects.get(fixture.assetId) ?? fixture.dimensions
    if (!natural) continue
    const size = fixtureDimensions(fixture, natural)
    const [x, , z] = fixture.position
    // Draw rugs first and small tabletop pieces last so both the rug and furniture remain selectable.
    const category = assets === demoAssets && demoCategories.get(fixture.id)
    const layer = category === 'rugs' ? -1 : category === 'decor' || category === 'art' ? 1 : 0
    solids.push({ depth: camera.depth([x, z]) + layer * span * 2, element: <PlanObject key={`object-${fixture.id}`} fixture={fixture} size={size} camera={camera} scale={scale}
      selectedId={selectedId} onSelect={onSelect} onMove={onMove} /> })
  }
  const note = {
    en: 'This plan simplifies furniture and floor levels. Enable WebGL for detailed models and lighting.',
    es: 'El plano simplifica los muebles y desniveles. Activá WebGL para ver los modelos y la iluminación en detalle.',
    fr: 'Ce plan simplifie le mobilier et les niveaux. Activez WebGL pour voir les modèles et l’éclairage en détail.',
  }[locale]
  const label = { en: 'Schematic plan', es: 'Plano esquemático', fr: 'Plan schématique' }[locale]
  return <div className={`fallback-view${sun && !sun.isDaylight ? ' night' : ''}`}>
    <svg {...svgProps} role="img" aria-label={label}>
      <defs>
        <pattern id={`${id}-grid`} patternUnits="userSpaceOnUse" width="1" height="1"><path d="M1 0H0V1" fill="none" stroke={grid} strokeWidth=".012" /></pattern>
        <pattern id={`${id}-wood`} patternUnits="userSpaceOnUse" width=".32" height="1.2">
          <path d="M0 1.2V0H.16V1.2 M.16 .6H.32" stroke="#855225" strokeOpacity=".44" strokeWidth=".007" fill="none"/>
          <rect x=".16" width=".16" height=".6" fill="#ffffec" opacity=".14" />
        </pattern>
        <pattern id={`${id}-tile`} patternUnits="userSpaceOnUse" width=".32" height=".32">
          <path d="M0 .32V0H.32" fill="none" stroke="#fff" strokeWidth=".025" opacity=".44" />
        </pattern>
        <clipPath id={`${id}-floor`}><path d={path(apartment.perimeter) + 'Z'} /></clipPath>
      </defs>
      <rect x="-500" y="-500" width="1000" height="1000" fill={background} />
      <g transform={camera.floor()}>
        {showGrid && <rect x="-500" y="-500" width="1000" height="1000" fill={`url(#${id}-grid)`} />}
        {showContext && SITE_BUILDINGS.map(building => <path key={building.id} d={path(building.footprint.map(([x, z]): Point2D => {
          const [a, , b] = siteToApartment([x, 0, z])
          return [a, b]
        })) + 'Z'} fill="#d5dce7" stroke="#abb8ce" strokeWidth=".04" />)}
        {apartment.balcony && <path d={path(apartment.balcony.polygon) + 'Z'} fill="#afb6c4" stroke="#687485" strokeWidth=".03" />}
        <path d={path(apartment.perimeter) + 'Z'} fill="#efeff0" stroke="#949eae" strokeWidth=".14" />
        {apartment.rooms.map(room => {
          const d = path(room.polygon) + 'Z'
          const finish = customization?.floors[room.id]
          const parquet = finish ? finish.material === 'parquet' : room.id.startsWith('bedroom') || room.id === 'living'
          return <g key={room.id}>
            <path d={d} fill={finish?.color ?? (parquet ? '#ce9e6d' : room.color)} />
            <path d={d} fill={`url(#${id}-${parquet ? 'wood' : 'tile'})`} />
            {focusRoomId === room.id && <path d={d} stroke={selectionColor} strokeWidth=".15" fill={selectionColor} fillOpacity=".12" />}
          </g>
        })}
        {up > 0 && <g clipPath={`url(#${id}-floor)`} opacity={top ? .07 : .15} fill="#122346">
          {shadows.map((d, index) => <path key={index} d={d} />)}
        </g>}
        {top && apartment.doors.map(door => {
          if (door.appearance === 'passage') return null
          const wall = apartment.walls.find(wall => wall.id === door.wallId)!
          const { width, offset, opensToward } = door
          const angle = wallRotation(wall), start = door.hinge === 'start'
          const hinge = local(wall.from, angle, start ? offset : offset + width, 0)
          const closed = local(hinge, angle, start ? width : -width, 0)
          const open = local(hinge, angle, 0, opensToward * width)
          return <g key={door.id} fill="none" stroke="#525d70">
            <path d={path([hinge, open])} strokeWidth=".038" />
            <path d={`M${closed} A${width} ${width} 0 0 ${start === (opensToward === 1) ? 1 : 0} ${open}`} strokeWidth=".014" />
          </g>
        })}
        {apartment.floorOpenings?.map(opening => <path key={opening.id} d={path(opening.polygon) + 'Z'} fill="#8b94a7" stroke="#445165" strokeDasharray=".12 .1" strokeWidth=".025" />)}
      </g>
      {solids.sort((a, b) => a.depth - b.depth).map(item => item.element)}
    </svg>
    <div title={note} className="canvas-fallback">{label}<span className="sr-only"> {note}</span></div>
  </div>
}
