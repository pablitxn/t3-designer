import { useMemo, useState, type ComponentProps } from 'react'
import { defaultDesignCustomization, lineEstimate, PlanItemSchema, type HomePlan, type PlanItem, type Renovations } from '@t3-designer/scene-schema'
import { useLocale } from '../i18n/useLocale'
import { useUnits } from '../lib/useUnits'
import { fittedT3 } from '../lib/fixture-sizing'
import { decimalInput, moneyFormatter, parseDecimal } from '../private/planning/model'
import { Button, Hint, Icon, Modal, Toggle } from '../private/studio/controls'
import { designCopy, studioCopy } from '../private/studio/copy'
import { findFinish, finishes, finishNames, type Finish } from '../private/studio/surfaces'
import { FinishSamples } from '../private/studio/FinishSamples'
import { roomIcon } from '../private/studio/spatial'
import { useRooms } from '../private/studio/useRooms'
import { Walkthrough } from '../walkthrough/Walkthrough'
import { ReviewCamera } from './ReviewCamera'
import { useRoomPreviews } from './useRoomPreviews'
import { getActiveLayout } from './model'
import { renovationCopy } from './renovation-copy'
import { availableRenovations, type Proposal, type RenovationDraft } from './renovations'
import '../private/studio/renovation.css'

type Fitting = keyof Renovations
const fittings: Record<string, Fitting[]> = {
  bathroom: ['backlitMirror', 'bathroomTerrazzo'], kitchen: ['kitchenTerrazzo'], 'bedroom-1': ['wardrobe'],
}
const details = {
  backlitMirror: 'mirrorDetail', bathroomTerrazzo: 'bathDetail', kitchenTerrazzo: 'kitchenDetail', wardrobe: 'wardrobeDetail',
} as const
const order = ['bathroom', 'kitchen', 'living', 'bedroom-1', 'bedroom-2']
const empty: RenovationDraft = { id: '', fittings: {}, surfaces: {}, prices: {} }

type Props = Pick<ComponentProps<typeof Walkthrough>, 'snapshot' | 'roomDetails' | 'onClose'> & {
  onApply?: (proposal: Proposal) => boolean
  draft?: RenovationDraft
  onDraft: (draft?: RenovationDraft) => void
  startRoom?: string
  onRoom: (room: string) => void
  plan: HomePlan
  onPlan?: (rows: PlanItem[]) => boolean
}

