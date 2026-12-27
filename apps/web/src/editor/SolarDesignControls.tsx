import { useId, useMemo, useState } from 'react'
import type { ProjectSnapshot } from '@t3-designer/scene-schema'
import { buildSiteSolarSnapshot, type SolarSelection } from '@t3-designer/scene-model/solar-snapshot'
import { resolveLocalDateTime } from '@t3-designer/scene-model/solar'
import { useLocale } from '../i18n/useLocale'
import { designCopy } from '../private/studio/copy'
import { Field } from '../private/studio/controls'

const copy = {
  es: { title: 'Luz natural · fecha y hora', date: 'Fecha del estudio', time: 'Hora del edificio', apply: 'Aplicar fecha y hora', hint: 'La fecha y la hora se aplican a todas las distribuciones.', error: 'Revisá la fecha y la hora. Si cambia el horario de verano, elegí una hora válida y la primera o segunda ocurrencia.', occurrence: 'Hora repetida por cambio de horario', reject: 'Pedir una selección si se repite', earlier: 'Primera ocurrencia', later: 'Segunda ocurrencia', walls: 'Mostrar paredes completas' },
  en: { title: 'Daylight · date and time', date: 'Study date', time: 'Building time', apply: 'Apply date and time', hint: 'The date and time apply to every layout.', error: 'Check the date and time. At a daylight-saving transition, choose a valid time and its first or second occurrence.', occurrence: 'Repeated clock-change time', reject: 'Require a choice if repeated', earlier: 'First occurrence', later: 'Second occurrence', walls: 'Show full walls' },
  fr: { title: 'Lumière naturelle · date et heure', date: 'Date de l’étude', time: 'Heure du bâtiment', apply: 'Appliquer la date et l’heure', hint: 'La date et l’heure s’appliquent à tous les agencements.', error: 'Vérifiez la date et l’heure. Lors du changement d’heure, choisissez une heure valide et sa première ou seconde occurrence.', occurrence: 'Heure répétée lors du changement d’heure', reject: 'Demander un choix si répétée', earlier: 'Première occurrence', later: 'Seconde occurrence', walls: 'Afficher les murs entiers' },
}


export function SunPath({ solar, full }: { solar: ProjectSnapshot['solar']; full?: boolean }) {
  const { locale, formatNumber } = useLocale(), c = designCopy[locale]
  const id = useId()
  const at = (instant: string | null) => instant ? new Intl.DateTimeFormat(locale, {
    timeZone: solar.timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
  }).format(new Date(instant)) : '—'
  const sun = solar.selected
  const direction = { es: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    fr: ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] }[locale][Math.round(sun.azimuth / 45) % 8]
  const x = (n: number) => 8 + n * 284 / 1440
  const scale = Math.min(1.04, 69 / Math.max(...solar.samples.map(v => v.altitude), 1))
  const y = (altitude: number) => Math.min(79, 79 - altitude * scale)
  const points = solar.samples.filter(v => v.altitude >= -1)
  const d = points.map((point, i) => (i ? 'L' : 'M') + x(point.minutes) + ' ' + y(point.altitude)).join(' ')
  return <div className={'sunrise' + (full ? ' full' : '')}>
    <div className="bar"><strong>{sun.isDaylight ? c.sun + ' · ' + direction : c.night}</strong>
      <span>{formatNumber(sun.altitude, 1)}° {c.altitude} · {formatNumber(sun.azimuth)}° {c.azimuth}</span></div>
    <svg viewBox="0 0 300 92" aria-label={c.path} role="img">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#f8ae5b" stopOpacity=".4" /><stop offset="1" stopColor="#f8ae5b" stopOpacity="0" />
      </linearGradient></defs>
      <path d="M8 79H292M8 49H292M8 19H292" fill="none" stroke="currentColor" strokeDasharray="2 4" opacity=".22" />
      {points.length > 1 && <><path d={d + 'V79H' + x(points[0].minutes) + 'Z'} fill={'url(#' + id + ')'} />
        <path d={d} stroke="var(--sun)" strokeWidth="2" fill="none" /></>}
      <path d={`M${x(sun.minutes)} 79V${y(sun.altitude)}`} stroke="var(--sun)" strokeDasharray="3 2" />
      <circle cx={x(sun.minutes)} cy={y(sun.altitude)} r="11" fill="var(--sun)" opacity=".15" />
      <circle cx={x(sun.minutes)} cy={y(sun.altitude)} r="5" stroke="var(--paper)" strokeWidth="2" fill="var(--sun)" />
    </svg>
    <div className="bar"><small>{c.sunrise} <strong>{at(solar.sunrise)}</strong></small>
      <small>{c.sunset} <strong>{at(solar.sunset)}</strong></small></div>
  </div>
}

