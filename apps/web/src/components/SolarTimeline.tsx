import { useTranslation } from 'react-i18next'
import { BUILDING_SITE } from '../data/building-site'
import { useLocale } from '../i18n/useLocale'
import { getLocalMinutes } from '../lib/solar'
import type { SolarStudy } from '../lib/useSolarStudy'
import { StudioIcon } from './StudioIcon'
import './solar-timeline.css'

function dayPercent(date: Date) {
  return `${getLocalMinutes(date, BUILDING_SITE.timeZone) / 14.4}%`
}

export function SolarTimeline({ solar }: { solar: SolarStudy }) {
  const { t } = useTranslation('workspace')
  const { formatDate, formatTime } = useLocale()
  const { day, time, zone, playing, setPlaying, changeDate, changeTime, moment, instant } = solar
  const playLabel = t(playing ? 'solar.pauseDay' : 'solar.playDay')
  const fullDate = formatDate(instant, { day: 'numeric', month: 'long', year: 'numeric' })

  return <section className="studio-timeline" aria-label={t('solar.dayPath')}>
    <button className="timeline-play" type="button" aria-label={playLabel} title={playLabel}
      aria-pressed={playing} onClick={() => setPlaying(previous => !previous)}>
      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
        <path d={playing ? 'M5 4h5v16H5zm9 0h5v16h-5z' : 'M6 4a1 1 0 0 1 1.5-.9l13 8a1 1 0 0 1 0 1.8l-13 8A1 1 0 0 1 6 20z'} />
      </svg>
    </button>
    <div className="timeline-moment">
      <time dateTime={instant.toISOString()} title={t('solar.demoLocalTime')}>{time} <small>{zone}</small></time>
      <label className="timeline-date" title={fullDate}>
        <StudioIcon name="calendar" size={16} />
        {formatDate(instant, { day: 'numeric', month: 'long' })}
        <StudioIcon name="down" size={16} />
        <input type="date" min="1900-01-01" max="2100-12-31" required aria-label={t('solar.dayOfYear')}
          value={moment.date} onChange={event => { if (event.target.validity.valid) changeDate(event.target.value) }} />
      </label>
    </div>
    <div className="timeline-scale">
      {day.sunrise && day.sunset && <>
        <span className="timeline-daylight" style={{ left: dayPercent(day.sunrise), right: `calc(100% - ${dayPercent(day.sunset)})` }} />
        {(['sunrise', 'sunset'] as const).map(edge => {
          const date = day[edge]!
          const label = `${t(`solar.${edge}`)} · ${formatTime(date)}`
          return <button key={edge} style={{ left: dayPercent(date) }} title={label} aria-label={label}
            onClick={() => changeTime(getLocalMinutes(date, BUILDING_SITE.timeZone))}>
            <StudioIcon name={edge} size={24} />
          </button>
        })}
      </>}
      <input type="range" min={0} max={1439} step={1} value={moment.minutes}
        aria-label={t('solar.moveTime')} aria-valuetext={`${time}, ${t('solar.demoLocalTime')}`}
        onChange={event => changeTime(event.currentTarget.valueAsNumber)} />
      <div aria-hidden="true">{['00:00', '06:00', '12:00', '18:00', '24:00'].map(tick => <span key={tick}>{tick}</span>)}</div>
    </div>
  </section>
}
