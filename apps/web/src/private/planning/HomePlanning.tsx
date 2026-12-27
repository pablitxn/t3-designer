import { useLayoutEffect, useMemo, useState } from 'react'
import { maxPlanItems, planCategories, planTotals, lineEstimate, type HomePlan, type PlanItem, type ProjectSnapshot } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import type { TrialSelection } from '../../editor/model'
import { WorkspaceIcon } from '../WorkspaceIcon'
import type { Project } from '../api'
import { button, input, primary } from '../ui'
import { Budget, LimitDialog } from './Budget'
import { ItemDialog } from './ItemDialog'
import { ModelTrial } from './ModelTrial'
import { PlanIcon, Thumbnail } from './PlanControls'
import { planningCopy } from './copy'
import { decimalInput, emptyPlan, matchText, moneyFormatter, planningAsset } from './model'
import { PlanSheet } from './PlanSheet'
import { useCatalogLabels } from './useCatalogLabels'
import './planning.css'

type Filter = 'all' | 'wish' | 'budget'
type Dialog = { kind: 'limit' } | { kind: 'item'; id?: string; targetId?: string } | { kind: 'trial'; id: string; targetId?: string }
type Props = {
  project: Project; ready: boolean; readOnly: boolean; initialTargetId?: string
  onChange: (next: HomePlan) => void
  onCatalogChange: (scene: ProjectSnapshot) => void
  onKeep: (scene: ProjectSnapshot, selection: TrialSelection) => void
  onDraftChange: (open: boolean) => void
  onCellDraft: (editing: boolean) => void
}