export function SolarDesignControls({ scene, readOnly, onApply, localTimeLabel }: {
  scene: ProjectSnapshot; readOnly: boolean; localTimeLabel?: string
  onApply: (change: (current: ProjectSnapshot) => ProjectSnapshot) => boolean
}) {
  const { locale, formatDate } = useLocale(), c = copy[locale], t = designCopy[locale]
  const [error, setError] = useState(false)
  // A repeated time is not an instant until its occurrence is known. Keep
  // the input visible without changing the saved sun or its undo history.
  const [unresolved, setUnresolved] = useState<{ date: string; minutes: number; source: string }>()
  const { selected } = scene.solar
  const pending = !readOnly && unresolved?.source === selected.utc ? unresolved : undefined
  const date = pending?.date ?? scene.solar.date
  const minutes = pending?.minutes ?? selected.minutes
  const disambiguation = pending ? 'reject' : selected.disambiguation
  const [year, month, day] = date.split('-').map(Number)
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const name = formatDate(new Date(2024, i, 15), { month: 'long' })
    return name.charAt(0).toUpperCase() + name.slice(1)
  }), [formatDate])
  const days = (m: number, y: number) => new Date(y, m, 0).getDate()
  const two = (n: number) => String(n).padStart(2, '0')
  const time = two(Math.floor(minutes / 60)) + ':' + two(minutes % 60)
  const resolution = useMemo(() => resolveLocalDateTime(date, minutes, scene.site.timeZone), [date, minutes, scene.site.timeZone])
  function set(patch: Partial<SolarSelection>) {
    if (readOnly) return
    try {
      const next = { date, minutes, disambiguation, ...patch }
      const result = resolveLocalDateTime(next.date, next.minutes, scene.site.timeZone)
      if (result.status === 'ambiguous' && next.disambiguation === 'reject') {
        setUnresolved({ date: next.date, minutes: next.minutes, source: selected.utc })
        setError(false)
        return
      }
      if (result.status !== 'ambiguous' && resolution.status === 'ambiguous') next.disambiguation = 'reject'
      setUnresolved(undefined)
      const solar = buildSiteSolarSnapshot(scene.site, next)
      setError(!onApply(current => ({ ...current, solar })))
    } catch { setError(true) }
  }
  function changeDate(y: number, m: number, d: number) {
    set({ date: y + '-' + two(m) + '-' + two(Math.min(d, days(m, y))) })
  }
  const yearInput = <div className="bar solar-year">
    <small title={c.hint}>{localTimeLabel && localTimeLabel + ' · '}{scene.site.timeZone}</small>
    <input key={year} aria-label={t.year} type="number" defaultValue={year} min="1900" max="2100" disabled={readOnly}
      onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
      onBlur={event => {
        const value = event.currentTarget.valueAsNumber
        if (event.currentTarget.validity.valid && value && value !== year) changeDate(value, month, day)
        else event.currentTarget.value = String(year)
      }} />
  </div>
  return <>
    {localTimeLabel && yearInput}
    <div className="dateTime">
      <div className="field-grid">
        <Field name={t.day}><select disabled={readOnly} aria-label={t.day} value={day} onChange={event => changeDate(year, month, Number(event.target.value))}>
          {Array.from({ length: days(month, year) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select></Field>
        <Field name={t.month}><select disabled={readOnly} aria-label={t.month} value={month} onChange={event => changeDate(year, Number(event.target.value), day)}>
          {months.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
        </select></Field>
        <Field name={t.time}><input disabled={readOnly} aria-label={t.time} type="time" value={time} onChange={event => {
          if (event.target.value) set({ minutes: event.target.valueAsNumber / 60000 })
        }} /></Field>
      </div>
      <input aria-label={t.daytime} disabled={readOnly} className="slider" type="range" min="0" max="1439" step="1" value={minutes}
        aria-valuetext={time} onChange={event => set({ minutes: event.target.valueAsNumber })} />
      <div className="bar range-end"><small>00:00</small><small>12:00</small><small>23:59</small></div>
    </div>
    {(pending || error) && <p role="alert">{c.error}</p>}
    {!pending && <SunPath solar={scene.solar} full={!!localTimeLabel} />}
    {!localTimeLabel && yearInput}
    {resolution.status === 'ambiguous' && <Field name={c.occurrence}>
      <select value={disambiguation} disabled={readOnly} onChange={event => set({ disambiguation: event.target.value === 'later' ? 'later' : 'earlier' })}>
        {pending && <option value="reject" disabled>{c.reject}</option>}
        <option value="earlier">{c.earlier}</option><option value="later">{c.later}</option>
      </select>
    </Field>}
  </>
}
export function FullWallsControl({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  const { locale } = useLocale()
  return <label className="tw:flex tw:items-center tw:gap-2 tw:text-xs"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />{copy[locale].walls}</label>
}
