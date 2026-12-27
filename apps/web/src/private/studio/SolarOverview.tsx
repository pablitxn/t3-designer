import { useMemo, useState } from 'react'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { buildSiteSolarSnapshot } from '@t3-designer/scene-model/solar-snapshot'
import { SolarDesignControls } from '../../editor/SolarDesignControls'
import { getAnnualGeneration, getDailyGeneration } from '../../energy/generation'
import { calculateFinance } from '../../energy/finance'
import { createDefaultBuildingEnergy, getEffectiveClimateSource } from '../../energy/model'
import { createRoofSolarLayout, roofSurfaceFromBuilding, type RoofSolarLayout } from '../../energy/roof-layout'
import { formattingLocales } from '../../i18n/locale'
import { useLocale } from '../../i18n/useLocale'
import { Button, Hint, Icon } from './controls'
import { studioCopy } from './copy'
import { solarCopy } from './info-copy'

type Props = {
  scene: ProjectSnapshot; readOnly: boolean; configure: () => void; viewSun: () => void; building: () => void
  apply: (change: (current: ProjectSnapshot) => ProjectSnapshot) => boolean
}

type Block = ProjectSnapshot['buildings'][number]
const points = (polygon: number[][]) => polygon.map(([x, z]) => x + ',' + z).join(' ')
const path = (block: Block) => [block.footprint, ...block.holes ?? []].map(polygon => 'M' + points(polygon) + 'Z').join('')

function Neighborhood({ scene, target, layout }: { scene: ProjectSnapshot; target: Block; layout: RoofSolarLayout }) {
  const { locale } = useLocale(), c = solarCopy[locale]
  const [zoom, setZoom] = useState(false)
  const { isDaylight: day, altitude, azimuth } = scene.solar.selected
  const rad = Math.PI / 180
  const light = day ? Math.min(7, 1 / Math.max(.05, Math.tan(rad * altitude))) : 0
  const east = Math.sin(rad * azimuth), north = Math.cos(rad * azimuth)
  const xs = target.footprint.map(([x]) => x), zs = target.footprint.map(([, z]) => z)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2
  // Fit the roof inside the solar orbit, including off-centre imported sites.
  const scale = Math.max(1, ...target.footprint.map(([x, z]) => Math.hypot(x - cx, z - cz) / 29))
  const nearby = scene.buildings.filter(b => b.footprint.some(([x, z]) => Math.abs(x - cx) < scale * 140 && Math.abs(z - cz) < scale * 100))
  return <div className={'city ' + (day ? 'daytime' : 'nighttime')}>
    <svg viewBox={zoom ? '-33 -24 66 48' : '-70 -47 140 94'} preserveAspectRatio="xMidYMid slice" role="img" aria-label={c.map}>
      <rect x="-140" y="-120" width="280" height="240" fill={day ? '#e7e4da' : '#354457'} />
      <g transform={`scale(${1 / scale}) translate(${-cx} ${-cz})`}>
        {scene.roads.map(road => <polyline key={road.id} points={points(road.points)} stroke={day ? '#f8f6ef' : '#253344'}
          fill="none" strokeWidth={road.width * 1.1} strokeLinecap="round" strokeLinejoin="round" />)}
        <polygon points={points(scene.parcel.footprint)} fill={day ? '#cedcc7' : '#4b635b'} stroke={day ? '#859682' : '#91b299'} strokeWidth=".3" strokeDasharray=".6 .7" />
        {day && <g opacity=".19" fill="#584f42">{nearby.map(block => <g key={block.id}>
          {block.footprint.map(([x, z], i) => {
            const [x2, z2] = block.footprint[(i + 1) % block.footprint.length]
            const dx = -light * east * block.height, dz = light * north * block.height
            return <polygon key={i} points={points([[x, z], [x2, z2], [x2 + dx, z2 + dz], [x + dx, z + dz]])} />
          })}
        </g>)}</g>}
        <g fill={day ? '#fffdf9' : '#485b6d'} stroke={day ? '#bcb9ac' : '#5d7087'} strokeWidth=".24" fillRule="evenodd">
          {nearby.filter(b => b !== target).map(b => <path key={b.id} d={path(b)} />)}
          <path d={path(target)} fill={day ? '#f5af78' : '#c68959'} stroke={day ? '#a95f35' : '#ffce94'} strokeWidth=".5" />
        </g>
        <g fill="#203841" stroke="#fcf6db" strokeWidth=".12">{layout.panels.map(item =>
          <polygon key={item.id} points={points(item.corners.map(([x, , z]) => [x, z]))} />)}</g>
      </g>
      {!zoom && <circle r="30" stroke={day ? '#b8723e' : '#f1ece1'} strokeWidth=".45" strokeDasharray=".9 1.2" fill="none" opacity=".8" />}
      {day && !zoom && <g transform={`rotate(${azimuth})`}>
        <path d="M0 -28V-8m-1.6 -2L0 -8l1.6 -2" stroke="#af601e" strokeWidth=".74" strokeLinecap="round" fill="none" />
        <circle cy="-30" r="8" fill="#ffb132" opacity=".3" /><circle cy="-30" r="4" fill="#f3a322" stroke="#fff9dc" strokeWidth=".85" />
      </g>}
    </svg>
    <div className="maptools bar">
      <button type="button" className="flex" onClick={() => setZoom(!zoom)}><Icon name={zoom ? 'map' : 'panel'} size={17} />{zoom ? c.around : c.roof}</button>
      <div className="north">N<svg width="14" height="16" viewBox="0 0 16 19"><path d="M8 1 1 18l7-4 7 4z" fill="#34463f" /><path d="M8 1v13l7 4z" fill="#95afa2" /></svg></div>
    </div>
    <div className="cityCaption">
      <span className="flex"><i />{c.building} · {target.floors} {c.floors}</span>
      <span className="flex"><i />{layout.installedCount} {c.panels}</span>
    </div>
  </div>
}