export function RenovationTour({ snapshot, onApply, draft = empty, onDraft, startRoom, onRoom, plan, onPlan, ...walk }: Props) {
  const { locale, formatNumber } = useLocale(), c = renovationCopy[locale], d = designCopy[locale], s = studioCopy[locale]
  const units = useUnits(), { name } = useRooms(snapshot.apartment)
  const money = moneyFormatter(locale, plan.currency)
  const original = snapshot.customization ?? defaultDesignCustomization()
  const layout = getActiveLayout(snapshot)
  const available = useMemo(() => availableRenovations(snapshot), [snapshot])
  // Navigating the tour updates startRoom for the next visit. Keep this visit's
  // strip stable so that switching rooms never re-renders every thumbnail.
  const [entryRoom] = useState(startRoom)
  const rooms = useMemo(() => {
    const ids = snapshot.apartment.rooms.map(room => room.id)
    if (!fittedT3(snapshot.apartment)) return ids
    const main = order.filter(id => ids.includes(id))
    if (entryRoom && ids.includes(entryRoom) && !main.includes(entryRoom)) main.push(entryRoom)
    return main.length ? main : ids
  }, [snapshot.apartment, entryRoom])
  const { onReady, images } = useRoomPreviews(snapshot, rooms)
  const [last, setLast] = useState(entryRoom && rooms.includes(entryRoom) ? entryRoom : rooms[0])
  const [floorAngle, angle] = useState(false)
  const [summary, review] = useState(false), [confirm, ask] = useState(false)
  const [error, setError] = useState('')
  const [prices, setPrices] = useState<Record<string, string>>({})
  const combined = useMemo(() => ({ ...original.renovations, ...draft.fittings }), [original.renovations, draft.fittings])
  const floors = useMemo(() => Object.fromEntries(Object.entries(draft.surfaces).map(([id, choice]) => [id, finishes[choice]])), [draft.surfaces])
  const lines = snapshot.apartment.rooms.flatMap((room, index) => {
    const entries: { key: string; room: string; fitting?: Fitting; floor?: Finish; item: PlanItem }[] = []
    function add(label: string, note: string, fitting?: Fitting, floor?: Finish) {
      const key = index + '-' + (fitting ? fitting + '-' + Number(combined[fitting]) : floor)
      const id = 'ren-' + draft.id + '-' + key
      const previous = plan.items.find(row => row.id === id)
      const item: PlanItem = {
        id, name: label, room: name(room.id).slice(0, 80), category: 'renovation', status: 'wish',
        quantityMillis: floor ? Math.max(1, Math.round(room.reportedArea * 1000)) : 1000, unit: floor ? 'm²' : 'job',
        unitCents: previous ? previous.unitCents : draft.prices[key] ?? null, spentCents: null,
        supplier: '', link: '', notes: note + ' · ' + layout.name, model: null,
      }
      entries.push({ key, room: room.id, fitting, floor, item })
    }
    const floor = draft.surfaces[room.id]
    if (floor) add(d.floor + ' · ' + finishNames[locale][floor], c.floorNote, undefined, floor)
    for (const key of fittings[room.id] ?? []) {
      if (!!combined[key] !== !!original.renovations?.[key]) add((combined[key] ? '' : c.remove + ' ') + c[key], c[details[key]], key)
    }
    return entries
  })
  const count = (id: string) => lines.filter(line => line.room === id).length
  const quoted = lines.filter(line => line.item.unitCents !== null)
  const subtotal = quoted.length ? money(quoted.reduce((sum, line) => sum + (lineEstimate(line.item) ?? 0), 0)) : '—'
  const estimate = quoted.length && quoted.length < lines.length ? c.partial : c.estimate
  function update(patch: Partial<RenovationDraft>) {
    const next = { ...draft, ...patch, id: draft.id || crypto.randomUUID() }
    onDraft(Object.keys(next.fittings).length || Object.keys(next.surfaces).length ? next : undefined)
  }
  function toggle(key: Fitting, enabled: boolean) {
    const values = { ...draft.fittings, [key]: enabled }
    if (enabled === !!original.renovations?.[key]) delete values[key]
    update({ fittings: values })
  }
  function choose(room: string, finish?: Finish) {
    const surfaces = { ...draft.surfaces }
    if (finish && findFinish(original.floors[room]) !== finish) surfaces[room] = finish
    else delete surfaces[room]
    update({ surfaces })
  }
  function close() { review(false); ask(false); setError(''); setPrices({}) }
  function discard(line: typeof lines[number]) {
    if (line.fitting) toggle(line.fitting, !!original.renovations?.[line.fitting])
    else choose(line.room)
    if (lines.length === 1) close()
  }
  function setPrice(line: typeof lines[number], value: string) {
    setPrices({ ...prices, [line.key]: value })
    const price = parseDecimal(value, 2)
    if (!PlanItemSchema.safeParse({ ...line.item, unitCents: price }).success) { setError(c.invalid); return }
    setError('')
    update({ prices: { ...draft.prices, [line.key]: price } })
  }
  const invalid = lines.some(line => prices[line.key] !== undefined &&
    !PlanItemSchema.safeParse({ ...line.item, unitCents: parseDecimal(prices[line.key], 2) }).success)
  function controls(current: string | undefined, visit: (id: string) => void) {
    const room = current && rooms.includes(current) ? current : last
    const allowed = (fittings[room] ?? []).filter(key => available[key] || original.renovations?.[key])
    const selected = draft.surfaces[room], base = original.floors[room]
    const finish = selected ?? findFinish(base)
    const area = snapshot.apartment.rooms.find(item => item.id === room)?.reportedArea ?? 0
    const line = lines.find(line => line.room === room && line.floor)
    const jump = (id: string, element?: HTMLElement) => {
      setLast(id); onRoom(id); angle(false); visit(id)
      element?.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
    return <>
      <div className="angleSwitch">
        <Button active={!floorAngle} onClick={() => { angle(false); visit(room) }}>{d.room}</Button>
        <Button active={floorAngle} onClick={() => { angle(true); visit(room) }}>{d.floor}</Button>
      </div>
      <nav className="renRooms" aria-label={c.rooms}>
        {rooms.map(id => <button key={id} type="button" className="roomTile" aria-label={name(id)} aria-pressed={room === id}
          onClick={event => jump(id, event.currentTarget)}>
          {images[id] ? <img src={images[id]} alt="" /> : <Icon name={roomIcon(id)} size={25} />}
          <span>{id === 'living' ? c.living : id.startsWith('bedroom-') ? c.bedroom + ' ' + id.split('-').at(-1) : name(id)}</span>
          {count(id) > 0 && <b>{count(id)}</b>}
        </button>)}
      </nav>
      <aside className="paper atelier" aria-label={c.title}>
        <div className="renScroll" key={room}>
          <div className="bar renHead"><div><div className="smallover">{c.title}</div><h1>{name(room)}</h1></div>
            <b>{units.formatArea(area)}</b></div>
          <div className="sourceLine flex"><Icon name="layers" size={15} /><span title={layout.name}>{c.base} · {layout.name}</span></div>
          {current && !rooms.includes(current) && <Button className="outline wideBtn" onClick={() => jump(room)}>{c.back} {name(room)}</Button>}
          {allowed.length > 0 && <section className="renSection"><h3>{c.equipment}</h3>
            {allowed.map(key => <div key={key} className="fitrow">
              <span className={'fitArt ' + key} aria-hidden="true" />
              <Toggle title={c[key]} sub={c[details[key]]} on={!!combined[key]} change={value => {
                if (floorAngle || current !== room) { angle(false); visit(room) }
                toggle(key, value)
              }} />
            </div>)}
          </section>}
          <section className="renSection">
            <div className="bar"><h3>{d.material}</h3>{selected
              ? <Button icon="undo" size={15} className="bare" onClick={() => choose(room)}>{s.reset}</Button>
              : <small>{finish ? finishNames[locale][finish] : c.current}</small>}</div>
            <FinishSamples room={room} current={finish} onChoose={key => {
              choose(room, key)
              if (!floorAngle || current !== room) { angle(true); visit(room) }
            }} />
            {line && <div className="floorPrice bar">
              <span>{units.formatArea(area)}</span>
              <b>{line.item.unitCents === null ? c.unpriced : money(lineEstimate(line.item)!)}</b>
            </div>}
          </section>
          <small className="renNote">{!onApply ? s.readOnly : lines.length ? c.pending : c.start}</small>
        </div>
        <div className="renActions">
          <div className="bar"><div><small>{estimate} · {plan.currency}</small><strong>{subtotal}</strong></div>
            <Button className="primary" disabled={!lines.length} onClick={() => review(true)}>
              {c.review}{lines.length ? ' (' + lines.length + ')' : ''}<Icon name="right" size={15} />
            </Button>
          </div>
        </div>
      </aside>
    </>
  }
  return <div className="renovation">
    <Walkthrough {...walk} snapshot={snapshot} review={{
      title: c.title, intro: '', walk: c.walk, startRoom: last, floors, renovations: combined, controls, floorAngle, onReady,
      camera: props => <ReviewCamera key={props.resetKey} {...props} />,
    }} />
    {summary && <Modal title={c.summary} className="light reviewChanges" close={close}>
      <div className="stack">
        <small>{layout.name} · {c.draft} · {plan.currency}</small>
        <p>{c.priced}</p>
        {snapshot.apartment.rooms.filter(r => count(r.id)).map(room => <div key={room.id}>
          <h3>{name(room.id)}</h3>
          {lines.filter(row => row.room === room.id).map(line => <div className="bar renLine" key={line.key}>
            <span className="stretch">{line.item.name}{line.floor && <small>{formatNumber(line.item.quantityMillis / 1000, 2)} m² · {c.priceSqm}</small>}</span>
            <input type="text" inputMode="decimal" aria-label={c.unitPrice + ' · ' + line.item.name + ' · ' + name(room.id)}
              disabled={!onPlan || plan.items.some(row => row.id === line.item.id)}
              value={prices[line.key] ?? decimalInput(line.item.unitCents, 2, locale)} placeholder="—"
              onChange={event => setPrice(line, event.target.value)} />
            <Button icon="close" size={16} label={c.drop + ' · ' + line.item.name} onClick={() => discard(line)} />
          </div>)}
        </div>)}
        <div className="bar"><h3>{estimate}</h3><h2>{subtotal}</h2></div>
        {(invalid || error) && <p role="alert">{invalid ? c.invalid : error}</p>}
        <Hint icon="layers">{c.keep}</Hint>
        <Button icon="save" className="primary" disabled={!onApply || invalid} onClick={() => {
          if (!onApply?.({ renovations: combined, floors })) setError(c.error)
        }}>{s.saveNew}</Button>
        <Button icon="table" className="outline" disabled={!onPlan || invalid} onClick={() => {
          if (!onPlan?.(lines.map(line => line.item))) setError(c.invalid)
        }}>{c.transfer}</Button>
        {confirm ? <div className="bar"><Button onClick={() => ask(false)}>{s.cancel}</Button>
          <Button className="danger" icon="trash" onClick={() => { onDraft(); close() }}>{c.confirm}</Button></div>
          : <Button className="bare" onClick={() => ask(true)}>{c.discard}</Button>}
      </div>
    </Modal>}
  </div>
}
