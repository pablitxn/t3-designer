import { Fragment, memo, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type RefObject } from 'react'
import { lineEstimate, maxPlanItems, planCategories, planTotals, type HomePlan, type PlanItem } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { formattingLocales, type Locale } from '../../i18n/locale'
import type { Project } from '../api'
import { Button, Hint, Icon, Modal, Search, Tabs } from '../studio/controls'
import { planningCopy } from './copy'
import { matchText, moneyFormatter, planningAsset } from './model'
import { useCatalogLabels } from './useCatalogLabels'
import { sheetCopy } from './sheet-copy'
import { budgetCsv, cellText, columns, editCell, groupOf, groups, newRow, pasteCells, statusOf, statuses,
  type Editable, type Group, type Status } from './sheet-model'
import '../studio/budget.css'

type Props = {
  plan: HomePlan; project: Project; readOnly: boolean; change: (plan: HomePlan) => void
  undo?: () => void; redo?: () => void; edit: (id: string) => void; limit: () => void
  trial: (id: string) => void; onCellDraft: (editing: boolean) => void
}
type Filter = 'all' | Group
const keys = columns.filter(key => key !== 'estimate')

function sheetFormat(locale: Locale, currency: HomePlan['currency']) {
  const c = planningCopy(locale), s = sheetCopy[locale]
  const money = moneyFormatter(locale, currency)
  const symbol = new Intl.NumberFormat(formattingLocales[locale], { style: 'currency', currency })
    .formatToParts(0).find(part => part.type === 'currency')?.value ?? currency
  const names = { name: c.name, room: c.room, qty: s.qty, price: s.price, estimate: c.estimate, paid: s.paid, status: c.status }
  return { locale, c, s, money, symbol, names }
}

type SheetFormat = ReturnType<typeof sheetFormat>
type RowActions = Pick<Props, 'edit' | 'trial'> & {
  update: (item: PlanItem, col: Editable, value: string) => void
}

function Cell({ item, col, rooms, label, update, readOnly, preview, format }: {
  item: PlanItem; col: Editable; rooms: string[]; label: string; readOnly: boolean
  update: RowActions['update']; format: SheetFormat
  preview: (row?: PlanItem | null) => void
}) {
  const { locale, c, s } = format
  const [draft, setDraft] = useState<{ value: string; invalid: boolean }>()
  const display = cellText(item, col, locale)
  const props = { 'data-row': item.id, 'data-col': col, 'aria-label': label }
  if (col === 'room') return <td className="roomCell"><select {...props} title={item.room || s.general} value={item.room}
    disabled={readOnly} onChange={event => update(item, col, event.target.value)}>
    <option value="">{s.general}</option>
    {rooms.map(room => <option key={room}>{room}</option>)}
  </select></td>
  if (col === 'status') return <td className="stateCell">
    <select {...props} title={display} className={statusOf(item)} value={statusOf(item)} disabled={readOnly}
      onChange={event => update(item, col, event.target.value)}>
      {statuses.map(status => <option key={status} value={status}>{s[status]}</option>)}
    </select>
  </td>
  const numeric = col !== 'name'
  const unit = col === 'qty' && item.unit !== 'each' && c.units[item.unit]
  return <td className={numeric ? 'amountCell' : 'nameCell'}>
    <input {...props} type="text" readOnly={readOnly} inputMode={numeric ? 'decimal' : 'text'} placeholder={numeric ? '—' : c.create}
      maxLength={numeric ? 18 : 120} title={unit ? display + ' ' + unit : display} value={draft?.value ?? display}
      aria-invalid={draft?.invalid}
      onChange={event => {
        const value = event.target.value
        try {
          const next = editCell(item, col, value, locale)
          setDraft({ value, invalid: false })
          preview(value === display ? undefined : next)
        } catch {
          setDraft({ value, invalid: true })
          preview(null)
        }
      }}
      onFocus={event => event.currentTarget.select()}
      onPaste={event => {
        if (/[\n\t]/.test(event.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n+$/, ''))) {
          setDraft(undefined)
          preview()
        }
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          event.preventDefault()
          event.currentTarget.dataset.cancel = 'true'
          event.currentTarget.blur()
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.dataset.cancel && draft && draft.value !== display) update(item, col, draft.value)
        preview()
        delete event.currentTarget.dataset.cancel
        setDraft(undefined)
      }} />
    {unit && <span className="budget-unit">{unit}</span>}
  </td>
}

