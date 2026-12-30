import type { DatabaseSync } from 'node:sqlite'

type Prices = { input: number; output: number; search: number; globalUsd: number; userUsd: number }
export type BudgetPolicy = { globalTokens: number; userTokens: number; inputReserve: number; prices: Prices | null }
export type CallAllowance = { outputTokens: number; searches: number; inputEstimate: number }
export type BudgetWarning = { action: 'budget.alert' | 'budget.block'; userId?: string }
export class BudgetLimitError extends Error {
  constructor() { super('Se alcanzó el límite diario de consumo de IA. Volvé a intentar después de las 00:00 UTC.') }
}

export function budgetPolicy(env: NodeJS.ProcessEnv): BudgetPolicy {
  function positive(name: string, fallback?: number, decimal = false) {
    const value = Number(env[name] || fallback)
    if (!Number.isFinite(value) || value <= 0 || (decimal ? value > 1e6 : !Number.isSafeInteger(value) || value > 1e10)) {
      throw new Error('Valor de presupuesto inválido o incompleto para ' + name)
    }
    return value
  }
  const monetary = ['T3_AI_GLOBAL_DAILY_USD', 'T3_AI_USER_DAILY_USD', 'T3_AI_INPUT_USD_PER_MILLION',
    'T3_AI_OUTPUT_USD_PER_MILLION', 'T3_AI_SEARCH_USD_PER_THOUSAND'].some(key => env[key])
  const prices = monetary ? {
    input: positive('T3_AI_INPUT_USD_PER_MILLION', undefined, true),
    output: positive('T3_AI_OUTPUT_USD_PER_MILLION', undefined, true),
    search: positive('T3_AI_SEARCH_USD_PER_THOUSAND', undefined, true),
    globalUsd: positive('T3_AI_GLOBAL_DAILY_USD', undefined, true),
    userUsd: positive('T3_AI_USER_DAILY_USD', undefined, true),
  } : null
  return { prices, globalTokens: positive('T3_AI_GLOBAL_DAILY_TOKENS', 10_000_000),
    userTokens: positive('T3_AI_USER_DAILY_TOKENS', 2_000_000), inputReserve: positive('T3_AI_INPUT_RESERVE', 128_000) }
}

type Counts = { inputTokens: number; outputTokens: number; searches: number }
const zero: Counts = { inputTokens: 0, outputTokens: 0, searches: 0 }

/**
 * Reserve each paid turn, including retries, before dispatch. Replace a hold
 * only on terminal counts. Interrupted calls of unknown cost keep their hold.
 * This is a local estimate. The provider is authoritative for billing.
 */
export class InferenceBudget {
  private db: DatabaseSync
  private policy: BudgetPolicy
  private warn: (warning: BudgetWarning) => void
  constructor(db: DatabaseSync, policy: BudgetPolicy, warn: (warning: BudgetWarning) => void) {
    this.db = db
    this.policy = policy
    this.warn = warn
    db.exec(`CREATE TABLE IF NOT EXISTS inference_budget(
      id TEXT PRIMARY KEY, day TEXT NOT NULL, user_id TEXT NOT NULL, input INTEGER NOT NULL,
      output INTEGER NOT NULL, searches INTEGER NOT NULL, pending INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS inference_budget_day ON inference_budget(day, user_id);
      CREATE TABLE IF NOT EXISTS inference_warning(
        day TEXT NOT NULL, scope TEXT NOT NULL, action TEXT NOT NULL, PRIMARY KEY(day,scope,action));`)
  }
  private totals(day: string, userId?: string, extra = zero) {
    const row = this.db.prepare(`SELECT SUM(input) AS i, SUM(output) AS o, SUM(searches) AS s, SUM(pending) AS held
      FROM inference_budget WHERE day=? AND (? IS NULL OR user_id=?)`).get(day, userId ?? null, userId ?? null)!
    const input = Number(row.i) + extra.inputTokens, output = Number(row.o) + extra.outputTokens
    const searches = Number(row.s) + extra.searches
    const tokens = input + output
    const tokenLimit = userId ? this.policy.userTokens : this.policy.globalTokens
    const rates = this.policy.prices
    // Charge all input at the configured full rate. Reasoning and cached tokens
    // are already present in provider totals. Never count them a second time.
    const estimatedUsd = rates ? Math.ceil(input * rates.input + output * rates.output + searches * rates.search * 1000) / 1e6 : null
    const usdLimit = rates ? userId ? rates.userUsd : rates.globalUsd : null
    const ratio = Math.max(tokens / tokenLimit, estimatedUsd && usdLimit ? estimatedUsd / usdLimit : 0)
    return { day, tokens, tokenLimit, estimatedUsd, usdLimit, held: Number(row.held), ratio }
  }
  status(userId?: string) {
    return this.totals(new Date().toISOString().slice(0, 10), userId)
  }
  private signal(day: string, action: BudgetWarning['action'], userId?: string) {
    const result = this.db.prepare('INSERT OR IGNORE INTO inference_warning(day,scope,action) VALUES(?,?,?)').run(day, userId ?? '*', action)
    if (result.changes) this.warn({ action, userId })
  }
  reserve(id: string, day: string, userId: string, allowance: CallAllowance, persist: () => void) {
    const extra = { inputTokens: Math.max(this.policy.inputReserve, allowance.inputEstimate), outputTokens: allowance.outputTokens, searches: allowance.searches }
    if (!Object.values(extra).every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Invalid inference allowance')
    this.db.exec('BEGIN IMMEDIATE')
    let denied: { userId?: string } | undefined
    try {
      if (this.totals(day, undefined, extra).ratio > 1) denied = {}
      else if (this.totals(day, userId, extra).ratio > 1) denied = { userId }
      if (!denied) {
        this.db.prepare('INSERT INTO inference_budget(id,day,user_id,input,output,searches,pending) VALUES(?,?,?,?,?,?,1)')
          .run(id, day, userId, extra.inputTokens, extra.outputTokens, extra.searches)
        persist()
      }
      this.db.exec('COMMIT')
    } catch (error) { this.db.exec('ROLLBACK'); throw error }
    if (denied) {
      this.signal(day, 'budget.block', denied.userId)
      throw new BudgetLimitError()
    }
    this.alert(day, userId)
  }
  private alert(day: string, userId: string) {
    for (const scope of [undefined, userId]) {
      if (this.totals(day, scope).ratio >= 0.8) this.signal(day, 'budget.alert', scope)
    }
  }
  measure(id: string, counts: { inputTokens: number | null; outputTokens: number | null }, searches?: number) {
    const { inputTokens, outputTokens } = counts
    if (inputTokens === null || outputTokens === null) return
    const updated = this.db.prepare(`UPDATE inference_budget SET input=?, output=?, searches=COALESCE(?,searches),pending=0
      WHERE id=? AND pending=1 RETURNING day,user_id`).get(inputTokens, outputTokens, searches ?? null, id)
    if (updated) this.alert(String(updated.day), String(updated.user_id))
  }
  prune(now = new Date()) {
    // Keep the preceding UTC day for turns that cross midnight.
    const cutoff = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10)
    this.db.prepare('DELETE FROM inference_budget WHERE day < ?').run(cutoff)
    this.db.prepare('DELETE FROM inference_warning WHERE day < ?').run(cutoff)
  }
}
