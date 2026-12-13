import { memo, useId } from 'react'
import { apartmentToSite, TARGET_STOREYS, type Point3 } from '../data/apartment-placement'
import { SITE_BUILDINGS, SITE_PARCEL, type BuildingFootprint, type SitePoint } from '../data/building-site'
import { cathedral, cathedralPoint } from '../data/odet'
import { viewerSite } from '../lib/viewer-site'
import { previewApartment, previewPlacement as placement, previewSections } from '../data/demo-preview'
import { roofHeightAt, roofSurfaceFromBuilding } from '../energy/roof-layout'
import type { SolarPosition } from '@t3-designer/scene-model/solar'
import { useLocale } from '../i18n/useLocale'
import type { BuildingSceneProps } from './BuildingScene'
import { path, useFallbackView, type FallbackLabels, type Projection } from './useFallbackView'

type Props = BuildingSceneProps & FallbackLabels & { points: Point3[]; sunPoint?: Point3 }
const target = SITE_BUILDINGS.find(item => item.isTarget)!
const { buildings: district, roads: districtRoads, bridges, water, riverView } = viewerSite
const { before, after } = previewSections
const { bounds, floorElevation, wallHeight } = placement

/** Group visible façades by facing instead of drawing each polygon edge as
 * a separate DOM node. Roof ridges use the same datum as the energy layout. */
function volume(camera: Projection, points: SitePoint[], building: BuildingFootprint, bottom = 0, top = building.height) {
  const roof = roofSurfaceFromBuilding(building)
  const { ridgeAxis: axis, ridgeOffsetM } = roof
  const side = ([x, z]: SitePoint) => -axis[1] * x + axis[0] * z - ridgeOffsetM
  const ridge = top === building.height && roof.riseM > 0
  const shaded: string[] = [], light: string[] = []
  const faces: [SitePoint[], SitePoint[]] = [[], []]
  const height = (a: SitePoint) => ridge ? roofHeightAt(roof, a) : top
  const walls = (ring: SitePoint[]) => {
    const signed = ring.reduce((sum, [x, z], i) => {
      const [x2, z2] = ring[(i + 1) % ring.length]
      return sum + x * z2 - x2 * z
    }, 0)
    ring.forEach((start, i) => {
      const end = ring[(i + 1) % ring.length]
      const a = camera.at(start, bottom), b = camera.at(end, bottom)
      const west = side(start), east = side(end)
      const face = ridge && west < 0 ? 1 : 0
      const edge = [camera.at(start, height(start))]
      faces[face].push(edge[0])
      if (ridge && west * east < 0) {
        const t = west / (west - east)
        const middle = camera.at([start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t], top + roof.riseM)
        faces[0].push(middle)
        faces[1].push(middle)
        edge.push(middle)
      }
      if ((b[0] - a[0]) * signed >= 0) return
      edge.push(camera.at(end, height(end)), b, a)
      const slope = (b[1] - a[1]) / (b[0] - a[0])
      const tone = slope > .04 ? shaded : light
      tone.push(path(edge) + 'Z')
    })
  }
  walls(points)
  const openings = building.holes?.map(ring => path(ring.map(p => camera.at(p, top))) + 'Z').join('') ?? ''
  return {
    dark: shaded.join(''), light: light.join(''),
    roof: path(faces[0]) + 'Z' + openings, other: faces[1].length ? path(faces[1]) + 'Z' : undefined,
  }
}

function Ground({ camera, sun }: { camera: Projection; sun: SolarPosition }) {
  const [dx, dy, dz] = sun.direction
  return <g transform={camera.floor()}>
    {districtRoads.map(road => <path key={road.id} d={path(road.points)} stroke={road.isPath ? '#e5e6eb' : '#c1c6d1'} strokeWidth={road.width} fill="none" strokeLinejoin="round" />)}
    <path d={water.map(ring => path(ring) + 'Z').join('')} fillRule="evenodd" fill="#488a9b" stroke="#847f75" strokeWidth=".55" />
    {bridges.map(({ a, b, width }) => <path key={a[1]} d={path([a, b])} stroke="#e9dcc6" strokeWidth={width} />)}
    <path d={path(SITE_PARCEL.footprint) + 'Z'} fill="#e1e4dc" stroke="#bcc3b3" strokeWidth=".08" />
    {/* As in the WebGL scene, hiding neighbors never removes solar obstacles.
        These ground projections approximate the shadow at eave height. */}
    {sun.isDaylight && <g opacity=".18" fill="#435274">
      {SITE_BUILDINGS.map(building => {
        const reach = Math.min(300, building.height / dy)
        const footprint = building.footprint
        const shifted = footprint.map(([x, z]): SitePoint => [x - dx * reach, z - dz * reach])
        return <g key={building.id}>
          <path d={path(shifted) + 'Z'} />
          <path d={footprint.map((start, i) => {
            const j = (i + 1) % footprint.length
            return path([start, footprint[j], shifted[j], shifted[i]]) + 'Z'
          }).join('')} />
        </g>
      })}
    </g>}
  </g>
}