export function SolarOverview({ scene, readOnly, apply, viewSun, configure, building }: Props) {
  const { locale, formatNumber, formatDate } = useLocale(), c = solarCopy[locale]
  const [day, chooseDay] = useState(false), [hover, peek] = useState<number>()
  const [invalid, setInvalid] = useState(false)
  const { site, solar, buildingEnergy } = scene
  const { date, selected } = solar
  const [year, month, d] = date.split('-').map(Number)
  const target = scene.buildings.find(o => o.id === site.targetId)!
  const scenario = useMemo(() => buildingEnergy ?? createDefaultBuildingEnergy(site.targetId, site.latitude, site.longitude), [buildingEnergy, site])
  const config = scenario.installation, f = scenario.finance
  const layout = useMemo(() => createRoofSolarLayout(roofSurfaceFromBuilding(target), config), [target, config])
  const installation = useMemo(() => ({ ...config, panelCount: layout.installedCount }), [config, layout.installedCount])
  const annual = useMemo(() => getAnnualGeneration(site, installation, year), [site, installation, year])
  const daily = useMemo(() => getDailyGeneration(site, installation, date), [site, installation, date])
  const finance = useMemo(() => calculateFinance(annual.annualKwh, f), [annual, f])
  const currency = new Intl.NumberFormat(formattingLocales[locale], {
    style: 'currency', currency: scenario.currency, useGrouping: true, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format
  const energy = new Intl.NumberFormat(formattingLocales[locale], { useGrouping: true, maximumFractionDigits: 1 })
  const kwh = (value: number) => energy.format(value) + ' kWh'
  const source = getEffectiveClimateSource(site, config)
  const hours = Array.from({ length: 24 }, (_, i) => ({ caption: i + ':00', value: 0 }))
  // Integrate all ten-minute samples, including both occurrences of a repeated hour.
  for (const sample of daily.samples) hours[Math.floor(sample.minutes / 60)].value += sample.powerKw / 6
  const data = day ? hours : annual.monthly.map(m => ({
    caption: formatDate(new Date(year, m.month - 1, 15), { month: 'long' }), value: m.kwh,
  }))
  const max = Math.max(1, ...data.map(o => o.value))
  const active = hover ?? (day ? Math.floor(selected.minutes / 60) : month - 1)
  function follow(index: number) {
    if (readOnly) return
    const next = new Date(Date.UTC(year, index, Math.min(d, new Date(year, index + 1, 0).getDate())))
    try {
      const updated = buildSiteSolarSnapshot(site, { date: day ? date : next.toISOString().slice(0, 10),
        minutes: day ? index * 60 : selected.minutes, disambiguation: selected.disambiguation === 'later' ? 'later' : 'earlier' })
      setInvalid(!apply(current => ({ ...current, solar: updated })))
    } catch { setInvalid(true) }
  }
  return <section className="energyView">
    <div className="energyBody">
      <div className="mapCol">
        <Neighborhood scene={scene} target={target} layout={layout} />
        <div className="bar"><small className="mapSource">{c.shadow}</small>
          <Button icon="build" className="bare" onClick={building}>{studioCopy[locale].building}</Button></div>
      </div>
      <div className="solarControls"><h2>{c.path}</h2>
        <SolarDesignControls scene={scene} readOnly={readOnly} onApply={apply} localTimeLabel={c.local} />
        <Button icon="sun" className="primary wideBtn" onClick={viewSun}>{c.see}</Button>
      </div>
    </div>
    <div className="production">
      <div className="bar energyTitle">
        <div><h2>{c.production}</h2><small>{!buildingEnergy && c.illustrative + ' · '}{layout.installedCount} {c.panels} × {formatNumber(config.panelWattPeak)} Wp · {formatNumber(annual.capacityKwp, 2)} kWp</small></div>
        <Button icon="tune" className="outline" onClick={configure}>{c.config}</Button>
      </div>
      {layout.limitedByRoof && <Hint>{c.limited} · {layout.installedCount} / {layout.requestedCount}</Hint>}
      <div className="yieldGrid">
        <div><div className="bar">
          <div className="yieldTitle"><strong>{kwh(day ? daily.kwh : annual.annualKwh)}</strong>
            <small>{day ? formatDate(new Date(year, month - 1, d), { month: 'short', day: 'numeric' }) : year}</small></div>
          <div className="flex segment">
            <Button active={!day} onClick={() => { chooseDay(false); peek(undefined) }}>{c.year}</Button>
            <Button active={day} onClick={() => { chooseDay(true); peek(undefined) }}>{c.day}</Button>
          </div>
        </div>
          <div className="monthGrid" onMouseLeave={() => peek(undefined)}>{data.map(({ caption, value }, i) =>
            <button type="button" onClick={() => follow(i)} onMouseEnter={() => peek(i)} onFocus={() => peek(i)} onBlur={() => peek(undefined)}
              key={caption} className={i === active ? 'em' : ''} title={caption + ' · ' + kwh(value)} aria-label={caption + ' · ' + kwh(value)} aria-disabled={readOnly}>
              <div style={{ height: Math.max(1, 100 * value / max) + '%' }} /><span>{day ? (i % 3 === 0 ? i + 'h' : '') : caption.slice(0, 3)}</span>
            </button>)}</div>
          <div className="bar monthReads"><b>{data[active].caption} · {kwh(data[active].value)}</b><small>{day ? c.local : c.monthly}</small></div>
          {invalid && <p role="alert">{c.invalid}</p>}
        </div>
        <div className="yieldNumbers"><h3>{c.balance}</h3>
          {[[c.consumption, kwh(f.annualConsumptionKwh)], [c.use, kwh(finance.selfConsumedKwh)], [c.surplus, kwh(finance.exportedKwh)],
            [c.savings, currency(finance.annualNetSavings)], [c.payback, (finance.paybackYears == null ? '> ' + f.horizonYears : formatNumber(finance.paybackYears, 1)) + ' ' + c.years]]
            .map(([label, text]) => <div className="bar" key={label}><span>{label}</span><b>{text}</b></div>)}
        </div>
      </div>
      <details><summary>{c.scope}</summary>
        <p>{c.note}</p>
        <p>{c.investment} · {currency(finance.netInvestment)} · {c.maintenance} · {currency(f.annualMaintenance)} · {f.horizonYears} {c.years}</p>
        <small>{source === 'regional-demo-2001-2020' ? 'NASA POWER SYN1DEG · 2001–2020' : source === 'custom' ? c.custom : c.illustrative}</small>
      </details>
    </div>
  </section>
}