const SheetRow = memo(function SheetRow({ item, index, estimate, highlighted, mark, canTry, readOnly, rooms, format, actions, preview }: {
  item: PlanItem; index: number; estimate: number | null; highlighted: boolean; mark: (id: string) => void
  canTry: boolean; readOnly: boolean; rooms: string[]; format: SheetFormat
  actions: RefObject<RowActions>; preview: (row?: PlanItem | null) => void
}) {
  const { c, s, names, money } = format
  const update: RowActions['update'] = (item, col, value) => actions.current.update(item, col, value)
  return <tr className={'budgetRow ' + (item.status === 'wish' ? 'off ' : '') + (highlighted ? 'justAdded' : '')}
    onMouseDown={() => mark('')}>
    <td><button type="button" className="rowIndex" title={s.edit + ' ' + index} aria-label={s.edit + ' ' + index}
      onClick={() => actions.current.edit(item.id)}>{index}</button></td>
    {columns.map(col => col === 'estimate' ? <td key={col} className="subamount" title={s.formula}>
      {estimate === null ? c.unknown : money(estimate)}</td>
      : <Cell key={col} item={item} col={col} label={names[col] + ' · ' + index} rooms={rooms} format={format}
          update={update} readOnly={readOnly} preview={preview} />)}
    <td>{canTry
      ? <Button icon="cube" size={17} label={c.trial + ' · ' + item.name} onClick={() => actions.current.trial(item.id)} />
      : <Button icon="more" size={17} label={s.details + ' ' + item.name} onClick={() => actions.current.edit(item.id)} />}</td>
  </tr>
})

