import { useId, useRef, useState, type FormEvent } from 'react'
import { lineEstimate, planCategories, PlanItemSchema, planUnits, type Fixture, type HomePlan, type PlanItem } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { useUnits } from '../../lib/useUnits'
import type { Project } from '../api'
import { ProjectAssetPicker } from '../ProjectAssetPicker'
import { button, Field, input, primary } from '../ui'
import { WorkspaceIcon } from '../WorkspaceIcon'
import type { PlanningCopy } from './copy'
import { decimalInput, parseDecimal, planningAsset } from './model'
import { PlanDialog, Thumbnail } from './PlanControls'
import { sheetCopy } from './sheet-copy'
import { useCatalogLabels } from './useCatalogLabels'

type Props = {
  c: PlanningCopy; project: Project; ready: boolean; plan: HomePlan; readOnly: boolean; money: (cents: number) => string
  item?: PlanItem; target?: Fixture; initialStatus: PlanItem['status']; initialRoom: string; initialCategory: PlanItem['category']
  onCatalogChange: (scene: NonNullable<Project['scene']>) => void
  onDuplicate?: (item: PlanItem) => void
  onClose: () => void; onRemove: (id: string) => void; onApply: (item: PlanItem, trial: boolean) => void
}

export function ItemDialog({ c, project, ready, plan, readOnly, item, target, initialStatus, initialRoom, initialCategory,
  money, onClose, onRemove, onApply, onCatalogChange, onDuplicate }: Props) {
  const { locale } = useLocale()
  const units = useUnits()
  const [status, setStatus] = useState(item?.status ?? initialStatus)
  const [quantity, setQuantity] = useState(decimalInput(item?.quantityMillis ?? 1000, 3, locale))
  const [price, setPrice] = useState(decimalInput(item?.unitCents ?? null, 2, locale))
  const [spent, setSpent] = useState(decimalInput(item?.spentCents ?? null, 2, locale))
  const [model, setModel] = useState(item?.model ?? null)
  const [library, setLibrary] = useState(false)
  const [attaching, setAttaching] = useState(false)
  const modelInput = useRef<HTMLSelectElement>(null)
  const [category, setCategory] = useState(item?.category ?? initialCategory)
  const [invalid, setInvalid] = useState('')
  const errorId = useId()
  const roomsId = useId()
  const levelId = project.foundationModels?.activeLevelId ?? null
  const scene = ready ? project.scene : null
  const labels = useCatalogLabels(scene)
  const asset = planningAsset(project, model)
  const localModel = !!scene && !!model && !!asset && model.levelId === levelId
  const previousModel = item?.model && (!planningAsset(project, item.model) || item.model.levelId !== levelId || !scene) ? item.model : null
  const rooms = new Set([...labels.rooms.map(room => room.name), ...plan.items.map(entry => entry.room).filter(Boolean)])
  const sourceRoom = labels.rooms.find(room => room.id === target?.roomId)?.name
  const title = readOnly ? c.details : item ? c.edit : c.create
  const quantityMillis = parseDecimal(quantity, 3) ?? 0, unitCents = parseDecimal(price, 2)
  const estimated = lineEstimate({ quantityMillis, unitCents })
  const priceLabel = (label: string) => label + ' (' + plan.currency + ')'
  function field(name: keyof PlanItem) {
    return { name, 'aria-invalid': invalid === name || undefined, 'aria-describedby': invalid === name ? errorId : undefined }
  }
  function warning(name: keyof PlanItem, message: string) {
    return invalid === name && <p id={errorId} role="alert">{message}</p>
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly || attaching) return
    const data = new FormData(event.currentTarget)
    const result = PlanItemSchema.safeParse({
      id: item?.id ?? crypto.randomUUID(), name: data.get('name'), room: data.get('room'), category, status, quantityMillis,
      unit: data.get('unit'), unitCents, spentCents: parseDecimal(spent, 2), supplier: data.get('supplier'),
      link: data.get('link'), notes: data.get('notes'), model,
    })
    if (!result.success) {
      const name = String(result.error.issues[0]?.path[0])
      setInvalid(name)
      const control = event.currentTarget.elements.namedItem(name)
      if (control instanceof HTMLElement) {
        control.focus({ preventScroll: true })
        control.scrollIntoView({ block: 'center' })
      }
      return
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    if (submitter?.getAttribute('name') === 'duplicate' && onDuplicate) return onDuplicate(result.data)
    onApply(result.data, localModel && submitter?.getAttribute('name') === 'trial')
  }

  return <PlanDialog title={title} close={c.close} onClose={onClose} busy={attaching}>
    <form onSubmit={submit} onInput={() => setInvalid('')}>
      <fieldset disabled={readOnly || attaching} className="planning-fields">
        <div className="planning-pair planning-identity">
          <Field label={c.name}>
            <input data-initial-focus className={input} {...field('name')} required maxLength={120} placeholder={c.nameHint}
              defaultValue={item?.name ?? (target && labels.object(target).slice(0, 120))} />
          </Field>
          <Field label={c.status}>
            <select className={input} name="status" value={status} onChange={event => setStatus(event.target.value as PlanItem['status'])}>
              <option value="wish" disabled={!!spent.trim()}>{c.wish}</option>
              <option value="planned">{c.planned}</option>
              <option value="done">{c.done}</option>
            </select>
          </Field>
        </div>
        {warning('name', c.invalidName)}
        {status === 'wish' && <p className="planning-note">{c.wishHint}</p>}
        <div className="planning-pair">
          <Field label={c.room}>
            <input className={input} name="room" list={roomsId} maxLength={80} defaultValue={item?.room ?? sourceRoom ?? initialRoom} placeholder={c.roomHint} />
          </Field>
          <datalist id={roomsId}>{[...rooms].map(room => <option key={room} value={room} />)}</datalist>
          <Field label={c.category}>
            <select className={input} name="category" value={category} onChange={event => setCategory(event.target.value as PlanItem['category'])}>
              {planCategories.map(key => <option key={key} value={key}>{c.categories[key]}</option>)}
            </select>
          </Field>
        </div>
        <div className="planning-count">
          <Field label={c.qty}>
            <input className={input} {...field('quantityMillis')} inputMode="decimal" maxLength={12} required value={quantity} onChange={event => setQuantity(event.target.value)} />
          </Field>
          <Field label={c.unit}>
            <select className={input} name="unit" defaultValue={item?.unit ?? 'each'}>
              {planUnits.map(key => <option key={key} value={key}>{c.units[key]}</option>)}
            </select>
          </Field>
          <Field label={priceLabel(c.price)}>
            <input className={input} {...field('unitCents')} inputMode="decimal" maxLength={16} placeholder={c.unknown} value={price} onChange={event => setPrice(event.target.value)} />
          </Field>
        </div>
        {warning('quantityMillis', c.invalidQty)}
        {warning('unitCents', c.invalidAmount)}
        <div className="planning-pair planning-costs">
          <div className="planning-line-estimate"><span>{c.estimate}</span><strong>
            {estimated !== null && quantityMillis > 0 && Number.isSafeInteger(estimated) ? money(estimated) : c.unknown}
          </strong></div>
          {status !== 'wish' && <Field label={priceLabel(status === 'done' ? c.final : c.spent)} help={readOnly ? undefined : spent ? c.clearCost : c.spentHint}>
            <input className={input} {...field('spentCents')} inputMode="decimal" maxLength={16} required={status === 'done'} value={spent} onChange={event => setSpent(event.target.value)} />
          </Field>}
        </div>
        {warning('spentCents', c.invalidAmount)}
        <div className="planning-pair">
          <Field label={c.supplier}><input className={input} name="supplier" maxLength={120} defaultValue={item?.supplier} /></Field>
          <Field label={c.link}><input className={input} {...field('link')} type="url" maxLength={1024} defaultValue={item?.link} placeholder="https://" /></Field>
        </div>
        {warning('link', c.invalidUrl)}
        {item?.link && <a className="planning-outbound" href={item.link} target="_blank" rel="noopener noreferrer">{c.visit} ↗</a>}
        <Field label={c.notes}>
          <textarea className={input} name="notes" rows={2} placeholder={c.notesHint} maxLength={1500} defaultValue={item?.notes} />
        </Field>
        {(scene || item?.model) && <div className="planning-model">
          <Thumbnail category={category} asset={asset} />
          <Field label={c.model} help={model && !localModel ? asset ? c.otherFloor : c.missingModel : asset ? units.formatDimensions(asset.dimensions) : undefined}>
            <select ref={modelInput} className={input} name="model" value={model ? localModel ? 'asset:' + model.assetId : 'saved' : ''}
              onChange={event => {
                const value = event.target.value
                setModel(value === 'saved' ? previousModel : value ? { levelId, assetId: value.slice(6) } : null)
              }}>
              <option value="">{c.noModel}</option>
              {previousModel && <option value="saved">{planningAsset(project, previousModel)?.label ?? c.missingModel}</option>}
              {scene?.assets.map(entry => <option value={'asset:' + entry.id} key={entry.id} disabled={target?.assetId === entry.id}>{labels.model(entry)}</option>)}
            </select>
          </Field>
        </div>}
        {scene && !readOnly && <>
          <button type="button" className="planning-linked" aria-expanded={library} onClick={() => setLibrary(!library)}>
            <WorkspaceIcon name="assets" size={16} />{c.library}
          </button>
          {library && <ProjectAssetPicker inline projectId={project.id} scene={scene} disabled={attaching} onBusyChange={setAttaching}
            onChange={(next, assetId) => {
              if (next !== scene) onCatalogChange(next)
              setModel({ levelId, assetId })
              setLibrary(false)
              requestAnimationFrame(() => modelInput.current?.focus())
            }} />}
        </>}
      </fieldset>
      <footer>
        {onDuplicate && <button className={button} type="submit" name="duplicate" disabled={attaching}>{sheetCopy[locale].duplicate}</button>}
        {item && !readOnly && <button className="planning-remove" type="button" disabled={attaching} onClick={() => { if (window.confirm(c.confirmDelete)) onRemove(item.id) }}>{c.remove}</button>}
        <button className={button} type="button" disabled={attaching} onClick={onClose}>{readOnly ? c.close : c.cancel}</button>
        {!readOnly && <button className={primary} type="submit" disabled={attaching}>{item ? c.apply : c.add}</button>}
        {!readOnly && localModel && <button className={button} type="submit" name="trial" disabled={attaching}><WorkspaceIcon name="assets" />{c.trial}</button>}
      </footer>
    </form>
  </PlanDialog>
}
