import { useEffect, useState, type FormEvent } from 'react'
import { mutate, PrivateApiError, request, type AccountUser } from './api'
import { getPrivateCopy } from './copy'
import { securityAction, securityCopy } from './security-copy'
import { button, Feedback, Field, input, muted, panel, primary } from './ui'

type MailStatus = { verified: boolean; delivery: boolean; expiresAt: string | null }
type Entry = {
  id: string; createdAt: string; action: string; result: 'success' | 'denied' | 'failed'
  actorId: string | null; targetId: string | null; projectId: string | null
  permission: 'viewer' | 'editor' | 'standard' | 'premium' | null; canDuplicate: boolean | null; canViewBudget: boolean | null
}
type Activity = { events: Entry[]; before: string | null; retentionDays: number }
const endpoint = '/api/account/email-verification'

export function SecuritySettings({ user, language }: { user: AccountUser; language: string }) {
  const c = getPrivateCopy(language), s = securityCopy(language)
  const [status, setStatus] = useState<MailStatus>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    const abort = new AbortController()
    void request<MailStatus>(endpoint, { signal: abort.signal }).then(data => {
      if (!abort.signal.aborted) { setStatus(data); setError('') }
    }).catch(() => { if (!abort.signal.aborted) setError(c.unavailable) })
    return () => abort.abort()
  }, [refresh, c.unavailable])
  useEffect(() => {
    if (!status?.expiresAt) return
    const timer = setTimeout(() => {
      setStatus(previous => previous && { ...previous, expiresAt: null })
      setNotice(s.expired)
    }, Math.max(0, Date.parse(status.expiresAt) - Date.now()))
    return () => clearTimeout(timer)
  }, [status?.expiresAt, s.expired])
  async function update(action: 'request' | 'confirm' | 'cancel', code?: string) {
    if (busy || !status) return
    setBusy(true); setNotice(''); setError('')
    try {
      const result = await mutate<{ expiresAt?: string }>(endpoint, { action, code })
      setStatus({ ...status, verified: action === 'confirm', expiresAt: result.expiresAt ?? null })
      if (action === 'cancel') setNotice(s.canceled)
    } catch (reason) {
      const response = reason instanceof PrivateApiError ? reason.status : 0
      setError(response === 429 ? s.slow : response === 503 ? s.unavailable : response === 400 ? s.invalid : c.genericError)
      if (response === 409) setRefresh(value => value + 1)
    } finally { setBusy(false) }
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code')).trim()
    event.currentTarget.reset()
    void update('confirm', code)
  }
  return <div className="tw:grid tw:min-w-0 tw:gap-6">
    <section className={panel + ' tw:grid tw:min-w-0 tw:gap-3 tw:p-5'}>
      <header>
        <h2 className="tw:m-0 tw:break-all tw:text-base tw:font-semibold">{user.email}</h2>
        <p className={muted + ' tw:mt-1 tw:mb-0 tw:break-all tw:text-xs'}>{s.account} · {user.id}</p>
      </header>
      {!status && (error ? <button className={button} onClick={() => setRefresh(value => value + 1)}>{c.retry}</button> : <p role="status">{c.loading}</p>)}
      {status && <strong role="status" className="tw:text-sm tw:font-medium">{status.verified ? '✓ ' + s.verified : s.pending}</strong>}
      {status && !status.verified && <>
        <p className={muted + ' tw:m-0 tw:text-sm tw:leading-6'}>{s.why} {!status.delivery && s.manual}</p>
        <div className="tw:flex tw:flex-wrap tw:gap-2">
          {status.delivery && <button className={button} disabled={busy} onClick={() => { void update('request') }}>{status.expiresAt ? s.resend : s.send}</button>}
          {status.expiresAt && <button className={button} disabled={busy} onClick={() => { void update('cancel') }}>{s.cancel}</button>}
        </div>
        {(status.expiresAt || !status.delivery) && <form className="tw:grid tw:gap-3" onSubmit={submit}>
          <Field label={s.code} help={status.expiresAt ? s.until.replace('{time}', new Date(status.expiresAt).toLocaleTimeString(language)) : undefined}>
            <input disabled={busy} name="code" type="text" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} required minLength={22} maxLength={22} className={input + ' tw:font-mono'} />
          </Field>
          <button disabled={busy} className={primary}>{busy ? c.pending : s.confirm}</button>
        </form>}
      </>}
      <Feedback error message={error} /><Feedback message={notice} />
    </section>
    {user.role === 'admin' && <SecurityActivity language={language} />}
  </div>
}

function SecurityActivity({ language }: { language: string }) {
  const c = getPrivateCopy(language), s = securityCopy(language)
  const [query, setQuery] = useState({ result: '', before: '' })
  const [data, setData] = useState<Activity>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const abort = new AbortController()
    const params = new URLSearchParams()
    if (query.result) params.set('result', query.result)
    if (query.before) params.set('before', query.before)
    void request<Activity>('/api/account/security-events?' + params, { signal: abort.signal }).then(page => {
      if (!abort.signal.aborted) setData(page)
    }).catch(() => { if (!abort.signal.aborted) setError(true) })
    return () => abort.abort()
  }, [query])
  function page(result: string, before = '') {
    setData(undefined); setError(false); setQuery({ result, before })
  }
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' })
  return <section className="tw:min-w-0" aria-label={s.activity}>
    <h2 className="tw:m-0 tw:text-lg tw:font-medium">{s.activity}</h2>
    {data && <p className={muted + ' tw:text-xs'}>{s.retention.replace('{days}', String(data.retentionDays))}</p>}
    <div className="tw:my-4 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
      <select aria-label={s.all} className={input + ' tw:w-auto! tw:max-w-full'} value={query.result} onChange={event => page(event.target.value)}>
        <option value="">{s.all}</option>
        {(['success', 'denied', 'failed'] as const).map(result => <option key={result} value={result}>{s[result]}</option>)}
      </select>
      <button className={button} onClick={() => page(query.result)}>{query.before ? s.latest : s.refresh}</button>
    </div>
    {!data && !error && <p role="status">{c.loading}</p>}
    <Feedback error message={error ? c.unavailable : ''} />
    {data?.events.length === 0 && <p className={muted}>{s.empty}</p>}
    {data?.events.map(entry => <details key={entry.id} className="security-event">
      <summary>
        <span><b>{securityAction(entry.action, language)}</b><time dateTime={entry.createdAt}>{date.format(new Date(entry.createdAt))}</time></span>
        <span data-result={entry.result}>{s[entry.result]}</span>
      </summary>
      <dl>
        <dt>{s.actor}</dt><dd>{entry.actorId ?? s.anonymous}</dd>
        {entry.targetId && <><dt>{s.target}</dt><dd>{entry.targetId}</dd></>}
        {entry.projectId && <><dt>{s.project}</dt><dd>{entry.projectId}</dd></>}
        {entry.permission && <><dt>{c.access}</dt><dd>{entry.permission === 'viewer' || entry.permission === 'editor' ? c[entry.permission] : entry.permission}</dd></>}
        {entry.canDuplicate !== null && <><dt>{s.details}</dt><dd>{entry.canDuplicate ? s.duplicate : s.noCopy} · {entry.canViewBudget ? s.budget : s.noBudget}</dd></>}
      </dl>
    </details>)}
    {data?.before && <button className={button + ' tw:mt-4'} onClick={event => {
      event.currentTarget.closest('section')?.scrollIntoView({ block: 'start' })
      page(query.result, data.before!)
    }}>{s.earlier}</button>}
  </section>
}