export function PlanSheet({ project, plan, readOnly, change, limit, edit, trial, undo, redo, onCellDraft }: Props) {
  const { locale } = useLocale()
  const labels = useCatalogLabels(project.scene)
  const { items, currency, limitCents } = plan
  const format = useMemo(() => sheetFormat(locale, currency), [locale, currency])
  const { c, s, money, names, symbol } = format
  // Unchanged rows must commit against the latest plan, including edits to other rows.
  const actions = useRef({ update, edit, trial })
  useLayoutEffect(() => { actions.current = { update, edit, trial } })
  // Preview valid numbers in totals, but create one history entry per cell.
  // A partial number still protects the project revision during a focus refresh.
  const [preview, setPreview] = useState<PlanItem | null>()
  const editing = preview !== undefined
  useLayoutEffect(() => {
    if (!editing) return
    onCellDraft(true)
    return () => onCellDraft(false)
  }, [editing, onCellDraft])
  const projected = (row: PlanItem) => preview?.id === row.id ? preview : row
  const [filter, setFilter] = useState<Filter>('all'), [query, search] = useState('')
  const [status, setStatus] = useState<Status | 'all' | 'budget'>('all'), [area, setArea] = useState('')
  const [category, chooseCategory] = useState<PlanItem['category'] | ''>('')
  const [fold, toggle] = useState<Partial<Record<Group, boolean>>>({})
  const [help, showHelp] = useState(false), [highlight, mark] = useState('')
  const [notice, notify] = useState<{ text: string; error?: boolean }>()
  const grid = useRef<HTMLDivElement>(null)
  // Rebuild every room selector only when its ordered set of choices changes.
  const roomKey = useMemo(() => JSON.stringify([...new Set([
    ...labels.rooms.map(room => room.name), ...items.map(item => item.room),
  ].filter(Boolean))]), [labels.rooms, items])
  const rooms = useMemo(() => JSON.parse(roomKey) as string[], [roomKey])
  const term = matchText(query)
  const visible = useMemo(() => items.filter(item => {
    if (filter !== 'all' && groupOf(item.category) !== filter || area && area !== item.room || category && item.category !== category) return false
    if (status === 'budget' ? item.status === 'wish' : status !== 'all' && status !== statusOf(item)) return false
    if (!term) return true
    const asset = planningAsset(project, item.model)
    return matchText([item.name, item.room, item.notes, item.link, item.supplier, c.categories[item.category],
      s[groupOf(item.category)], asset?.label, asset && labels.model(asset)].join(' ')).includes(term)
  }), [items, filter, area, category, status, term, project, labels, c, s])
  const grouped = useMemo(() => groups.map(group => ({
    group, rows: visible.filter(row => groupOf(row.category) === group),
  })).filter(g => g.rows.length), [visible])
  const live = useMemo(() => grouped.flatMap(g => fold[g.group] ? [] : g.rows), [grouped, fold])
  const totals = planTotals(items.map(projected)), sub = visible.length === items.length ? totals : planTotals(visible.map(projected))
  const available = limitCents === null ? null : limitCents - totals.forecast
  const longTotals = [totals.forecast, totals.spent, totals.forecast - totals.spent, Math.abs(available ?? 0)].some(n => money(n).length > 11)
  const progress = (n: number) => (!limitCents ? 0 : Math.min(100, n * 100 / limitCents)) + '%'
  const full = items.length >= maxPlanItems
  const reset = () => { setFilter('all'); search(''); setStatus('all'); setArea(''); chooseCategory(''); toggle({}); notify(undefined) }
  function focus(id: string, key: Editable = 'name') {
    requestAnimationFrame(() => {
      const field = grid.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(id)}"][data-col="${key}"]`)
      field?.focus({ preventScroll: true })
      field?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }
  function add(group: Group = filter === 'all' ? 'work' : filter) {
    if (readOnly || full) return
    const row = newRow(group, area, c.create, status === 'idea')
    if (category && groupOf(category) === group) row.category = category
    else chooseCategory('')
    search(''); setStatus('all'); toggle({ ...fold, [group]: false }); mark(row.id); notify(undefined)
    change({ ...plan, items: [...items, row] })
    focus(row.id)
  }
  function fail(error: unknown) {
    notify({ error: true, text: error instanceof Error ? error.message : c.invalidAmount })
  }
  function update(row: PlanItem, key: Editable, value: string) {
    if (readOnly) return
    try {
      const next = editCell(row, key, value, locale)
      if (JSON.stringify(row) === JSON.stringify(next)) return
      change({ ...plan, items: items.map(item => item === row ? next : item) })
      notify(undefined)
    } catch (error) { fail(error) }
  }
  function keyboard(event: KeyboardEvent) {
    const input = event.target as HTMLInputElement
    const { row, col } = input.dataset as { row?: string; col?: Editable }
    if (!row || !col || event.altKey || event.nativeEvent.isComposing) return
    const i = live.findIndex(item => item.id === row), j = keys.indexOf(col)
    if (i < 0 || j < 0) return
    const text = input.tagName === 'INPUT'
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && (!text || input.value === cellText(live[i], col, locale))) {
      event.preventDefault()
      if (event.shiftKey) redo?.()
      else undo?.()
    }
    if (event.key === 'Enter' || text && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      input.blur()
      const dest = live[i + (event.key === 'ArrowUp' || event.shiftKey ? -1 : 1)]
      if (dest) focus(dest.id, col)
    } else if (event.key === 'Tab') {
      const dest = i * keys.length + j + (event.shiftKey ? -1 : 1)
      if (dest < 0 || dest >= live.length * keys.length) return
      event.preventDefault()
      input.blur()
      focus(live[Math.floor(dest / keys.length)].id, keys[dest % keys.length])
    }
  }
  function paste(event: ClipboardEvent) {
    const { row, col } = (event.target as HTMLElement).dataset as { row?: string; col?: Editable }
    const value = event.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n+$/, '')
    if (readOnly || !row || !col || !/[\n\t]/.test(value)) return
    event.preventDefault()
    try {
      const result = pasteCells(items, live, row, col, value, locale)
      change({ ...plan, items: result.items })
      mark(row)
      notify({ text: s.pasted + ' · ' + result.count })
    } catch (error) { fail(error) }
  }
  function download() {
    const data = budgetCsv(grouped.flatMap(g => g.rows), locale)
    const file = new Blob([data], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.download = c.budget + '-T3-' + currency + '.csv'
    link.href = URL.createObjectURL(file)
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 8000)
  }
  let ordinal = 0
  return <section className="paper planner" aria-label={c.title}>
    <div className="planHeader">
      <div className="bar titleline">
        <div className="flex"><h1>{c.budget}</h1></div>
        <div className="flex">
          {!readOnly && <><Button icon="undo" label={c.undo} disabled={!undo} onClick={undo} />
            <Button icon="redo" label={s.redo} disabled={!redo} onClick={redo} /></>}
          <Button className="outline dropCSV" icon="download" label={s.csv} disabled={!visible.length} onClick={download}><span>CSV</span></Button>
          {!readOnly && <Button className="primary" icon="plus" onClick={() => add()} disabled={full}>{s.add}</Button>}
        </div>
      </div>
      <div className={longTotals ? "balance long-amounts" : "balance"}>
        <div><small>{s.forecast}{totals.unpriced > 0 && <span className="unpriced" title={c.partial} aria-label={c.partial}>*</span>}</small><strong>{money(totals.forecast)}</strong></div>
        <div><small>{s.paid}</small><strong>{money(totals.spent)}</strong></div>
        <div><small>{s.toPay}</small><strong>{money(totals.forecast - totals.spent)}</strong></div>
        <button type="button" onClick={limit} aria-disabled={readOnly} aria-label={readOnly ? undefined : limitCents === null ? c.limitAction : c.changeLimit}
          className={'limit' + (available !== null && available < 0 ? ' negative' : '')}>
          <small>{limitCents === null || available === null ? c.noLimit : <><span>{available < 0 ? c.over : c.left}</span> {s.of} {money(limitCents)}</>}
            {!readOnly && <Icon name="edit" size={13} />}</small>
          <strong>{available === null ? (readOnly ? currency : c.limitAction) : money(Math.abs(available))}</strong>
          {limitCents !== null && <div className="fund"><i style={{ width: progress(totals.forecast) }} /><b style={{ width: progress(totals.spent) }} /></div>}
        </button>
      </div>
      <div className="budgettools">
        <Tabs<Filter> values={{ all: c.all, work: s.work, furniture: s.furniture, shopping: s.shopping }} value={filter}
          change={key => { setFilter(key); chooseCategory('') }} />
        <div className="flex">
          <Search label={s.search} value={query} change={search} />
          <select aria-label={s.roomFilter} value={area} onChange={event => setArea(event.target.value)}>
            <option value="">{s.room}</option>{rooms.map(room => <option key={room}>{room}</option>)}
          </select>
          <select aria-label={s.statusFilter} value={status} onChange={event => setStatus(event.target.value as typeof status)}>
            <option value="all">{s.statuses}</option>
            {statuses.map(key => <option key={key} value={key}>{s[key]}</option>)}
            <option value="budget">{s.budgeted}</option>
          </select>
          <Button icon="info" label={s.help} onClick={() => showHelp(true)} />
        </div>
      </div>
      {(category || filter === 'work' || filter === 'shopping') && <div className="flex sub-filter">
        <select aria-label={c.category} value={category} onChange={event => chooseCategory(event.target.value as typeof category)}>
          <option value="">{s.allCategories}</option>
          {planCategories.filter(key => filter === 'all' || groupOf(key) === filter).map(key =>
            <option key={key} value={key}>{c.categories[key]}</option>)}
        </select>
        <Button className="bare" onClick={reset}>{c.reset}</Button>
      </div>}
      {full && <small>{c.capacity}</small>}
      {notice && <div className="bar sheet-notice" role={notice.error ? 'alert' : 'status'}>{notice.text}
        <Button icon="close" size={16} label={c.close} onClick={() => notify(undefined)} /></div>}
    </div>
    <div className="gridScroll" ref={grid} onKeyDown={keyboard} onPaste={paste}>
      <table className="spread" aria-label={readOnly ? c.budget : s.sheet}>
        <colgroup>{['index', ...columns, 'actions'].map(key => <col key={key} className={'col-' + key} />)}</colgroup>
        <thead><tr><th>#</th>{columns.map(key => <th key={key} scope="col">{names[key]}{key === 'price' || key === 'paid' ? ' ' + symbol : ''}</th>)}<th /></tr></thead>
        <tbody>{grouped.map(({ group, rows }) => <Fragment key={group}>
          <tr className={'cat ' + group}><td colSpan={9}><div className="bar">
            <button type="button" className="flex" aria-expanded={!fold[group]} onClick={() => toggle({ ...fold, [group]: !fold[group] })}>
              <Icon name={fold[group] ? 'right' : 'down'} size={15} /><span className="colorline" />{s[group]} <small>{rows.length}</small></button>
            {!readOnly && <Button icon="plus" label={s.addTo + ' ' + s[group]} size={16} disabled={full} onClick={() => add(group)} />}
          </div></td></tr>
          {!fold[group] && rows.map(item => {
            const canTry = !readOnly && item.model?.levelId === (project.foundationModels?.activeLevelId ?? null) && !!planningAsset(project, item.model)
            return <SheetRow key={item.id} item={item} index={++ordinal} estimate={lineEstimate(projected(item))}
              highlighted={highlight === item.id} mark={mark} canTry={canTry} readOnly={readOnly}
              rooms={rooms} format={format} actions={actions} preview={setPreview} />
          })}
        </Fragment>)}</tbody>
      </table>
      {!visible.length ? <div className="emptyBudget">
        <h3>{items.length ? c.noResults : s.empty}</h3>
        {items.length > 0 ? <Button className="outline" onClick={reset}>{c.reset}</Button>
          : !readOnly && <Button className="outline" onClick={() => add()}>{s.first}</Button>}
      </div> : !readOnly && !full && <button type="button" className="appendRow flex" onClick={() => add(grouped.at(-1)?.group)}>
        <Icon name="plus" size={16} />{s.add}</button>}
    </div>
    <div className="budgetfoot bar" title={totals.unpriced ? c.partial : undefined}>
      <div className="flex">
        <span>{visible.length} {visible.length === 1 ? s.row : s.rows}</span>
        {sub.wishes > 0 && <span title={c.wishTotal + ' · ' + money(sub.wishEstimate)}>{sub.wishes} {sub.wishes === 1 ? s.oneIdea : s.ideas}</span>}
        {sub.unpriced + sub.unpricedWishes > 0 && <span>{sub.unpriced + sub.unpricedWishes} {c.unknown.toLocaleLowerCase(locale)}</span>}
      </div>
      <div className="flex">
        <span>{status === 'idea' ? c.wishTotal : visible.length !== items.length ? s.filtered : s.total}</span>
        <b>{money(status === 'idea' ? sub.wishEstimate : sub.estimate)}</b>
      </div>
    </div>
    {help && <Modal className="light" title={s.help} close={() => showHelp(false)}>
      <div className="stack"><h3>{s.quick}</h3><p>{s.keys}</p><p>{s.explain}</p>
        <h3>{c.forecastLabel}</h3><p>{c.forecastHelp}</p><Hint>{s.hint}</Hint>
      </div>
    </Modal>}
  </section>
}
