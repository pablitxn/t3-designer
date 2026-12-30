import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createAccounts } from '../../../apps/api/src/accounts.ts'
import { openAppDatabase } from '../../../apps/api/src/app-database.ts'
import { BudgetLimitError, budgetPolicy, type BudgetWarning } from '../../../apps/api/src/inference-budget.ts'
import { openaiVisualTurn } from '../../../apps/api/src/openai.ts'
import { UsageStore, withUsage } from '../../../apps/api/src/usage.ts'

const operation = (userId: string) => ({ id: userId, userId, kind: 'asset' as const, projectId: null, projectLabel: null, jobId: null, runId: null, assetId: null, parentId: null, attempt: 1 })
const allowance = { inputEstimate: 1, outputTokens: 30, searches: 0 }
const prices = {
  T3_AI_GLOBAL_DAILY_USD: '1', T3_AI_USER_DAILY_USD: '0.045', T3_AI_INPUT_USD_PER_MILLION: '1',
  T3_AI_OUTPUT_USD_PER_MILLION: '4', T3_AI_SEARCH_USD_PER_THOUSAND: '5', T3_AI_INPUT_RESERVE: '10000',
}

test('token controls remain active without rates and incomplete price configurations fail closed', () => {
  assert.equal(budgetPolicy({}).prices, null)
  for (const key of Object.keys(prices).filter(key => key.includes('USD'))) assert.throws(() => budgetPolicy({ ...prices, [key]: '' }))
  for (const value of ['0', '-10', '1.23', 'NaN']) assert.throws(() => budgetPolicy({ T3_AI_GLOBAL_DAILY_TOKENS: value }))
})

test('in-flight and interrupted paid turns remain reserved across restarts without sharing account limits', async t => {
  const directory = await mkdtemp(join(tmpdir(), 't3-budget-'))
  const log: BudgetWarning[] = []
  const guard = { policy: budgetPolicy({ T3_AI_INPUT_RESERVE: '50', T3_AI_USER_DAILY_TOKENS: '100', T3_AI_GLOBAL_DAILY_TOKENS: '180' }),
    warn: (event: BudgetWarning) => log.push(event) }
  const open = () => new UsageStore(join(directory, 'usage.sqlite'), guard)
  let usage = open()
  t.after(async () => { usage.close(); await rm(directory, { recursive: true, force: true }) })
  for (const id of ['one', 'two', 'three']) usage.operation(operation(id))
  const begin = (id: string) => usage.begin(id, 'openai', 'generation', 1, 'fixture', allowance)
  const first = begin('one')
  assert.equal(usage.budget?.status('one').held, 1)
  assert.equal(usage.budget?.status('two').tokens, 0)
  assert.throws(() => begin('one'), BudgetLimitError)
  assert.throws(() => begin('one'), BudgetLimitError)
  assert.equal(log.filter(entry => entry.userId === 'one' && entry.action === 'budget.block').length, 1)
  begin('two')
  assert.throws(() => begin('three'), BudgetLimitError)
  assert.ok(log.some(entry => !entry.userId && entry.action === 'budget.block'))
  usage.close()
  usage = open()
  usage.recoverInterrupted()
  assert.equal(usage.budget?.status().tokens, 160)
  assert.throws(() => begin('one'), BudgetLimitError)
  usage.observe(first.id, { input_tokens: 9 }, 'openai.responses')
  assert.equal(usage.budget?.status('one').tokens, 80)
  usage.observe(first.id, { output_tokens: 1 }, 'openai.responses')
  usage.observe(first.id, { output_tokens: 100 }, 'openai.responses')
  assert.equal(usage.budget?.status('one').tokens, 10)
  assert.equal(usage.budget?.status('one').held, 0)
  assert.ok(begin('three'))
  assert.ok(usage.begin('three', 'codex-local', 'analysis', 1, 'fixture'))
  assert.equal(usage.budget?.status().tokens, 170)
  usage.budget?.prune(new Date(Date.now() + 2 * 86400_000))
  assert.equal(usage.budget?.status().tokens, 0)
})

