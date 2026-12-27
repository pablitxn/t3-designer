import { Fragment, useEffect, useState } from 'react'
import type { HomeSurvey, ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { matchText } from '../planning/model'
import { applySurvey } from '../survey/model'
import { surveyCopy } from '../survey/copy'
import { checkedNote } from '../survey/projections'
import { Button, Field, Hint, Icon, Modal, Row, Search } from './controls'
import { studioCopy } from './copy'
import { infoCopy } from './info-copy'
import { useRooms } from './useRooms'
import { roomIcon } from './spatial'

type Entry = HomeSurvey['records'][number]
const keywords: Record<string, RegExp> = {
  'bedroom-1': /(dormitorio|habitacion|chambre|bedroom) (1|grande)|large bedroom|grande chambre/,
  'bedroom-2': /(dormitorio|habitacion|chambre|bedroom) (2|chico)|small bedroom|petite chambre/,
  living: /living|comedor|sejour|salon|radiador grande|dining/,
  kitchen: /cocina|mesada|pileta|calefon|kitchen|cuisine|chaudiere|evier|sink|countertop|boiler/,
  bathroom: /bano|bath|bain|douche|shower|ducha/,
  balcony: /balcon|ventanal|balcony/,
  closet: /armario|placard|closet/,
  entrance: /entrada|hall|entree|entrance/,
  wc: /\bwc\b|toilet|inodoro/,
}

// Imported registers have free-text sections, not room identifiers. Filtering
// is a text search convenience. Keep every unmatched entry in the complete log.
function matchesRoom(entry: Entry, id: string, label: string) {
  const subject = matchText([entry.section, entry.label, entry.note].join(' '))
  return subject.includes(matchText(label)) || !!keywords[id]?.test(subject)
}

export function Register({ pendingOnly, survey, scene, readOnly, onSurvey, onDraftChange, room, select, locate }: {
  pendingOnly: boolean; survey: HomeSurvey; scene: ProjectSnapshot; readOnly: boolean
  onSurvey: (next: ProjectSnapshot) => boolean; onDraftChange: (draft: boolean) => void; room: string
  select: (id: string) => void; locate: (id: string) => void
}) {
  const { locale } = useLocale(), c = infoCopy[locale], s = studioCopy[locale], a = surveyCopy(locale)
  const { rooms, name } = useRooms(scene.apartment)
  const [query, search] = useState(''), [kind, filter] = useState('')
  const [index, open] = useState<number>()
  const [dirty, setDirty] = useState(false), [error, fail] = useState(false)
  const sources = { visit: c.visit, plan: c.plan, calculation: c.calculation, pending: c.pending, verified: c.verified }
  const entries = survey.records.map((record, i) => ({ record, id: i, checked: checkedNote(survey, i) }))
  const pending = entries.filter(entry => entry.record.kind === 'pending')
  const done = pending.filter(entry => entry.checked).length
  const results = entries.filter(({ record, checked }) => (!room || matchesRoom(record, room, name(room))) &&
    (!pendingOnly || (record.kind === 'pending' && !checked)) && (!kind || kind === (checked ? 'verified' : record.kind)) &&
    matchText([...Object.values(record), checked].join(' ')).includes(matchText(query)))
  const current = index !== undefined ? entries[index] : undefined
  useEffect(() => {
    onDraftChange(dirty)
    return () => onDraftChange(false)
  }, [dirty, onDraftChange])
  const close = () => { setDirty(false); open(undefined); fail(false) }
  function check(note: string) {
    if (readOnly || !current) return
    const next = { ...survey, checks: [...(survey.checks ?? []), { record: current.id, note, date: new Date().toISOString().slice(0, 10) }] }
    try {
      if (onSurvey(applySurvey(scene, next))) { close(); return }
    } catch { /* The full survey validator also checks the correction history limit. */ }
    fail(true)
  }
  return <>
    <div className="recordTop bar">
      <Search label={pendingOnly ? c.pendingLookup : c.lookup} value={query} change={search} />
      <select value={room} aria-label={c.roomFilter} onChange={event => select(event.target.value)}>
        <option value="">{c.other}</option>
        {rooms.map(r => <option key={r.id} value={r.id}>{name(r.id)}</option>)}
      </select>
      {!pendingOnly && <select value={kind} aria-label={c.origin} onChange={event => filter(event.target.value)}>
        <option value="">{c.allData}</option>
        {Object.entries(sources).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>}
    </div>
    <div className="bar registryTitle"><h2>{pendingOnly ? s.checks : s.records} <span>· {results.length}</span></h2>
      <small>{pendingOnly ? done + ' / ' + pending.length + ' ' + c.checked : survey.title + ' · cm'}</small></div>
    <section className="records">
      {[...new Set(results.map(r => r.record.section))].map(group => <Fragment key={group}>
        <h3>{group}</h3>
        {results.filter(entry => entry.record.section === group).map(({ id, record, checked }) => {
          const status = checked ? 'verified' : record.kind
          return <button type="button" className="record" key={id} onClick={() => open(id)}>
            <span>{record.label}</span><strong>{checked || record.value || '—'}</strong>
            <span className={'origin ' + status}>{sources[status]}</span><Icon name={record.kind === 'pending' ? 'edit' : 'right'} size={16} />
          </button>
        })}
      </Fragment>)}
      {!results.length && <div className="emptyBudget"><h3>{pendingOnly && done === pending.length ? c.allDone : a.noResults}</h3>
        {(room || query || kind) && <Button onClick={() => { select(''); search(''); filter('') }}>{s.reset}</Button>}</div>}
    </section>
    {current && <Modal title={current.record.label} className="light" close={() => { if (!dirty || window.confirm(c.unsaved)) close() }}>
      <div className="stack">
        <small>{current.record.section} · {survey.title}</small>
        {current.record.value && <div className="dataValue"><small>{c.registered}</small><h2>{current.record.value}</h2></div>}
        {current.record.note && <p>{current.record.note}</p>}
        {current.record.source && <small>{current.record.source}</small>}
        {current.record.kind === 'pending' && !readOnly ? <form className="stack" onChange={() => setDirty(true)}
          onSubmit={event => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            const detail = String(data.get('detail')).trim(), source = String(data.get('reference')).trim()
            if (!detail) { fail(true); return }
            check([detail, source].filter(Boolean).join(' · '))
          }}>
          <Field name={c.field}><textarea name="detail" rows={3} required autoFocus defaultValue={current.checked} maxLength={500} /></Field>
          <Field name={c.reference}><input name="reference" maxLength={160} /></Field>
          <Hint>{c.inRecord}</Hint>
          {error && <p role="alert">{a.invalid}</p>}
          <Button type="submit" className="primary">{current.checked ? s.persist : c.verify}</Button>
          {current.checked && <Button icon="undo" onClick={() => check('')}>{a.reopen}</Button>}
        </form> : <>
          {current.checked && <p>{current.checked}</p>}
          {rooms.filter(r => matchesRoom(current.record, r.id, name(r.id))).map(r =>
            <Row key={r.id} title={c.plot + ' · ' + name(r.id)} icon={roomIcon(r.id)} onClick={() => locate(r.id)} />)}
        </>}
      </div>
    </Modal>}
  </>
}
