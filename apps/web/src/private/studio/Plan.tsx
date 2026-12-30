import { doorLeafSpan, fixtureDimensions, type Fixture, type HomeSurvey, type Point2D, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { polygonCentroid } from '@t3-designer/geometry'
import { useUnits } from '../../lib/useUnits'
import { useLocale } from '../../i18n/useLocale'
import { metres, planDimensions } from '../survey/measurements'
import { surveyCopy } from '../survey/copy'
import { KitchenOverlay } from '../survey/KitchenPlan'
import { extent, footprint, measuredSpan, type Apartment } from './spatial'
import { useRooms } from './useRooms'
import './dossier.css'

type Props = {
  scene: ProjectSnapshot; survey?: HomeSurvey; fixtures?: Fixture[]; selected?: string
  change?: (roomId: string) => void; dimensions?: boolean; mini?: boolean
}
const paper = '#fbfaf7', stroke = '#364441'
const points = (polygon: Point2D[]) => polygon.map(([x, z]) => [x * 100, z * 100].join(',')).join(' ')

function openingTransform(apartment: Apartment, opening: { wallId: string; offset: number }) {
  const wall = apartment.walls.find(w => w.id === opening.wallId)
  if (!wall) return
  const [x, z] = wall.from, angle = Math.atan2(wall.to[1] - z, wall.to[0] - x)
  return `translate(${x * 100} ${z * 100}) rotate(${angle * 180 / Math.PI}) translate(${opening.offset * 100} 0)`
}

function Furniture({ scene, fixtures, mini }: Pick<Props, 'scene' | 'mini'> & { fixtures: Fixture[] }) {
  const assets = new Map(scene.assets.map(asset => [asset.id, asset]))
  return fixtures.map(f => {
    const asset = assets.get(f.assetId)
    if (!asset) return null
    const [x, y, z] = f.position, [w, h, d] = fixtureDimensions(f, asset.dimensions)
    if (y - scene.geometry.floor.elevation > 1 || h < .035) return null
    const bed = /brimnes|fagelfjallet|cameron|bed|cama/i.test(f.assetId + ' ' + f.label)
    const sofa = /sofa|sofá|klippan|couchie/i.test(f.assetId + ' ' + f.label)
    const width = w * 100, depth = d * 100
    return <g key={f.id} transform={`translate(${x * 100} ${z * 100}) rotate(${-f.rotation * 180 / Math.PI})`}
      fill={mini ? '#d0bfa5' : '#fffdf9'} stroke={mini ? '#afa393' : '#b8b2a7'} strokeWidth={mini ? 4 : 1.55} opacity=".86">
      <rect x={-width / 2} y={-depth / 2} width={width} height={depth}
        rx={/twins|gladom|marius/.test(f.assetId) ? Math.min(width, depth) / 2 : sofa ? 10 : 4} />
      {bed && depth > 80 && <><path d={`M${-width / 2} ${43 - depth / 2}h${width}`} />
        {[-1, 1].map(s => <rect key={s} x={s * width / 4 - width * .21} y={6 - depth / 2} width={width * .42} height="30" rx="6" />)}</>}
      {sofa && width > 50 && depth > 30 && <path d={`M${-width / 2 + 20} ${depth / 2}v${-depth + 19}h${width - 40}v${depth - 19}M0 ${-depth / 2 + 19}v${depth - 19}`} fill="none" />}
    </g>
  })
}

function Measures({ apartment, survey, size }: { apartment: Apartment; survey?: HomeSurvey; size: number }) {
  const units = useUnits()
  const format = (v: number) => units.formatDimensions([v], 'compact')
  const box = extent(footprint(apartment))
  const values = survey && metres(survey)
  const spans: { x: number; y: number; length: number; text: string; vertical: boolean }[] = []
  if (survey) {
    for (const room of apartment.rooms) {
      const keys = planDimensions[room.id]
      if (!keys || !['living', 'kitchen', 'bedroom-1', 'bedroom-2'].includes(room.id)) continue
      const { x1, x2, z1, z2 } = extent(room.polygon)
      const width = measuredSpan(survey, values, keys[0], x2 - x1, format)
      const depth = measuredSpan(survey, values, keys[1], z2 - z1, format)
      const north = room.id.startsWith('bedroom')
      spans.push({ x: (x1 + x2 - width.length) * 50, y: (north ? box.z1 * 100 - 36 : box.z2 * 100 + 36),
        length: width.length * 100, text: width.text, vertical: false })
      if (room.id !== 'bedroom-1') spans.push({
        x: room.id === 'kitchen' ? x1 * 100 - 38 : x2 * 100 + (room.id === 'living' ? 45 : 35),
        y: (z1 + z2 + depth.length) * 50, length: depth.length * 100, text: depth.text, vertical: true,
      })
    }
  }
  if (!spans.length) spans.push(
    { x: box.x1 * 100, y: box.z1 * 100 - size * 2, length: (box.x2 - box.x1) * 100, text: '∼ ' + format(box.x2 - box.x1), vertical: false },
    { x: box.x2 * 100 + size * 2, y: box.z2 * 100, length: (box.z2 - box.z1) * 100, text: '∼ ' + format(box.z2 - box.z1), vertical: true },
  )
  return <g fill="#64726e" textAnchor="middle" fontSize={size} fontWeight="550">{spans.map(({ x, y, length, text, vertical }, i) => {
    const labelWidth = (text.length * .56 + 1) * size
    return <g key={i} transform={`translate(${x} ${y}) rotate(${vertical ? -90 : 0})`}>
      <path d={`M0 -7v14M0 0H${length}m0 -7v14`} fill="none" stroke="#8f9b94" strokeWidth="1.6" />
      <rect x={(length - labelWidth) / 2} y={-size * .68} width={labelWidth} height={size * 1.36} fill={paper} />
      <text x={length / 2} y={size * .33}>{text}</text>
    </g>
  })}</g>
}

export function Plan({ scene, survey, selected, change, dimensions = true, mini = false, fixtures = scene.fixtures }: Props) {
  const { locale } = useLocale(), units = useUnits()
  const apartment = scene.apartment, { rooms, name } = useRooms(apartment)
  const service = survey?.inputs.bathAisleWidth && metres(survey)
  const fittedWalls = service || survey?.inputs.boilerReturnLength
  const { x1, x2, z1, z2 } = extent(footprint(apartment))
  const size = Math.max(x2 - x1, z2 - z1) * 1.8
  const padding = dimensions && !mini ? size * 3.55 : 13
  const viewport = [x1 * 100 - padding, z1 * 100 - padding, (x2 - x1) * 100 + padding * 2, (z2 - z1) * 100 + padding * 2]
  return <svg viewBox={viewport.join(' ')} role={change ? 'group' : 'img'} aria-hidden={mini || undefined}
    aria-label={{ es: 'Planta del departamento', en: 'Apartment plan', fr: 'Plan du logement' }[locale]} className={'planSvg' + (mini ? ' mini' : '')}>
    {rooms.map(room => <polygon key={room.id} points={points(room.polygon)}
      fill={selected === room.id ? '#ffd3b5' : room.id === 'bathroom' ? '#d9e7ea' : room.id === 'living' || room.id.startsWith('bedroom') ? '#f1e7d8' : '#e6e5df'}
      className={change ? 'target' : ''} role={change ? 'button' : undefined} tabIndex={change ? 0 : undefined}
      aria-label={name(room.id)} aria-pressed={change ? selected === room.id : undefined}
      onKeyDown={event => { if (change && ['Enter', ' '].includes(event.key)) { event.preventDefault(); change(room.id) } }}
      onClick={() => change?.(room.id)} />)}
    <g pointerEvents="none">
      <Furniture scene={scene} fixtures={fixtures} mini={mini} />
      <KitchenOverlay scene={scene} fixtures={fixtures} />
      {apartment.walls.filter(w => !w.baseElevation).map(w => <line key={w.id} x1={w.from[0] * 100} y1={w.from[1] * 100}
        x2={w.to[0] * 100} y2={w.to[1] * 100} stroke={stroke} strokeWidth={fittedWalls || w.id === 'kitchen-return' ? w.thickness * 100 : w.kind === 'exterior' ? 11 : 8}
        strokeLinecap={(fittedWalls && w.kind === 'interior') || w.id === 'kitchen-return' ? 'butt' : 'square'} />)}
      {apartment.balcony && <polygon points={points(apartment.balcony.polygon)} stroke={stroke} strokeWidth="3" fill="none" />}
      {apartment.windows.map(w => <g key={w.id} transform={openingTransform(apartment, w)}>
        <rect x="0" y="-6" width={w.width * 100} height="12" fill="#afc7d0" />
        <path d={'M0 0h' + w.width * 100} stroke={paper} strokeWidth={3} />
      </g>)}
      {apartment.doors.map(d => {
        const leaf = doorLeafSpan(d), width = leaf.width * 100
        return <g key={d.id} transform={openingTransform(apartment, d)}>
          <rect x="0" y={service ? -9 : -6} width={d.width * 100} height={service ? 18 : 12} fill={paper} />
          {!mini && d.appearance !== 'passage' && <g transform={`translate(${leaf.hinge * 100} 0) scale(${d.hinge === 'end' ? -1 : 1} ${d.opensToward || 1})`}>
            <path d={`M0 0v${width}A${width} ${width} 0 0 0 ${width} 0`} stroke="#838b81" strokeWidth="1.85" fill="none" />
          </g>}
        </g>
      })}
      {!mini && rooms.map(room => {
        const [x, z] = polygonCentroid(room.polygon), box = extent(room.polygon)
        const small = (box.x2 - box.x1) * 100 < size * 9 || (box.z2 - box.z1) * 100 < size * 6.5
        const title = room.id === 'living' && survey ? { es: 'Living', en: 'Living', fr: 'Séjour' }[locale] : name(room.id)
        const aisle = service && room.id === 'bathroom' && dimensions
        const font = Math.min(size * 1.22, (box.x2 - box.x1) * 155 / title.length)
        return <g key={room.id} transform={`translate(${x * 100} ${z * 100})`} fill={selected === room.id ? '#7b3713' : '#24302e'} textAnchor="middle"
          stroke={selected === room.id ? '#ffd3b5' : paper} strokeWidth="5" paintOrder="stroke">
          <text y={small ? size * .33 : -4} fontWeight="680" fontSize={small ? Math.min(font, size * 1.06) : font}>{title}</text>
          {!small && <text y={size * 1.15} fontWeight="550" fontSize={aisle ? size * .72 : size}>
            {aisle && service ? surveyCopy(locale).bathAisle + ' ' + units.formatDimensions([service.bathAisleWidth, service.bathAisleLength], 'compact')
              : units.formatArea(room.reportedArea)}
          </text>}
        </g>
      })}
      {dimensions && !mini && <Measures apartment={apartment} survey={survey} size={size} />}
    </g>
  </svg>
}