function Facade({ a, b, camera, base, top, id, blind }: {
  a: SitePoint; b: SitePoint; camera: Projection; base: number; top: number; id: string; blind: boolean
}) {
  const [x, y] = camera.at(a), [x2, y2] = camera.at(b)
  if (x2 <= x || camera.rise < .01) return null
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const columns = blind || length < 4 ? 0 : Math.max(1, Math.floor(length / (length > 20 ? 2.65 : 2.8)))
  return <g transform={`matrix(${(x2 - x) / length} ${(y2 - y) / length} 0 ${-camera.rise} ${x} ${y})`}>
    {Array.from({ length: TARGET_STOREYS }, (_, floor) => {
      const y = 2.05 + floor * 2.91
      if (y - 1 < base || y + 1 > top) return null
      return <g key={floor}>
        <rect x={0} y={y - 1.28} width={length} height=".17" fill="#998676" opacity=".53" />
        <rect x={0} y={y - 1.15} width={length} height=".11" fill="#fffdf8" />
        {Array.from({ length: columns }, (_, column) => {
          const staircase = length > 20 && column % 5 === 2
          const x = length * (column + .5) / columns
          return staircase && !floor
            ? <rect key={column} x={x - .5} y={0} width="1" height="2.15" rx=".13" fill="#495467" stroke="#fdf2e8" strokeWidth=".1" />
            : <use key={column} href={`#${id}-window`} transform={`translate(${x} ${y}) scale(${staircase ? '.67 .62' : 1})`} />
        })}
      </g>
    })}
    <rect x={0} y={top - .42} width={length} height=".26" fill="#84796c" opacity=".65" />
    <rect x={0} y={top - .18} width={length} height=".18" fill="#fff8ec" />
  </g>
}

function Target({ camera, cutaway, id }: Pick<Props, 'cutaway'> & { camera: Projection; id: string }) {
  const cut = cutaway !== 'none'
  const floor = floorElevation - .14
  const sections = [{ points: target.footprint, base: 0, top: cut ? floor : target.height }]
  if (cutaway === 'apartment') sections.push(...[before, after].map(points => ({ points, base: floor, top: target.height })))
  const roomPoint = ([x, z]: SitePoint) => camera.site(apartmentToSite([x, .04, z]))
  const front = (x: number, y: number) => camera.site(apartmentToSite([x, y, bounds.maxZ + .2]))
  return <>
    {sections.map(({ points, base, top }, i) => {
      const { light, dark, roof, other } = volume(camera, points, target, base, top)
      return <g key={i}>
        <path d={light} fill={`url(#${id}-stone)`} />
        <path d={dark} fill="#bcb8b5" />
        {points.map((a, index) => <Facade key={index} a={a} b={points[(index + 1) % points.length]} id={id} base={base} top={top} camera={camera} blind={points === target.footprint && index === 1} />)}
        <path d={roof} fill={top === floor ? '#dedce0' : '#59647a'} stroke="#454f63" strokeWidth=".08" />
        {other && <path d={other} fill="#465268" stroke="#3b455b" strokeWidth=".08" />}
        {top !== floor && <path d={roof + (other ?? '')} fill={`url(#${id}-slate)`} />}
      </g>
    })}
    {cut ? <g stroke="#1758ff" strokeWidth=".09">
      {previewApartment.rooms.map(room => <path key={room.id} d={path(room.polygon.map(roomPoint)) + 'Z'} fill={room.color} />)}
      {previewApartment.walls.map(wall => <path key={wall.id} d={path([roomPoint(wall.from), roomPoint(wall.to)])} stroke="#6b7292" strokeWidth={wall.thickness} />)}
      <path d={path(previewApartment.perimeter.map(roomPoint)) + 'Z'} strokeWidth=".16" fill="none" />
    </g> : <path d={path([front(bounds.minX, 0), front(bounds.maxX, 0), front(bounds.maxX, wallHeight), front(bounds.minX, wallHeight)]) + 'Z'}
      stroke="#124dff" strokeWidth=".18" fill="#164bff" fillOpacity=".22" />}
  </>
}

