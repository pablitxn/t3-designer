import { useEffect, useMemo, useRef, useState } from 'react'
import { surveyKeys, type HomeSurvey, type ProjectSnapshot, type SurveyKey } from '@t3-designer/scene-schema'
import { getActiveArchitecture } from '../../editor/model'
import { useLocale } from '../../i18n/useLocale'
import { button, Feedback, input, primary } from '../ui'
import { fields, fieldName, roomName, surveyCopy, type Group } from './copy'
import { applySurvey } from './model'
import { areaComparisons, clearances, comparisons, confirmReading, fridgeGap, readings, revisedSurvey, type Spans } from './measurements'
import { starterSurvey } from './starter'
import { ProjectionForms, type ProjectionDraft } from './ProjectionForms'
import { checkedNote, remaining } from './projections'
import { SurveyPlan } from './SurveyPlan'
import { KitchenElevation } from './KitchenPlan'
import './survey.css'

type Props = { initialGroup?: Group; expanded?: boolean; scene: ProjectSnapshot; readOnly: boolean; onApply: (next: ProjectSnapshot) => boolean; onDraftChange?: (draft: boolean) => void }
type Tab = 'dimensions' | 'review' | 'log' | 'open' | 'projections'
const groups = Object.keys(fields) as Group[]
const groupFor = (key: SurveyKey) => groups.find(group => fields[group].includes(key))!