test('the workshop reserves the effective output ceiling and measures searches separately from the clock', async t => {
  const original = process.env
  process.env = { ...original, OPENAI_API_KEY: 'controlled-fixture', NODE_ENV: 'production' }
  const policy = budgetPolicy({ ...prices, T3_AI_USER_DAILY_USD: '1', T3_AI_USER_DAILY_TOKENS: '42000' })
  const usage = new UsageStore(':memory:', { policy, warn() {} })
  t.after(() => { process.env = original; usage.close() })
  usage.operation(operation('one'))
  let requests = 0
  const turn = () => openaiVisualTurn([{ type: 'text', text: 'synthetic input' }], {}, {
    workshop: true, signal: new AbortController().signal, workingDirectory: '.', onProgress() {}, maxOutputTokens: 128_000,
  }, true, async (_url, init) => {
    requests++
    const payload = JSON.parse(String(init?.body))
    assert.equal(payload.max_output_tokens, 32_000)
    assert.equal(payload.max_tool_calls, 6)
    assert.equal(usage.budget?.status('one').tokens, 42_000)
    assert.equal(usage.budget?.status('one').estimatedUsd, 0.168)
    return Response.json({ status: 'completed', model: 'fixture', usage: { input_tokens: 10, output_tokens: 2 },
      output: [{ type: 'clock_call' }, { type: 'web_search_call' },
        { type: 'message', phase: 'final_answer', content: [{ type: 'output_text', text: '{}' }] }] })
  })
  assert.equal(await withUsage(usage, 'one', turn), '{}')
  assert.equal(usage.budget?.status('one').tokens, 12)
  assert.equal(usage.budget?.status('one').estimatedUsd, 0.005018)
  await assert.rejects(withUsage(usage, 'one', turn), BudgetLimitError)
  assert.equal(requests, 1)
})

test('configured USD guard counts search calls and blocks dispatch before inference or charging', async t => {
  const original = process.env
  process.env = { ...original, OPENAI_API_KEY: 'controlled-fixture', NODE_ENV: 'production' }
  const events: BudgetWarning[] = []
  const usage = new UsageStore(':memory:', { policy: budgetPolicy(prices), warn: event => events.push(event) })
  t.after(() => { process.env = original; usage.close() })
  usage.operation(operation('one'))
  let started = 0, requests = 0
  const turn = () => openaiVisualTurn([{ type: 'text', text: 'synthetic input' }], {}, {
    signal: new AbortController().signal, workingDirectory: '.', onProgress() {}, onInference() { started++ }, maxOutputTokens: 1000,
  }, true, async () => {
    requests++
    return Response.json({ status: 'completed', model: 'fixture', usage: { input_tokens: 10, output_tokens: 2, output_tokens_details: { reasoning_tokens: 1 } },
      output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: '{}' }] }] })
  })
  await assert.rejects(turn(), /accounting context/)
  assert.equal(await withUsage(usage, 'one', turn), '{}')
  assert.equal(usage.budget?.status('one').estimatedUsd, 0.005018)
  await assert.rejects(withUsage(usage, 'one', turn), BudgetLimitError)
  assert.equal(started, 1)
  assert.equal(requests, 1)
  assert.equal(usage.calls('one').length, 1)
  assert.deepEqual(events, [{ action: 'budget.alert', userId: 'one' }, { action: 'budget.block', userId: 'one' }])
})

test('usage reports expose global budget totals only to current administrators', async t => {
  const database = openAppDatabase()
  const accounts = await createAccounts({ database, baseURL: 'http://localhost:5173', secret: randomUUID() + randomUUID() })
  const usage = new UsageStore(':memory:', { policy: budgetPolicy({}), warn() {} })
  t.after(async () => { usage.close(); await database.close() })
  const email = 'admin@example.test'
  const first = await accounts.createBootstrapInvitation(email)
  const admin = await accounts.acceptInvitation({ token: first.token, email, name: 'Admin', password: 'synthetic-test-password' })
  usage.operation(operation('another-user'))
  usage.begin('another-user', 'openai', 'analysis', 1, 'fixture', allowance)
  const report = () => usage.report(database, admin.id, new URLSearchParams('global=true'))
  assert.equal((await report()).globalBudget?.tokens, 128030)
  await database.db.updateTable('user').set({ role: 'user' }).where('id', '=', admin.id).execute()
  const personal = await report()
  assert.equal(personal.dailyBudget?.tokens, 0)
  assert.ok(!('globalBudget' in personal))
})
