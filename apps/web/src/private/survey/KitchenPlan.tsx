import { fixtureDimensions, type Fixture, type HomeSurvey, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { boilerBacking, worktopInset } from '../../lib/worktop'
import { fixtureBounds } from '../../lib/fixture-sizing'
import { useLocale } from '../../i18n/useLocale'
import { roomName, surveyCopy } from './copy'
import { estimated, readings } from './measurements'

/** Supplement the cabinet footprints with the two blind corners, the
 * off-centre steel insert and the outline of the suspended appliance. */
export function KitchenOverlay({ scene, fixtures }: { scene: ProjectSnapshot; fixtures: Fixture[] }) {
  const backing = boilerBacking(scene.apartment)
  if (!backing) return null
  const sink = fixtures.find(f => f.id === 'k-sink' && f.assetId === 'sink-cabinet')
  const heater = fixtures.find(f => f.id === 'k-boiler')
  const window = fixtures.find(f => f.id === 'k-south-cabinet')
  const inset = sink && worktopInset(scene, sink)
  const base = sink?.dimensions && fixtureBounds(sink, sink.dimensions)
  const side = window?.dimensions && fixtureBounds(window, window.dimensions)
  const { west, front, shoulder, north } = backing
  return <g pointerEvents="none" fill="#f7f4e9" stroke="#64756f" strokeWidth="1.25">
    {base && <rect x={front * 100} y={north * 100} width={Math.max(0, base.east - front) * 100} height={(shoulder - north) * 100} />}
    {base && side && <rect x={west * 100} y={base.south * 100} width={(base.east - west) * 100} height={Math.max(0, side.south - base.south) * 100} />}
    {sink?.dimensions && inset && <g transform={pose(sink)}>
      <g transform={'translate(' + (inset[2] ?? 0) * 100 + ') scale(' +
        inset[0] * sink.dimensions[0] / .9 + ' ' + inset[1] * sink.dimensions[2] / .6 + ')'}>
        <rect x="-50" y="-50" width="100" height="100" rx="5" fill="#d2dfdf" />
        <rect x="2" y="-34" width="45" height="79" rx="9" fill="#9db6b8" />
        <path d="M-44 -34H-5M-44 -17H-5M-44 0H-5M-44 17H-5M-44 34H-5" />
      </g>
    </g>}
    {heater?.dimensions && <g transform={pose(heater)} stroke="#9e4b25" strokeWidth="1.9" fill="#fff3e0">
      <rect x={-heater.dimensions[0] * 50} y={-heater.dimensions[2] * 50}
        width={heater.dimensions[0] * 100} height={heater.dimensions[2] * 100} rx="2" strokeDasharray="4 2" />
      <path d={'M-8 ' + (heater.dimensions[2] * 50 - 4) + ' h16'} />
    </g>}
  </g>
}

function pose(f: Fixture) {
  return 'translate(' + f.position[0] * 100 + ' ' + f.position[2] * 100 + ') rotate(' + -f.rotation * 180 / Math.PI + ')'
}

/** Face the surveyed rear wall. Use the actual installed casing and
 * worktop as datums. Ducts and fittings are intentionally omitted here. */
export function KitchenElevation({ scene, survey }: { scene: ProjectSnapshot; survey: HomeSurvey }) {
  const { locale, formatNumber } = useLocale()
  const labels = surveyCopy(locale), m = readings(survey)
  const wall = boilerBacking(scene.apartment)
  if (!wall) return null
  const fixtures = new Map(scene.fixtures.map(f => [f.id, f]))
  const box = (id: string) => {
    const item = fixtures.get(id)
    if (!item?.dimensions) return
    const b = fixtureBounds(item, item.dimensions)
    return { x: m.kitchenWidth - (b.south - wall.north) * 100, y: m.kitchenHeight - b.top * 100,
      w: (b.south - b.north) * 100, h: (b.top - b.bottom) * 100 }
  }
  const heater = box('k-boiler'), cupboard = box('k-upper')
  const w = m.kitchenWidth, h = m.kitchenHeight, top = h - m.counterHeight, bay = w - m.boilerReturnLength
  const floor = (estimated(survey, 'kitchenHeight') ? '≈' : '') + formatNumber(h, Number.isInteger(h) ? 0 : 1)
  const number = (v: number) => formatNumber(v, Math.abs(v - Math.round(v)) < .001 ? 0 : 1)
  const dimension = (y: number, length: number, highlight = false) => <g transform={`translate(${w + 7} ${y})`}>
    <path d={`M0 0h19v${length}H0`} stroke={highlight ? '#9e4b25' : '#276456'} fill="none" strokeWidth="1.1" />
    <text x="9.5" y={length / 2 + 3} className={highlight ? 'survey-gap' : undefined}>{number(length)}</text>
  </g>
  return <svg className="survey-plan survey-kitchen survey-elevation" role="img"
    aria-label={labels.boilerStack + ' · ' + floor + ' cm'} viewBox={[-43, -30, w + 83, h + 49].join(' ')}>
    <rect width={w} height={h} fill="#fbf8ef" stroke="#314544" strokeWidth="4" />
    <rect x={bay} width={w - bay} height={top} fill="#c3ded3" stroke="#256051" />
    <path d={`M0 -7v-14H${w}v14 M${bay} -7v-14 M-7 0H-32V${h}h25`} stroke="#276456" fill="none" />
    <text x={bay / 2} y="-10">{number(bay)}</text>
    <text x={(bay + w) / 2} y="-10">{number(m.boilerReturnLength)}</text>
    <text x="-16" y={h / 2}>{floor}</text>
    <rect y={top} width={w} height={m.counterHeight} fill="#e1c59e" stroke="#927455" />
    {[m.counterWindow, bay, w - m.counterCooktop].map((x, i) =>
      <path key={i} d={`M${x} ${top}V${h - 8}`} stroke="#927455" />)}
    <rect y={h - 8} width={w} height="8" fill="#927455" />
    <rect y={top - 14} width={w} height="17" fill="#314544" />
    {cupboard && <g stroke="#927455">
      <rect x={cupboard.x} y={cupboard.y} width={cupboard.w} height={cupboard.h} fill="#e1c59e" />
      <path d={`M${cupboard.x + cupboard.w / 2} ${cupboard.y}v${cupboard.h}`} />
      <rect y={cupboard.y + cupboard.h} width={bay} height={Math.max(0, top - cupboard.y - cupboard.h)} fill="#314544" stroke="none" />
    </g>}
    <text x={bay / 2} y={top - 3} className="survey-hob">{labels.counterTop}</text>
    {heater && <>
      <rect x={heater.x} y={heater.y} width={heater.w} height={heater.h} fill="#fffdf8" stroke="#9e4b25" strokeWidth="1.6" rx="3" />
      <rect x={heater.x + heater.w * .26} y={heater.y + heater.h * .73} width={heater.w * .48} height={heater.h * .14}
        fill="#f3e7d0" stroke="#9e4b25" rx="1.6" />
      <text x={heater.x + heater.w / 2} y={heater.y + heater.h / 2} className="survey-heater">{roomName('boiler', locale)}</text>
      {dimension(0, heater.y)}
      {dimension(heater.y, heater.h)}
      {dimension(heater.y + heater.h, top - heater.y - heater.h, true)}
      <path d={`M${heater.x} ${heater.y + heater.h}H${w + 11} M${heater.x} ${top}H${w + 11}`}
        fill="none" stroke="#9e4b25" strokeDasharray="3 2" strokeWidth="1.4" />
    </>}
    {dimension(top, m.counterHeight)}
  </svg>
}

/** Face the sink from the entrance. Drawing coordinates stay in centimetres
 * and use the same installed fixtures as the apartment and walkthrough. */
export function KitchenPlan({ scene, survey }: { scene: ProjectSnapshot; survey: HomeSurvey }) {
  const { locale, formatNumber } = useLocale()
  const backing = boilerBacking(scene.apartment)
  if (!backing) return null
  const { west, north } = backing
  const m = readings(survey)
  const c = surveyCopy(locale)
  const bay = m.kitchenWidth - m.boilerReturnLength
  const ledge = m.counterSink - m.boilerReturnDepth
  const end = m.counterSink + m.counterPrep + m.cooktopWidth + 8
  const back = m.boilerReturnDepth, side = m.kitchenWidth - m.counterCooktop
  const number = (v: number) => formatNumber(v, Number.isInteger(v) ? 0 : 1)
  const fixtures = scene.fixtures.filter(f => f.roomId === 'kitchen')
  const sink = fixtures.find(f => f.id === 'k-sink' && f.assetId === 'sink-cabinet')
  const boiler = fixtures.find(f => f.id === 'k-boiler')
  const hob = fixtures.find(f => f.id === 'k-oven' && f.assetId === 'oven-cooktop')
  const rim = m.kitchenWidth - m.boilerSide - m.boilerWidth - m.boilerSinkGap
  const sinkCentre = rim - m.sinkWidth / 2
  const clearance = back + m.boilerDepth + 10
  const showGap = boiler && sink && m.boilerSinkGap >= 21 && clearance < m.counterSink + m.counterPrep - 6
  const prep = (estimated(survey, 'counterPrep') ? '≈' : '') + number(m.counterPrep)
  return <svg className="survey-plan survey-kitchen" role="img" aria-label={roomName('kitchen', locale) + ' · ' +
      c.returnLabel + ' ' + number(m.boilerReturnLength) + ' × ' + number(back) + ' cm'}
    viewBox={[-30, -31, m.kitchenWidth + 60, end + 59].join(' ')}>
    <path d={'M-3 ' + end + 'V-3H' + (m.kitchenWidth + 3) + 'V' + end} fill="none" stroke="#314544" strokeWidth="5" />
    <svg width={m.kitchenWidth} height={end} overflow="hidden">
      <g transform={'translate(' + (north * 100 + m.kitchenWidth) + ' ' + -west * 100 + ') rotate(90)'}>
        {fixtures.map(f => {
          const asset = scene.assets.find(a => a.id === f.assetId)
          if (!asset || f.position[1] > .3 || f.id === 'k-fridge') return null
          const [width, , depth] = fixtureDimensions(f, asset.dimensions)
          return <g key={f.id} transform={pose(f)} stroke="#64756f" fill="#f7f4e9">
            <rect x={-width * 50} y={-depth * 50} width={width * 100} height={depth * 100} />
            {f === hob && <g fill="#51615c" stroke="#9eafa5">
              <rect x={-m.cooktopWidth / 2} y={-m.cooktopDepth / 2} width={m.cooktopWidth} height={m.cooktopDepth} rx="2" />
              {[-1, 1].flatMap(x => [-1, 1].map(y => <circle key={x + ',' + y}
                cx={x * m.cooktopWidth / 4} cy={y * m.cooktopDepth / 4} r={Math.min(width, depth) * (x === y ? 13 : 17)} />))}
            </g>}
          </g>
        })}
        <KitchenOverlay scene={scene} fixtures={fixtures} />
      </g>
    </svg>
    <rect x={bay} width={m.boilerReturnLength} height={back} fill="#c3ded3" stroke="#256051" />
    <text x={bay + m.boilerReturnLength / 2} y={back / 2 + 3}>{c.returnLabel}</text>
    {boiler && <text x={(north - boiler.position[2]) * 100 + m.kitchenWidth} y={(boiler.position[0] - west) * 100 + 2}>{roomName('boiler', locale)}</text>}
    <text x={bay / 2} y="-12">{number(bay)}</text>
    <text x={bay + m.boilerReturnLength / 2} y="-12">{number(m.boilerReturnLength)}</text>
    <text x={m.kitchenWidth + 17} y={back / 2 + 3}>{number(back)}</text>
    <text x={-17} y={m.counterSink / 2 + 3}>{number(m.counterSink)}</text>
    <path d={`M0 -9v-16M${bay} -9v-16M${m.kitchenWidth} -9v-16 M0 -22H${m.kitchenWidth}
      M${m.kitchenWidth + 9} 0h15v${back}h-15 M-9 0h-15v${m.counterSink}h15
      M0 ${end + 8}v12h${m.counterWindow}v-12 M${side} ${end + 8}v12h${m.counterCooktop}v-12`}
      stroke="#276456" fill="none" strokeWidth=".9" />
    <text x={m.counterWindow / 2} y={end + 13}>{number(m.counterWindow)}</text>
    <text x={side + m.counterCooktop / 2} y={end + 13}>{number(m.counterCooktop)}</text>
    <path d={`M${bay + 5} ${back} h6m-3 0v${ledge}m-3 0h6`} stroke="#276456" strokeWidth=".9" />
    <text x={bay + (m.boilerSinkGap > 28 ? 18 : 8)} y={back + ledge / 2 + 2.6}>{number(ledge)}</text>
    {sink && <>
      <text x={sinkCentre} y={m.counterSink / 2 - 1.5}>{c.sinkLabel}</text>
      <text x={sinkCentre} y={m.counterSink / 2 + 9}>{number(m.sinkWidth)} × {number(m.sinkDepth)}</text>
    </>}
    {showGap && <>
      <path d={`M${rim} ${m.counterSink + 3}V${clearance + 4}m0 -4h${m.boilerSinkGap}m0 4v-11`}
        fill="none" stroke="#9e4b25" strokeWidth=".8" />
      <text x={rim + m.boilerSinkGap / 2} y={clearance + 2.6}>{number(m.boilerSinkGap)}</text>
    </>}
    {hob && <>
      <path d={`M${m.kitchenWidth + 9} ${m.counterSink}h15v${m.counterPrep}h-15`} fill="none" stroke="#276456" strokeWidth=".9" />
      <text x={m.kitchenWidth + 15} y={m.counterSink + m.counterPrep / 2 + 3}>{prep}</text>
      <text className="survey-hob" x={side + m.counterCooktop / 2} y={m.counterSink + m.counterPrep + m.cooktopWidth / 2 + 3}>{c.hobLabel}</text>
    </>}
  </svg>
}