function CathedralTowers({ camera }: { camera: Projection }) {
  return [-10.7, 10.7].map(x => {
    const tower = [cathedralPoint(x - 5, 1), cathedralPoint(x + 5, 1), cathedralPoint(x + 5, 11), cathedralPoint(x - 5, 11)]
    const { light, dark, roof } = volume(camera, tower, cathedral, 0, 40)
    const tip = camera.at(cathedralPoint(x, 6), 75.4)
    return <g key={x}>
      <path d={dark} fill="#958d81" /><path d={light} fill="#ddd4c4" />
      <path d={roof} fill="#a59a89" />
      {tower.map((point, i) => {
        const a = camera.at(point, 40), b = camera.at(tower[(i + 1) % tower.length], 40)
        return a[0] > b[0] && <path key={i} d={path([a, b, tip]) + 'Z'} fill={i % 2 ? '#a59a89' : '#c7baa5'} />
      })}
    </g>
  })
}

type Frame = { x: number; y: number; width: number; height: number }
const Massing = memo(function Massing({ camera, cutaway, id, showNeighbors, solarLayout, x, y, width, height }: Pick<Props, 'cutaway' | 'showNeighbors' | 'solarLayout'> & Frame & { camera: Projection; id: string }) {
  // Cull in projected metres before constructing paths for offscreen blocks.
  const visible = (building: BuildingFootprint) => {
    if (building.isTarget) return true
    const top = building === cathedral ? 75.4 : building.height + 5
    let left = Infinity, right = -Infinity, upper = Infinity, lower = -Infinity
    for (const point of building.footprint) {
      const [u, v] = camera.at(point)
      left = Math.min(left, u)
      right = Math.max(right, u)
      upper = Math.min(upper, v - camera.rise * top)
      lower = Math.max(lower, v)
    }
    return right >= x && left <= x + width && lower >= y && upper <= y + height
  }
  const sorted = (showNeighbors ? district.filter(visible) : [target]).map(building => ({
    building, depth: building.footprint.reduce((sum, point) => sum + camera.depth(point), 0) / building.footprint.length,
  })).sort((a, b) => a.depth - b.depth)
  return sorted.map(({ building, depth }) => {
    if (building.isTarget) return <g key={building.id}>
      <Target camera={camera} cutaway={cutaway} id={id} />
      {cutaway === 'none' && solarLayout?.panels.map(panel => <path key={panel.id} d={path(panel.corners.map(camera.site)) + 'Z'} fill="#184985" stroke="#c7dcff" strokeWidth=".07" />)}
    </g>
    const { light, dark, roof, other } = volume(camera, building.footprint, building)
    return <g key={building.id}>
      <path d={dark} fill="#a2abc1" /><path d={light} fill="#edf0f7" />
      <path d={roof} fill="#c6ccdb" fillRule="evenodd" />
      {other && <path d={other} fill="#aeb8ce" />}
      {building === cathedral && <CathedralTowers camera={camera} />}
      <path d={light + dark + roof + (other ?? '')} fill="#e7ecfa" opacity={Math.min(.5, Math.abs(depth) / 125)} />
    </g>
  })
})

function DayArc({ points, sunPoint, camera, id }: Pick<Props, 'points' | 'sunPoint'> & { camera: Projection; id: string }) {
  const [x, y] = sunPoint ? camera.site(sunPoint) : [0, 0]
  return <g>
    {points.length > 1 && <path d={path(points.map(camera.site))} fill="none" stroke="#ffae00" strokeWidth=".13" />}
    {sunPoint && <>
      <circle cx={x} cy={y} r={4.5} fill={`url(#${id}-glow)`} />
      <circle cx={x} cy={y} r={1.4} fill={`url(#${id}-sun)`} />
    </>}
  </g>
}

export function BuildingFallback(props: Props) {
  return <SiteDrawing key={props.view.revision} {...props} />
}

