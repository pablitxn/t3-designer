import { doorLeafSpan, fixtureDimensions, type Apartment, type HomeSurvey, type Point2D, type ProjectSnapshot, type SurveyKey } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { type Group, roomName, surveyCopy } from './copy'
import { estimated, planDimensions, readings } from './measurements'
import { roomEdges } from './furnish'
import { KitchenOverlay, KitchenPlan } from './KitchenPlan'

const points = (polygon: Point2D[]) => polygon.map(([x, z]) => [100 * x, 100 * z].join(',')).join(' ')

function Dimension({ start, end, side, vertical, label }: {
  start: number; end: number; side: number; vertical?: boolean; label: string
}) {
  const size = (end - start) * 100
  return <g transform={vertical ? 'translate(' + side * 100 + ' ' + end * 100 + ') rotate(-90)' : 'translate(' + start * 100 + ' ' + side * 100 + ')'}>
    <path d={'M0 0 H' + size + ' M-5 5 l10 -10 M' + (size - 5) + ' 5 l10 -10'} fill="none" stroke="#647677" strokeWidth="1.5" />
    <text x={size / 2} y="-10" className="survey-dimension">{label}</text>
  </g>
}

function Walls({ apartment }: { apartment: Apartment }) {
  return <g pointerEvents="none">{apartment.walls.map(wall => {
    const [x, z] = wall.from, dx = wall.to[0] - x, dz = wall.to[1] - z
    const thickness = wall.thickness * 100
    return <g key={wall.id} transform={'translate(' + x * 100 + ' ' + z * 100 + ') rotate(' + Math.atan2(dz, dx) * 180 / Math.PI + ')'}>
      <line x2={Math.hypot(dx, dz) * 100} stroke={wall.id.startsWith('projection-') ? '#ad643c' : '#293d3d'} strokeWidth={thickness}
        strokeLinecap={wall.id === 'kitchen-return' || wall.id.startsWith('projection-') || wall.id.startsWith('shower-') || wall.id.startsWith('wc-') ? 'butt' : 'square'} strokeDasharray={wall.baseElevation ? '6 4' : undefined} />
      {apartment.windows.filter(item => item.wallId === wall.id).map(item =>
        <g key={item.id} transform={'translate(' + item.offset * 100 + ')'}>
          <rect y={-thickness / 2} width={item.width * 100} height={thickness} fill="#b3d5da" />
          <line x2={item.width * 100} stroke="#407b86" strokeWidth="3" />
        </g>)}
      {apartment.doors.filter(item => item.wallId === wall.id).map(item => {
        const { width, hinge } = doorLeafSpan(item)
        const w = width * 100
        return <g key={item.id} transform={'translate(' + item.offset * 100 + ')'}>
          <rect y={-thickness / 2 - 1} width={item.width * 100} height={thickness + 2} fill="#fcfaf4" />
          {item.appearance !== 'passage' && <g fill="none" stroke="#536762" transform={'translate(' + hinge * 100 + ') scale(' + (item.hinge === 'end' ? -1 : 1) + ' ' + item.opensToward + ')'}>
            <line y2={w} strokeWidth="3" />
            <path d={'M' + w + ' 0 A' + w + ' ' + w + ' 0 0 1 0 ' + w} strokeWidth="1.5" strokeDasharray="4 3" />
          </g>}
        </g>
      })}
    </g>
  })}</g>
}

