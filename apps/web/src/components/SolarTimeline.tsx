import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { BUILDING_SITE } from '../data/building-site'
import { useLocale } from '../i18n/useLocale'
import { getLocalMinutes } from '@t3-designer/scene-model/solar'
import { useTimelineDesign, type TimelineDesign } from '../lib/timeline-design'
import type { SolarStudy } from '../lib/useSolarStudy'
import { StudioIcon } from './StudioIcon'
import './solar-timeline.css'

const minute = (date: Date) => getLocalMinutes(date, BUILDING_SITE.timeZone)
const percent = (minutes: number) => `${minutes / 14.4}%`
const ticks = ['00', '06', '12', '18', '24']

function TimelineScale({ solar, design }: { solar: SolarStudy; design: Exclude<TimelineDesign, 'moments'> }) {
  const { t } = useTranslation('workspace')
  const { formatTime } = useLocale()
  const { day, moment, time, sun, changeTime } = solar
  const gradient = useId()
  const rise = day.sunrise ? minute(day.sunrise) : 0
  const set = day.sunset ? minute(day.sunset) : 1440
  const daylight = { left: percent(rise), right: percent(1440 - set) }
  const slider = <input type="range" min={0} max={1439} step={1} value={moment.minutes}
    aria-label={t('solar.moveTime')} aria-valuetext={`${time}, ${t('solar.demoLocalTime')}`}
    onChange={event => changeTime(event.currentTarget.valueAsNumber)} />
  const events = design !== 'compact' && (['sunrise', 'sunset'] as const).map(edge => {
    const date = day[edge]
    if (!date) return null
    const clock = formatTime(date)
    const label = `${t(`solar.${edge}`)} · ${clock}`
    return <button key={edge} type="button" style={{ left: percent(minute(date)) }} title={label}
      aria-label={label} onClick={() => changeTime(minute(date))}>
      <StudioIcon name={edge} size={design === 'arc' ? 16 : 18} />
      {design === 'arc' && clock}
    </button>
  })
  if (design === 'original') return <div className="timeline-scale">
    {day.sunrise && day.sunset && <span className="timeline-daylight" style={daylight} />}
    {events}
    {slider}
    <div aria-hidden="true">{ticks.map(hour => <span key={hour}>{hour}:00</span>)}</div>
  </div>

  const arc = design === 'arc'
  const peak = arc ? Math.max(1, ...day.path.map(point => point.altitude)) : 1
  const height = (angle: number) => 50 * Math.max(0, angle / peak)
  const points = arc ? day.path.filter(p => p.isDaylight)
    .map(p => `${p.minutes},${60 - height(p.altitude)}`).join(' ') : ''
  return <div className="timeline-track">
    {arc && <svg viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={gradient} x2="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".38" /><stop offset="1" stopColor="currentColor" stopOpacity=".04" />
      </linearGradient></defs>
      <polyline points={`${rise},60 ${points} ${set},60`} fill={`url(#${gradient})`}
        stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>}
    <div className="timeline-horizon">
      <span style={daylight} />
      <i style={{ left: percent(moment.minutes), height: arc ? height(sun.altitude) : 0 }} />
    </div>
    {slider}
    {arc ? <div className="timeline-events">{events}</div>
      : <div className="timeline-ticks" aria-hidden="true">{ticks.map(hour => <span key={hour}>{hour}</span>)}</div>}
  </div>
}

function Moments({ solar }: { solar: SolarStudy }) {
  const { t } = useTranslation('workspace')
  const { formatTime } = useLocale()
  return <div className="timeline-moments">
    {(['sunrise', 'solarNoon', 'sunset'] as const).map(edge => {
      const at = solar.day[edge]
      if (!at) return null
      const noon = edge === 'solarNoon'
      return <button key={edge} type="button" aria-pressed={solar.moment.minutes === minute(at)}
        onClick={() => solar.changeTime(minute(at))} title={t(`solar.${edge}`)}>
        <StudioIcon name={noon ? 'sun' : edge} size={18} />
        <span>{noon ? t('solar.shortNoon') : t(`solar.${edge}`).replace(/^[↑↓] /, '')}</span>
        <strong>{formatTime(at)}</strong>
      </button>
    })}
  </div>
}

export function SolarTimeline({ solar }: { solar: SolarStudy }) {
  const { t } = useTranslation('workspace')
  const { formatDate, formatNumber } = useLocale()
  const design = useTimelineDesign()
  const { time, zone, playing, setPlaying, changeDate, changeTime, moment, instant, sun } = solar
  const playLabel = t(playing ? 'solar.pauseDay' : 'solar.playDay')
  const fullDate = formatDate(instant, { day: 'numeric', month: 'long', year: 'numeric' })

  const play = <button className="timeline-play" type="button" aria-label={playLabel} title={playLabel}
    aria-pressed={playing} onClick={() => setPlaying(previous => !previous)}>
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d={playing ? 'M5 4h5v16H5zm9 0h5v16h-5z' : 'M6 4a1 1 0 0 1 1.5-.9l13 8a1 1 0 0 1 0 1.8l-13 8A1 1 0 0 1 6 20z'} />
    </svg>
  </button>
  const calendar = <label className="timeline-date" title={fullDate}>
    <StudioIcon name="calendar" size={14} />
    <span>{formatDate(instant, { day: 'numeric', month: 'long' })}</span>
    <StudioIcon name="down" size={14} />
    <input type="date" min="1900-01-01" max="2100-12-31" required aria-label={t('solar.dayOfYear')}
      value={moment.date} onChange={event => { if (event.target.validity.valid) changeDate(event.target.value) }} />
  </label>
  return <section className="studio-timeline" data-design={design} aria-label={t('solar.dayPath')}>
    {play}
    <div className={design === 'original' ? 'timeline-moment' : 'timeline-clock'}>
      {design === 'moments' && <button type="button" aria-label="−15 min" onClick={() => changeTime(moment.minutes - 15)}>−</button>}
      <time dateTime={instant.toISOString()} title={t('solar.demoLocalTime')}>
        {time}{design === 'original' && <> <small>{zone}</small></>}
      </time>
      {design === 'moments' && <button type="button" aria-label="+15 min" onClick={() => changeTime(moment.minutes + 15)}>+</button>}
      {design === 'arc' && <span title={t('solar.altitude')}>
        <StudioIcon name={sun.isDaylight ? 'sun' : 'dark'} />{formatNumber(sun.altitude, 0)}°
      </span>}
      {design === 'original' && calendar}
    </div>
    {design !== 'original' && design !== 'compact' && calendar}
    {design === 'moments' ? <Moments solar={solar} /> : <TimelineScale solar={solar} design={design} />}
    {design === 'compact' && calendar}
  </section>
}