function download(survey: HomeSurvey) {
  const blob = new Blob([JSON.stringify(survey, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 't3-survey-v1.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

function Review({ values, scene, survey }: { values: Spans; scene: ProjectSnapshot; survey: HomeSurvey }) {
  const { locale, formatNumber } = useLocale(), c = surveyCopy(locale)
  const gap = fridgeGap(scene)
  const titles = { large: roomName('bedroom-1', locale), small: roomName('bedroom-2', locale), kitchen: roomName('kitchen', locale),
    facade: c.facade, model: c.model, head: c.above, boiler: c.boilerStack }
  const format = (n: number) => formatNumber(n, Math.abs(n - Math.round(n)) > .0001 ? 1 : 0)
  return <section className="survey-review">
    <div><h3>{c.review}</h3>
      {Object.entries(comparisons(values)).map(([key, [parts, total]]) => {
        const diff = Number((total - parts).toFixed(2))
        return <div key={key} className="survey-check">
          <span>{titles[key as keyof typeof titles]}</span><span>{format(parts)} / {format(total)}</span>
          <strong data-warning={diff !== 0}>{diff > 0 ? '+' : ''}{format(diff)} cm</strong>
        </div>
      })}
      <p>{c.verify}</p></div>
    <div><h3>{roomName('counter', locale)} · {roomName('living', locale)}</h3>
      {Object.entries(clearances(values)).map(([key, n]) => <div key={key} className="survey-check">
        <span>{c[key as keyof ReturnType<typeof clearances>]}</span><strong data-warning={n < 0}>{format(n)} cm</strong>
      </div>)}
      <p>{survey.inputs.boilerReturnLength ? c.kitchenLimits : c.limits}</p>
      {gap !== undefined && <>
        <div className="survey-check"><span>{c.fridge}</span><strong data-warning={gap < 0}>≈ {format(gap)} cm</strong></div>
        <p>{c.fridgeNote}</p>
      </>}
    </div>
    <div className="survey-areas">
      <h3>{c.areas}</h3>
      <table>
        <thead><tr><th>{c.group}</th><th>{c.modelArea}</th><th>{c.declaredArea}</th></tr></thead>
        <tbody>{areaComparisons(scene, survey).map(({ id, approximate, model, declared }) => <tr key={id}>
          <th scope="row">{roomName(id as Group, locale)}</th>
          <td>{approximate && '≈ '}{formatNumber(model, 2)} m²</td><td>{formatNumber(declared, 2)} m²</td>
        </tr>)}</tbody>
      </table>
      <p>{c.areaNote}</p>
    </div>
  </section>
}

function SurveyLog({ survey, pending, readOnly, onChange, notes, update }: {
  survey: HomeSurvey; pending: boolean; readOnly: boolean; onChange: (next: HomeSurvey) => boolean
  notes: Record<number, string>; update: (index: number, note: string) => void
}) {
  const { locale, formatNumber } = useLocale(), c = surveyCopy(locale)
  const [query, setQuery] = useState('')
  const entries = survey.records.map((record, index) => ({ record, index, checked: checkedNote(survey, index) }))
    .filter(({ record, checked }) => (!pending || (record.kind === 'pending' && !checked)) &&
      [...Object.values(record), checked].join(' ').toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)))
  function check(record: number, note: string) {
    if (readOnly) return
    if (onChange({ ...survey, checks: [...(survey.checks ?? []), { record, note, date: new Date().toISOString().slice(0, 10) }] })) update(record, '')
  }
  return <section className="survey-log">
    <div className="survey-row">
      <input type="search" className={input} placeholder={c.search} aria-label={c.search} value={query} onChange={event => setQuery(event.target.value)} />
      <span>{entries.length} {c.records}</span>
    </div>
    {!pending && (survey.corrections.length > 0 || !!survey.checks?.length) && <details>
      <summary>{c.history} · {survey.corrections.length + (survey.checks?.length ?? 0)}</summary>
      {survey.corrections.map(({ key, cm, date }, index) => <p key={index}>{date} · {roomName(groupFor(key), locale)} · {fieldName(key, locale)} · {formatNumber(cm, 1)} cm</p>)}
      {survey.checks?.map(({ record, date, note }, index) => <p key={'visit-' + index}>{date} · {survey.records[record].label} · {note || c.reopen}</p>)}
    </details>}
    {pending && <p>{c.checkHint}</p>}
    <div className="survey-entries">
      {!entries.length && <p>{c.noResults}</p>}
      {entries.map(({ record, index, checked }) => <article key={index}>
        <div><small>{record.section}</small><strong>{record.label}</strong></div>
        <span>{record.value ?? c.pending}</span>
        <div><small>{record.source}</small>{record.note}</div>
        {checked && <div className="survey-response">{checked}
          {!readOnly && <button type="button" className={button} onClick={() => check(index, '')}>{c.reopen}</button>}
        </div>}
        {pending && !readOnly && <form className="survey-response" onSubmit={event => {
          event.preventDefault()
          const note = String(new FormData(event.currentTarget).get('note')).trim()
          if (note) check(index, note)
        }}>
          <input className={input} name="note" maxLength={500} required placeholder={c.checkPlaceholder} aria-label={record.label + ' · ' + c.checkPlaceholder}
            value={notes[index] ?? ''} onChange={event => update(index, event.target.value)} />
          <button type="submit" className={button}>{c.check}</button>
          {notes[index] && <button className={button} type="button" onClick={() => update(index, '')}>{c.discard}</button>}
        </form>}
      </article>)}
    </div>
    <p>{survey.sources.join(' · ')}</p>
  </section>
}

function Measured({ scene, readOnly, onApply, onDraftChange, survey, expanded, initialGroup }: Props & { survey: HomeSurvey }) {
  const { locale } = useLocale(), c = surveyCopy(locale)
  const [tab, setTab] = useState<Tab>('dimensions')
  const [group, setGroup] = useState<Group>(initialGroup ?? 'living')
  const kitchenDetail = survey.inputs.boilerReturnLength && (group === 'boiler' || group === 'counter')
  const [elevation, setElevation] = useState(false)
  const [edits, setEdits] = useState<Partial<Record<SurveyKey, string>>>({})
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [projections, setProjections] = useState<Record<string, ProjectionDraft>>({})
  const [invalid, setInvalid] = useState('')
  const values = useMemo(() => readings(survey), [survey])
  const pending = remaining(survey).length
  const corrected = new Set(survey.corrections.map(item => item.key))
  const changes = surveyKeys.filter(key => edits[key] !== undefined && (edits[key] === '' || Number(edits[key]?.replace(',', '.')) !== values[key]))
  const noteCount = Object.keys(notes).length, projectionCount = Object.keys(projections).length
  const hasDraft = changes.length + noteCount + projectionCount > 0
  useEffect(() => {
    onDraftChange?.(hasDraft)
    return () => onDraftChange?.(false)
  }, [hasDraft, onDraftChange])
  function writeNote(index: number, note: string) {
    const updated = { ...notes, [index]: note }
    if (!note) delete updated[index]
    setNotes(updated)
  }
  function editProjection(id: string, values: ProjectionDraft) {
    const updated = { ...projections, [id]: values }
    if (!Object.keys(values).length) delete updated[id]
    setProjections(updated)
    setInvalid('')
  }
  const list = useRef<HTMLDivElement>(null)
  function select(key: Group) {
    setGroup(key)
    setElevation(false)
    if (list.current) list.current.scrollTop = 0
  }
  function discard() { setEdits({}); setInvalid('') }
  function changeRecord(next: HomeSurvey) {
    try {
      if (!readOnly && onApply(applySurvey(scene, next))) { setInvalid(''); return true }
    } catch { setInvalid(c.invalid) }
    return false
  }
  function commit() {
    if (readOnly || !changes.length) return
    try {
      const patch: Partial<Spans> = {}
      for (const key of changes) {
        const raw = edits[key]!.trim().replace(',', '.')
        if (!/^\d+(?:\.\d{1,2})?$/.test(raw) || Number(raw) > 3000) throw new RangeError(key)
        patch[key] = Number(raw)
      }
      const next = applySurvey(scene, revisedSurvey(survey, patch))
      if (onApply(next)) discard()
    } catch (reason) {
      const key = reason instanceof RangeError ? surveyKeys.find(key => key === reason.message) : undefined
      setInvalid(c.invalid + (key ? ' · ' + roomName(groupFor(key), locale) + ' · ' + fieldName(key, locale) : ''))
    }
  }
  return <details className="survey-card" open={expanded}>
    <summary><span>{c.title}</span><small>{Object.keys(survey.inputs).length} {c.spans} · {survey.records.length} {c.records} · {c.open} {pending}</small>{hasDraft && <small>{c.applyHint}</small>}</summary>
    <div className="survey-tabs">
      {(['dimensions', 'review', 'log', 'open', ...(survey.projections?.length ? ['projections'] : [])] as Tab[]).map(id => <button key={id} type="button" aria-pressed={tab === id}
        onClick={() => setTab(id)}>{c[id]}{id === 'open' && ' · ' + pending}
        {((id === 'open' && noteCount > 0) || (id === 'projections' && projectionCount > 0) || (id === 'dimensions' && changes.length > 0)) && ' •'}</button>)}
      <button type="button" disabled={hasDraft} onClick={() => download(survey)}>{c.export} ↓</button>
    </div>
    {tab === 'dimensions' ? <div className="survey-content">
      <figure>
        {kitchenDetail && <div className="survey-tabs survey-views" role="group" aria-label={roomName('kitchen', locale)}>
          <button type="button" aria-pressed={!elevation} onClick={() => setElevation(false)}>{c.overhead}</button>
          <button type="button" aria-pressed={elevation} onClick={() => setElevation(true)}>{c.front}</button>
        </div>}
        {kitchenDetail && elevation ? <KitchenElevation scene={scene} survey={survey} />
          : <SurveyPlan scene={scene} survey={survey} group={group} onSelect={select} />}
        <figcaption>{c.qualifier} · cm</figcaption>
        {kitchenDetail && <button className={button} type="button" onClick={() => select('kitchen')}>{c.backToPlan}</button>}
      </figure>
      <div className="survey-fields">
        <div className="survey-row"><label htmlFor="survey-sector">{c.group}</label>
          <select className={input} id="survey-sector" value={group} onChange={event => select(event.target.value as Group)}>
            {groups.map(key => <option value={key} key={key}>{roomName(key, locale)}</option>)}
          </select>
        </div>
        <p>{kitchenDetail ? elevation ? c.elevationNote : c.kitchenNote : survey.inputs.bathAisleWidth ? c.fittedNote : c.note}</p>
        <div className="survey-inputs" ref={list}>
          {!fields[group].some(key => survey.inputs[key]) && <p>{survey.records.find(entry => entry.kind === 'pending' && /baño|bath|bain/i.test(entry.label))?.note ?? c.pending}</p>}
          {fields[group].filter(key => survey.inputs[key]).map(key => {
            const item = survey.inputs[key]!
            const status = corrected.has(key) ? values[key] === item.cm ? 'confirmed' : 'corrected' : item.status
            const approximate = status === 'derived' || status === 'provisional'
            return <div key={key} className="survey-control">
              <label htmlFor={'cm-' + key}><strong>{fieldName(key, locale)}</strong>
                <small data-warning={approximate}>{c[status]}</small></label>
              <div><input id={'cm-' + key} name={key} className={input} inputMode="decimal" readOnly={readOnly} maxLength={7}
                value={edits[key] ?? String(values[key]).replace('.', locale === 'en' ? '.' : ',')}
                onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit() } }}
                onChange={event => { setInvalid(''); setEdits({ ...edits, [key]: event.target.value }) }} />cm</div>
              <small>{item.source}{status === 'corrected' && ' · ' + item.cm + ' cm'}
                {approximate && !readOnly && !hasDraft && <button className="survey-confirm" type="button"
                  aria-label={c.confirm + ' · ' + fieldName(key, locale)} onClick={() => changeRecord(confirmReading(survey, key))}>{c.confirm}</button>}
              </small>
            </div>
          })}
        </div>
      </div>
    </div> : tab === 'review' ? <Review values={values} scene={scene} survey={survey} /> : tab === 'projections'
      ? <ProjectionForms survey={survey} readOnly={readOnly} onChange={changeRecord} drafts={projections} update={editProjection} />
      : <SurveyLog key={tab} survey={survey} pending={tab === 'open'} readOnly={readOnly} onChange={changeRecord} notes={notes} update={writeNote} />}
    {!readOnly && changes.length > 0 && <div className="survey-actions">
      <span>{changes.length} {c.changes}</span>
      <button type="button" className={button} onClick={discard}>{c.discard}</button>
      <button type="button" className={primary} onClick={commit}>{c.apply}</button>
    </div>}
    <Feedback message={invalid} error />
  </details>
}