export function HomePlanning({ project, ready, readOnly, initialTargetId, onChange: commit, onCatalogChange, onKeep, onDraftChange, onCellDraft }: Props) {
  const { locale } = useLocale()
  const c = useMemo(() => planningCopy(locale), [locale])
  const labels = useCatalogLabels(project.scene)
  const plan = project.planning ?? emptyPlan
  const { items } = plan
  const studio = ready && !!project.scene
  const [book, setBook] = useState<{ current: HomePlan; past: HomePlan[]; future: HomePlan[] }>({ current: plan, past: [], future: [] })
  // Only replay history against the same budget, even after a membership refresh.
  const history = book.current === plan || JSON.stringify(book.current) === JSON.stringify(plan) ? book : { past: [], future: [] }
  function onChange(next: HomePlan) {
    if (readOnly) return
    if (studio) setBook({ current: next, past: [...history.past.slice(-49), plan], future: [] })
    commit(next)
  }
  function undo() {
    const current = history.past.at(-1)
    if (!current || readOnly) return
    setBook({ current, past: history.past.slice(0, -1), future: [plan, ...history.future] })
    commit(current)
  }
  function redo() {
    const current = history.future[0]
    if (!current || readOnly) return
    setBook({ current, past: [...history.past, plan], future: history.future.slice(1) })
    commit(current)
  }
  const [dialog, setDialog] = useState<Dialog | null>(() =>
    !readOnly && initialTargetId && items.length < maxPlanItems ? { kind: 'item', targetId: initialTargetId } : null)
  // The editor refreshes shared projects on focus. An open form is already
  // based on a specific revision even before its fields are applied.
  const editing = !!dialog && !readOnly
  useLayoutEffect(() => {
    if (!editing) return
    onDraftChange(true)
    return () => onDraftChange(false)
  }, [editing, onDraftChange])
  const [filter, setFilter] = useState<Filter>('all')
  const [included, setIncluded] = useState<PlanItem>()
  const [search, setSearch] = useState('')
  const [room, setRoom] = useState('')
  const [category, setCategory] = useState<PlanItem['category'] | ''>('')
  const money = useMemo(() => moneyFormatter(locale, plan.currency), [locale, plan.currency])
  const totals = planTotals(items)
  const counts = { all: items.length, budget: items.length - totals.wishes, wish: totals.wishes }
  const rooms = [...new Set(items.map(item => item.room).filter(Boolean))].sort((a, b) => a.localeCompare(b, locale))
  const query = matchText(search)
  const visible = items.filter(item => {
    if (filter !== 'all' && (item.status === 'wish') !== (filter === 'wish')) return false
    if ((room && room !== item.room) || (category && category !== item.category)) return false
    if (!query) return true
    const asset = planningAsset(project, item.model)
    return matchText([item.name, item.room, c.categories[item.category], item.supplier, item.notes,
      asset?.label, asset && labels.model(asset)].join(' ')).includes(query)
  })
  const subtotal = planTotals(visible)
  const filtered = !!(room || category || query)
  const selected = dialog && dialog.kind !== 'limit' ? items.find(entry => entry.id === dialog.id) : undefined
  const trialAsset = selected && planningAsset(project, selected.model)
  const levelId = project.foundationModels?.activeLevelId ?? null
  const close = () => setDialog(null)

  function clearFilters() { setSearch(''); setRoom(''); setCategory(''); setFilter('all'); setIncluded(undefined) }
  function toggleWish(item: PlanItem) {
    if (readOnly || item.spentCents !== null || item.status === 'done') return
    const updated: PlanItem = { ...item, status: item.status === 'wish' ? 'planned' : 'wish' }
    onChange({ ...plan, items: items.map(entry => entry.id === item.id ? updated : entry) })
    setIncluded(updated.status === 'planned' ? updated : undefined)
  }
  function applyItem(item: PlanItem, trial: boolean) {
    if (readOnly || dialog?.kind !== 'item') return
    if (JSON.stringify(selected) !== JSON.stringify(item)) {
      onChange({ ...plan, items: selected ? items.map(entry => entry.id === item.id ? item : entry) : [...items, item] })
      if (filter !== 'all') setFilter(item.status === 'wish' ? 'wish' : 'budget')
      if (item.room !== room) setRoom('')
      if (item.category !== category) setCategory('')
      setSearch('')
    }
    setDialog(trial ? { kind: 'trial', id: item.id, targetId: dialog.targetId } : null)
  }
  function removeItem(id: string) {
    if (readOnly) return
    const next = items.filter(entry => entry.id !== id)
    onChange({ ...plan, items: next })
    if (!next.some(entry => entry.room === room)) setRoom('')
    if (!next.length) clearFilters()
    close()
  }
  const limitLabel = plan.limitCents === null ? c.limitAction : c.changeLimit
  return <>
    {studio ? <PlanSheet onCellDraft={onCellDraft} plan={plan} project={project} readOnly={readOnly} change={onChange}
      undo={history.past.length ? undo : undefined} redo={history.future.length ? redo : undefined}
      limit={() => { if (!readOnly) setDialog({ kind: 'limit' }) }}
      edit={id => setDialog({ kind: 'item', id })} trial={id => setDialog({ kind: 'trial', id })} />
    : <section className="planning" aria-label={c.title}>
    <header className="planning-heading">
      <h2>{c.title}</h2>
      {!readOnly && <div>
        <button className={button} onClick={() => setDialog({ kind: 'limit' })}><PlanIcon name="limit" />{limitLabel}</button>
        <button className={primary} onClick={() => setDialog({ kind: 'item' })} disabled={items.length >= maxPlanItems}>
          <WorkspaceIcon name="plus" />{c.add}</button>
      </div>}
    </header>
    <Budget plan={plan} totals={totals} c={c} money={money} onEdit={readOnly ? undefined : () => setDialog({ kind: 'limit' })} />
    {!readOnly && items.length >= maxPlanItems && <p className="planning-warning">{c.capacity}</p>}
    <div className="planning-toolbar">
      <div className="planning-filters">
        {(['all', 'budget', 'wish'] as const).map(key => <button key={key} aria-pressed={key === filter} onClick={() => { setFilter(key); setIncluded(undefined) }}>
          {key === 'wish' && <PlanIcon name="wish" size={18} />}{c[key]} <span>{counts[key]}</span>
        </button>)}
      </div>
      {!!items.length && <div className="planning-search">
        <label><WorkspaceIcon name="search" size={18} /><input className={input} type="search" aria-label={c.search} placeholder={c.searchHint} title={c.search}
          value={search} onChange={event => setSearch(event.target.value)} /></label>
        <select className={input} aria-label={c.room} value={room} onChange={event => setRoom(event.target.value)}>
          <option value="">{c.room}</option>{rooms.map(value => <option key={value}>{value}</option>)}
        </select>
        <select className={input} aria-label={c.category} value={category} onChange={event => setCategory(event.target.value as typeof category)}>
          <option value="">{c.category}</option>
          {planCategories.map(value => <option key={value} value={value}>{c.categories[value]}</option>)}
        </select>
      </div>}
    </div>
    {!readOnly && filter === 'wish' && included && items.includes(included) &&
      <div className="planning-subtotals planning-confirm" role="status">
        <span>{c.included} · <strong>{included.name}</strong></span>
        <button type="button" onClick={() => toggleWish(included)}>{c.undo}</button>
      </div>}
    {(filtered || filter === 'wish') && !!visible.length && <div className="planning-subtotals">
      {filter !== 'wish' && <span>{c.subtotal} · {c.forecast} <strong>{money(subtotal.forecast)}</strong></span>}
      {subtotal.wishes > 0 && <span>{c.wishTotal} <strong>{money(subtotal.wishEstimate)}</strong>
        {subtotal.unpricedWishes > 0 && <> · {c.missing} {subtotal.unpricedWishes}</>}</span>}
      {filtered && <button type="button" onClick={clearFilters}>{c.reset}</button>}
    </div>}
    {visible.length > 0 ? <table className="planning-table">
      <thead><tr>{[c.name, c.room, c.qty, c.estimate, c.actual, c.status].map(label => <th scope="col" key={label}>{label}</th>)}<th aria-label={c.details} /></tr></thead>
      <tbody>{visible.map(item => {
        const estimate = lineEstimate(item)
        const asset = planningAsset(project, item.model)
        const tryHere = !readOnly && ready && asset && levelId === item.model?.levelId
        return <tr key={item.id}>
          <th scope="row">
            <div className="planning-item">
              <Thumbnail category={item.category} asset={asset} />
              <div>
                <button className="planning-open" onClick={() => setDialog({ kind: 'item', id: item.id })}>{item.name}</button>
                <span>{c.categories[item.category]}</span>
                {item.model && (tryHere ? <button className="planning-linked" aria-label={c.trial + ' · ' + item.name}
                  title={c.trial + ' · ' + labels.model(asset)} onClick={() => setDialog({ kind: 'trial', id: item.id })}>
                  <WorkspaceIcon name="assets" size={14} />{c.linked}</button>
                  : <span className="planning-linked"><WorkspaceIcon name="assets" size={14} />{asset ? c.linked : c.missingModel}</span>)}
              </div>
            </div>
          </th>
          <td className="planning-room">{item.room || '—'}</td>
          <td className="planning-qty">{decimalInput(item.quantityMillis, 3, locale)} {c.units[item.unit]}</td>
          <td className="planning-estimate"><span>{c.estimate}</span>{estimate === null ? c.unknown : money(estimate)}</td>
          <td className="planning-actual"><span>{c.actual}</span>{item.spentCents === null ? '—' : money(item.spentCents)}</td>
          <td className="planning-status">{!readOnly && filter === 'wish'
            ? <button className="planning-include" aria-label={c.include + ' · ' + item.name} onClick={() => toggleWish(item)}>
              <WorkspaceIcon name="plus" size={15} />{c.include}</button>
            : <span data-state={item.status}>{item.status === 'wish' && <PlanIcon name="wish" />}{c[item.status]}</span>}</td>
          <td className="planning-more"><PlanIcon name="chevron" size={16} /></td>
        </tr>
      })}</tbody>
    </table> : <div className="planning-empty">
      {filtered ? <><p>{c.noResults}</p><button className={button} onClick={clearFilters}>{c.reset}</button></>
        : <><PlanIcon name={filter === 'budget' ? 'limit' : 'wish'} size={30} />
          <h3>{filter === 'wish' ? c.emptyWish : filter === 'budget' ? c.emptyBudget : c.empty}</h3>
          <p>{filter === 'all' ? c.intro : c.wishHint}</p></>}
    </div>}
    </section>}
    {dialog && <div className={studio ? 'native-ui paper sheet-dialogs' : 'planning-native'}>
    {dialog?.kind === 'limit' && !readOnly && <LimitDialog c={c} plan={plan} onClose={close} onChange={onChange} />}
    {dialog?.kind === 'item' && (selected || (!dialog.id && !readOnly)) &&
      <ItemDialog c={c} plan={plan} project={project} ready={ready} readOnly={readOnly} item={selected}
        target={project.scene?.fixtures.find(entry => entry.id === dialog.targetId)} initialCategory={category || (dialog.targetId ? 'furniture' : 'renovation')}
        initialRoom={room} initialStatus={filter === 'budget' ? 'planned' : 'wish'} money={money}
        onClose={close} onApply={applyItem} onRemove={removeItem} onCatalogChange={onCatalogChange}
        onDuplicate={studio && selected && !readOnly && items.length < maxPlanItems ? item => {
          const duplicate: PlanItem = { ...item, id: crypto.randomUUID(), spentCents: null, status: item.status === 'wish' ? 'wish' : 'planned' }
          const next = items.slice()
          next.splice(items.indexOf(selected) + 1, 0, duplicate)
          onChange({ ...plan, items: next })
          close()
        } : undefined} />}
    {dialog?.kind === 'trial' && !readOnly && ready && project.scene && selected && trialAsset && selected.model?.levelId === levelId &&
      <ModelTrial c={c} scene={project.scene} item={selected} asset={trialAsset} targetId={dialog.targetId} onKeep={onKeep} onClose={close} />}
    </div>}
  </>
}
