import type { FormEvent } from 'react'
import type { HomeSurvey, SurveyProjection } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { button, input } from '../ui'
import { roomName, surveyCopy } from './copy'

export type ProjectionDraft = Partial<Record<'side' | 'offset' | 'length' | 'depth' | 'height', string>>

export function ProjectionForms({ survey, readOnly, onChange, drafts, update }: {
  survey: HomeSurvey; readOnly: boolean; onChange: (survey: HomeSurvey) => boolean
  drafts: Record<string, ProjectionDraft>; update: (id: string, values: ProjectionDraft) => void
}) {
  const { locale } = useLocale(), c = surveyCopy(locale)
  const items = survey.projections ?? []
  function submit(event: FormEvent<HTMLFormElement>, item: SurveyProjection) {
    event.preventDefault()
    if (readOnly) return
    const data = new FormData(event.currentTarget)
    const length = (key: string) => {
      const raw = String(data.get(key) ?? '').trim().replace(',', '.')
      return raw ? Number(raw) : null
    }
    const next = {
      ...item, side: (data.get('side') || null) as SurveyProjection['side'],
      offset: length('offset'), length: length('length'), depth: length('depth') ?? item.depth, height: length('height'),
    }
    if (onChange({ ...survey, projections: items.map(p => p === item ? next : p) })) update(item.id, {})
  }
  return <section className="survey-projections">
    <p>{c.projectionHelp}</p>
    <div>{items.map(item => {
      const complete = item.offset !== null && item.side && item.length !== null && (item.mounting !== 'ceiling' || item.height !== null)
      const draft = drafts[item.id]
      function edit(key: keyof ProjectionDraft, value: string) {
        const next = { ...draft, [key]: value }
        if (value === String(item[key] ?? '')) delete next[key]
        update(item.id, next)
      }
      return <form key={item.id} onSubmit={event => submit(event, item)}>
        <div><strong>{roomName(item.roomId, locale)} · {item.label}</strong>
          <small data-warning={!complete}>{complete ? c.placed : c.pending} · {c[item.mounting]}</small></div>
        <label>{c.side}<select name="side" className={input} disabled={readOnly}
          value={draft?.side ?? item.side ?? ''} onChange={event => edit('side', event.target.value)}>
          <option value="">{c.unknown}</option>
          {(['top', 'left', 'bottom', 'right'] as const).map(key => <option key={key} value={key}>{c[key]}</option>)}
        </select></label>
        {(['offset', 'length', 'depth', 'height'] as const).map(key => <label key={key}>{c[key]} · cm
          <input name={key} className={input} value={draft?.[key] ?? item[key] ?? ''} onChange={event => edit(key, event.target.value)}
            readOnly={readOnly} type="number" step=".01" min={key === 'offset' ? 0 : .1} max="3000"
            required={key === 'depth'} placeholder={key === 'height' && item.mounting === 'floor' ? c.wholeHeight : '—'} />
        </label>)}
        <small>{item.source}</small>
        {!readOnly && <button className={button} type="submit" disabled={!draft}>{c.apply}</button>}
        {draft && <button className={button} type="button" onClick={() => update(item.id, {})}>{c.discard}</button>}
      </form>
    })}</div>
  </section>
}
