import { useState, type FormEvent } from 'react'
import { maxPlanCents, planCurrencies, type HomePlan, type planTotals } from '@t3-designer/scene-schema'
import { useLocale } from '../../i18n/useLocale'
import { button, Feedback, Field, input, primary } from '../ui'
import { decimalInput, parseDecimal } from './model'
import { PlanDialog, PlanIcon } from './PlanControls'
import type { PlanningCopy } from './copy'

type Props = { c: PlanningCopy; plan: HomePlan }
export function Budget({ c, plan, totals, money, onEdit }: Props & {
  totals: ReturnType<typeof planTotals>; money: (cents: number) => string; onEdit?: () => void
}) {
  const [explain, setExplain] = useState(false)
  const { limitCents } = plan
  const remaining = limitCents === null ? null : limitCents - totals.forecast
  const over = remaining !== null && remaining < 0
  const estimate = money(totals.estimate), spent = money(totals.spent), forecast = money(totals.forecast)
  const balance = remaining === null ? null : money(Math.abs(remaining))
  const wide = [estimate, spent, forecast, balance].some(value => value && value.length > 10)
  const percent = (amount: number) => limitCents ? Math.min(100, amount / limitCents * 100) : amount ? 100 : 0
  return <section className="planning-budget" aria-label={c.budget} aria-live="polite">
    <dl data-wide={wide}>
      <div><dt>{c.budgeted}</dt><dd>{estimate}</dd></div>
      <div><dt>{c.spent}</dt><dd>{spent}</dd></div>
      <div><dt><button type="button" className="planning-info" onClick={() => setExplain(!explain)}
        aria-expanded={explain} aria-label={c.forecastLabel} title={c.forecastLabel}>{c.forecast}<PlanIcon name="info" size={15} /></button></dt>
        <dd>{forecast}</dd></div>
      <div data-over={over}><dt>{over ? c.over : c.left}</dt>
        <dd>{balance ?? <span>{c.noLimit}</span>}</dd>
      </div>
    </dl>
    {limitCents !== null && <div className="planning-track">
      <div aria-hidden="true"><span style={{ width: percent(totals.forecast) + '%' }} /><b style={{ width: percent(totals.spent) + '%' }} /></div>
      {onEdit ? <button className="planning-info" type="button" onClick={onEdit} title={c.changeLimit}>
        {c.limit} · {money(limitCents)}<PlanIcon name="edit" size={16} /></button> : <span>{c.limit} · {money(limitCents)}</span>}
    </div>}
    {explain && <p className="planning-explanation">{c.forecastHelp}</p>}
    {totals.unpriced > 0 && <p className="planning-warning">{c.missing} · {totals.unpriced}. {c.partial}</p>}
  </section>
}

export function LimitDialog({ c, plan, onClose, onChange }: Props & { onClose: () => void; onChange: (plan: HomePlan) => void }) {
  const { locale } = useLocale()
  const [invalid, setInvalid] = useState(false)
  const title = plan.limitCents === null ? c.limitAction : c.changeLimit
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const limitCents = parseDecimal(String(form.get('limit')), 2)
    if (limitCents !== null && (!Number.isFinite(limitCents) || limitCents > maxPlanCents)) { setInvalid(true); return }
    const currency = planCurrencies.find(value => value === form.get('currency'))!
    if (currency !== plan.currency && (plan.limitCents !== null || plan.items.some(item => item.spentCents !== null || item.unitCents !== null))
      && !window.confirm(c.confirmCurrency)) return
    if (currency !== plan.currency || limitCents !== plan.limitCents) onChange({ ...plan, currency, limitCents })
    onClose()
  }
  return <PlanDialog title={title} close={c.close} onClose={onClose}>
    <form onSubmit={submit}>
      <div className="planning-fields">
        <Field label={c.limit} help={c.limitHelp}>
          <input data-initial-focus className={input} name="limit" inputMode="decimal" maxLength={16} aria-invalid={invalid || undefined}
            onInput={() => setInvalid(false)} defaultValue={decimalInput(plan.limitCents, 2, locale)} />
        </Field>
        <Field label={c.currency} help={c.currencyHelp}>
          <select className={input} name="currency" defaultValue={plan.currency}>{planCurrencies.map(code => <option key={code}>{code}</option>)}</select>
        </Field>
      </div>
      <Feedback error message={invalid ? c.invalidAmount : ''} />
      <footer><button className={button} type="button" onClick={onClose}>{c.cancel}</button>
        <button className={primary}>{c.apply}</button></footer>
    </form>
  </PlanDialog>
}