export function SurveyPlan({ scene, survey, group, onSelect }: {
  scene: ProjectSnapshot; survey: HomeSurvey; group: Group; onSelect: (group: Group) => void
}) {
  const { locale, formatNumber } = useLocale()
  const a = scene.apartment, m = readings(survey)
  const fittedKitchen = survey.inputs.boilerReturnLength && a.walls.some(w => w.id === 'kitchen-return')
  if (fittedKitchen && (group === 'boiler' || group === 'counter')) {
    return <KitchenPlan scene={scene} survey={survey} />
  }
  const value = (key: SurveyKey) => {
    const approx = estimated(survey, key)
    return (approx ? '≈' : '') + formatNumber(m[key], Number.isInteger(m[key]) ? 0 : 1)
  }
  const left = roomEdges(a, 'bedroom-1'), right = roomEdges(a, 'bedroom-2'), living = roomEdges(a, 'living'), k = roomEdges(a, 'kitchen')
  const minZ = Math.min(left.north, right.north)
  const bottom = k.south + .09 + m.balconyDepth / 100
  const kitchenFace = k.south - .09 - m.kitchenWidth / 100
  const assets = new Map(scene.assets.map(asset => [asset.id, asset]))
  const selected = group === 'counter' || group === 'boiler' ? 'kitchen' : group
  return <svg className="survey-plan" role="group" aria-label={surveyCopy(locale).title}
    viewBox={[-75, (minZ - .68) * 100, (right.east + 1.48) * 100, (bottom - minZ + 1.18) * 100].join(' ')}>
    {a.rooms.concat(a.balcony ? [{ ...a.balcony, color: '#b8c5bb' }] : []).map(room => {
      const key = room.id as Group
      return <polygon key={key} points={points(room.polygon)} tabIndex={0} role="button"
        aria-label={roomName(key, locale)} aria-pressed={selected === key} fill={selected === key ? '#bbd7c6' : room.color}
        fillOpacity={selected === key ? 1 : .45} onClick={() => onSelect(key)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(key) } }} />
    })}
    <g pointerEvents="none" stroke="#506358" strokeWidth="1.6" fill="#faf7ec" opacity=".8">
      {scene.fixtures.map(item => {
        const natural = assets.get(item.assetId)?.dimensions ?? item.dimensions
        const size = natural && fixtureDimensions(item, natural)
        if (!size || item.position[1] > .3 || size[1] < .05) return null
        const w = size[0] * 100, d = size[2] * 100
        const round = /^(marius|gladom|monstera|sansevieria)/.test(item.assetId)
        const bed = item.assetId.startsWith('fagelfjallet')
        return <g key={item.id} transform={'translate(' + item.position[0] * 100 + ' ' + item.position[2] * 100 + ') rotate(' + -item.rotation * 180 / Math.PI + ')'}>
          <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={round ? w / 2 : 4} />
          {bed && [-1, 1].map(side => <rect key={side} x={side * w / 4 - 31} y={-d / 2 + 11} width="62" height="36" rx="8" />)}
          {!fittedKitchen && item.id === 'k-sink' && <rect x={-m.sinkWidth / 2} y={-m.sinkDepth / 2} width={m.sinkWidth} height={m.sinkDepth} rx="6" fill="#d2dfdf" />}
          {item.id === 'k-oven' && <rect x={-m.cooktopWidth / 2} y={-m.cooktopDepth / 2} width={m.cooktopWidth} height={m.cooktopDepth} rx="2" fill="#506358" />}
        </g>
      })}
    </g>
    {fittedKitchen && <KitchenOverlay scene={scene} fixtures={scene.fixtures} />}
    <Walls apartment={a} />
    {fittedKitchen && <rect x="9" y={kitchenFace * 100} width={m.boilerReturnDepth} height={m.boilerReturnLength}
      fill="#41776a" tabIndex={0} role="button" aria-label={roomName('boiler', locale)} onClick={() => onSelect('boiler')}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect('boiler') } }} />}
    <g pointerEvents="none">
      {a.rooms.map(room => {
        const id = room.id as Group, dim = ['bedroom-1', 'bedroom-2', 'living', 'kitchen'].includes(id) && planDimensions[id]
        const { west, east, north, south } = roomEdges(a, id)
        const x = id === 'bathroom' ? east - .57 : (west + east) / 2
        const z = id === 'kitchen' ? kitchenFace + (m.counterCooktop + (m.kitchenWidth - m.counterCooktop - m.counterWindow) / 2) / 100 : (north + south) / 2
        const fitted = survey.inputs.bathAisleWidth && (id === 'bathroom' || id === 'wc')
        return <g key={id} transform={'translate(' + x * 100 + ' ' + z * 100 + ')'}>
          <text y={fitted ? -13 : dim ? -4 : 7}>{roomName(id, locale)}</text>
          {dim && <text className="survey-sub" y="21">{value(dim[0])} × {value(dim[1])}</text>}
          {fitted && <text className="survey-sub" y="8">
            {id === 'bathroom' ? surveyCopy(locale).bathAisle : value('wcWidth') + ' ×'}
            <tspan x="0" dy="18">{id === 'bathroom' ? value('bathAisleWidth') + ' × ' + value('bathAisleLength')
              : value('wcShortDepth') + '/' + value('wcDepth')}</tspan>
          </text>}
        </g>
      })}
      <Dimension start={left.west + .09} end={left.east - .05} side={minZ - .22} label={value('largeWidth')} />
      <Dimension start={right.west + .05} end={right.east - .09} side={minZ - .22} label={value('smallWidth')} />
      <Dimension vertical start={left.north + .09} end={left.south - .05} side={left.west - .22} label={value('largeDepth')} />
      <Dimension vertical start={right.north + .09} end={right.south - .05} side={right.east + .46} label={value('smallDepth')} />
      <Dimension vertical start={living.north + .05} end={living.south - .09} side={right.east + .46} label={value('livingDepth')} />
      <Dimension vertical start={kitchenFace} end={k.south - .09} side={-.22} label={value('kitchenWidth')} />
      <Dimension start={.09} end={k.east - .05} side={k.south + .54} label={value('kitchenLength')} />
      <Dimension start={living.west + .05} end={living.east - .09} side={bottom + .39} label={value('livingWidth')} />
      <text x={(living.east - .09) * 100 - m.balconySide - m.balconyFrameWidth / 2} y={(k.south + .09) * 100 + m.balconyDepth / 2 + 7}>{roomName('balcony', locale)}</text>
    </g>
  </svg>
}