function SiteDrawing(props: Props) {
  const { locale } = useLocale()
  const id = useId()
  const { focusApartment, focusRoof, sun, view, cutaway, showNeighbors, solarLayout, showSunPath, points, sunPoint } = props
  const wide = view.mode === 'district', river = view.mode === 'river'
  const center: Point3 = wide ? [-32, 3, 5] : river ? [riverView.target[0], 1, riverView.target[1]] : focusApartment ? apartmentToSite([bounds.minX + bounds.width / 2, 1.2, bounds.minZ + bounds.depth / 2]) : [0, focusRoof ? target.height : 6, 0]
  const { camera, svgProps, bounds: frame } = useFallbackView({
    top: view.mode === 'top', center, angle: wide ? -.17 : river ? .41 : -.82,
    tilt: wide ? .62 : focusApartment || focusRoof ? .78 : .34,
    span: wide ? [140, 96] : river ? [57, 34] : focusApartment ? [23, 18] : focusRoof ? [58, 38] : [74, 52], overlay: props, reserveTimeline: 'building',
  })
  const note = {
    en: 'This view simplifies façades and ground shadows. Enable WebGL for a more detailed model.',
    es: 'Esta vista simplifica las fachadas y las sombras del suelo. Activá WebGL para ver el modelo en detalle.',
    fr: 'Cette vue simplifie les façades et les ombres au sol. Activez WebGL pour un modèle plus détaillé.',
  }[locale]
  const label = { en: 'Schematic view', es: 'Vista esquemática', fr: 'Vue schématique' }[locale]
  return <div className={`fallback-view${sun.isDaylight ? '' : ' night'}`}>
    <svg {...svgProps} role="img" aria-label={label}>
      <defs>
        <linearGradient id={`${id}-stone`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#fff7ec" /><stop offset="1" stopColor="#dfc5ae" />
        </linearGradient>
        <linearGradient id={`${id}-fade`} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#edf3ff" /><stop offset=".23" stopColor="#f7f8ff" stopOpacity=".5" /><stop offset=".44" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <pattern id={`${id}-slate`} patternUnits="userSpaceOnUse" width=".32" height=".15">
          <path d="M0 .15V0H.32" stroke="#263146" strokeOpacity=".5" strokeWidth=".035" fill="none" />
        </pattern>
        <radialGradient id={`${id}-glow`}><stop stopColor="#ffba00"/><stop offset=".35" stopColor="#ffd042" stopOpacity=".52"/><stop offset="1" stopColor="#ffdf95" stopOpacity="0"/></radialGradient>
        <radialGradient id={`${id}-sun`}><stop stopColor="white"/><stop offset=".56" stopColor="#ffe564"/><stop offset="1" stopColor="#ffb400"/></radialGradient>
        <g id={`${id}-window`}>
          <rect x="-.67" y="-.9" width="1.34" height="1.8" fill="#fdf8f3" />
          <rect x="-.57" y="-.79" width="1.14" height="1.58" fill="#42516a" />
          <path d="M-.57 .62H.57V.79H-.57Z" fill="#283244" />
          <path d="M0 -.79V.79 M-.57 .24H.57" stroke="#e4ecfb" strokeWidth=".05" />
          <path d="M-.61 -.38H.61 M-.61 -.78H.61 M-.57 -.38V-.79 M.57 -.38V-.79 M-.32 -.38V-.79 M.32 -.38V-.79" stroke="#273344" strokeWidth=".06" />
          <path d="M-.74 -.86H.74" stroke="#aaa3a0" strokeWidth=".11" />
        </g>
      </defs>
      <rect x="-500" y="-500" width="1000" height="1000" fill="#d9dde7" />
      <Ground camera={camera} sun={sun} />
      {showSunPath && <circle transform={camera.floor()} r={32} fill="none" stroke="white" strokeWidth=".2" strokeDasharray=".45 .35" />}
      <Massing camera={camera} cutaway={cutaway} id={id} showNeighbors={showNeighbors} solarLayout={solarLayout} {...frame} />
      {!focusApartment && !focusRoof && <rect {...frame} fill={`url(#${id}-fade)`} />}
      {showSunPath && <DayArc points={points} sunPoint={sunPoint} id={id} camera={camera} />}
    </svg>
    <div title={note} className="canvas-fallback">{label}<span className="sr-only"> {note}</span></div>
  </div>
}
