import type { DailyBudget } from './usage-api'
import { muted, panel } from './ui'

const labels = {
  es: { title: 'Límites diarios de IA', personal: 'Tu cuenta', global: 'Toda la aplicación', held: 'Reservas sin medición',
    help: 'Incluye reservas y se reinicia a las 00:00 UTC. Los filtros del historial no cambian estos valores.',
    price: 'El importe en USD es una estimación con las tarifas configuradas.', noPrice: 'Sin tarifas configuradas para estimar el gasto en USD.',
    alert: 'Queda un 20 % o menos del límite diario.', stop: 'Se alcanzó el límite diario.' },
  fr: { title: 'Limites quotidiennes de l’IA', personal: 'Votre compte', global: 'Toute l’application', held: 'Réservations sans mesure',
    help: 'Inclut les réservations et se réinitialise à 00:00 UTC. Les filtres de l’historique ne changent pas ces valeurs.',
    price: 'Les montants en USD sont estimés selon les tarifs configurés.', noPrice: 'Aucun tarif configuré pour estimer les coûts en USD.',
    alert: 'Il reste au plus 20 % de la limite quotidienne.', stop: 'Limite quotidienne atteinte.' },
  en: { title: 'Daily AI limits', personal: 'Your account', global: 'Entire app', held: 'Unmeasured reservations',
    help: 'Includes reservations and resets at 00:00 UTC. History filters do not change these values.',
    price: 'USD amounts are estimates based on configured rates.', noPrice: 'USD rates have not been configured.',
    alert: '20% or less of the daily limit remains.', stop: 'Daily limit reached.' },
}

export function InferenceBudget({ language, personal, global }: { language: string; personal: DailyBudget; global?: DailyBudget }) {
  const c = labels[language === 'es' || language === 'fr' ? language : 'en']
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'USD', maximumFractionDigits: 4 })
  function row(budget: DailyBudget, label: string) {
    return <div className="tw:grid tw:gap-1">
      <div className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:gap-1">
        <strong className="tw:font-medium">{label}</strong>
        <span>{budget.tokens.toLocaleString(language)} / {budget.tokenLimit.toLocaleString(language)} tokens</span>
      </div>
      <progress aria-label={label} className="tw:h-2 tw:w-full tw:accent-[var(--settings-accent)]" value={Math.min(1, budget.ratio)} max={1} />
      {budget.estimatedUsd !== null && budget.usdLimit !== null && <span>{money.format(budget.estimatedUsd)} / {money.format(budget.usdLimit)}</span>}
      {budget.held > 0 && <span className={muted}>{c.held} · {budget.held}</span>}
      {budget.ratio >= 0.8 && <strong role="status">{budget.ratio >= 1 ? c.stop : c.alert}</strong>}
    </div>
  }
  return <section className={panel + ' tw:mb-5 tw:grid tw:gap-4 tw:p-5 tw:text-sm'} aria-label={c.title}>
    <h2 className="tw:m-0 tw:text-base tw:font-medium">{c.title}</h2>
    {row(personal, c.personal)}
    {global && row(global, c.global)}
    <p className={muted + ' tw:m-0 tw:text-xs tw:leading-5'}>{c.help} {personal.usdLimit === null ? c.noPrice : c.price}</p>
  </section>
}