export function SurveyPanel(props: Props) {
  const { locale } = useLocale(), c = surveyCopy(locale)
  const { scene, onApply, readOnly } = props
  const [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const active = getActiveArchitecture(scene)
  if (active.survey) return <Measured {...props} survey={active.survey} />
  if (active.apartment.id !== 't3-demo-reference') return null
  const available = !scene.editor?.architectures.some(item => item.survey)
  function start() {
    try {
      if (onApply(applySurvey(scene, starterSurvey(active.apartment, c.starterTitle, c.starterSource)))) setError('')
    } catch { setError(c.startError) }
  }
  async function load(file: File) {
    try {
      if (file.size > 1_000_000) throw new Error('size')
      const next = applySurvey(scene, JSON.parse(await file.text()))
      if (onApply(next)) setError('')
    } catch { setError(c.fileError) }
  }
  return <div className="survey-load">
    <span>{c.reference}</span>
    {available && !readOnly && <>
      <button type="button" className={primary} onClick={start}>{c.start}</button>
      <input hidden ref={picker} type="file" accept=".json,application/json" aria-label={c.import}
        onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void load(file) }} />
      <button type="button" className={button} onClick={() => picker.current?.click()}>{c.import}</button>
    </>}
    <Feedback message={error} error />
  </div>
}
