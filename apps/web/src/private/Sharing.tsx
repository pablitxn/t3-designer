import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocale } from '../i18n/useLocale'
import { mutate, PrivateApiError, request, type ProjectMember } from './api'
import type { PrivateCopy } from './copy'
import { securityCopy } from './security-copy'
import { button, Feedback, Field, input, muted, panel, primary } from './ui'

type Grant = Pick<ProjectMember, 'role' | 'canViewBudget' | 'canDuplicate'>
const minimal: Grant = { role: 'viewer', canViewBudget: false, canDuplicate: false }

export function Sharing({ id, c }: { id: string; c: PrivateCopy }) {
  const { locale } = useLocale()
  const s = securityCopy(locale)
  const [members, setMembers] = useState<ProjectMember[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [email, setEmail] = useState('')
  const [grant, setGrant] = useState(minimal)
  const form = useRef<HTMLFormElement>(null)
  const path = '/api/projects/' + id + '/members'
  const editing = members?.find(item => item.email === email.trim().toLowerCase())
  useEffect(() => {
    const abort = new AbortController()
    void request<{ members: ProjectMember[] }>(path, { signal: abort.signal }).then(data => {
      if (!abort.signal.aborted) setMembers(data.members)
    }).catch(() => { if (!abort.signal.aborted) setError(c.shareFailed) })
    return () => abort.abort()
  }, [path, c.shareFailed])

  function select(address: string) {
    const existing = members?.find(item => item.email === address.trim().toLowerCase())
    setEmail(address)
    setGrant(existing ? { role: existing.role, canViewBudget: existing.canViewBudget, canDuplicate: existing.canDuplicate } : minimal)
    setError(''); setNotice('')
  }
  async function share(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await mutate(path, { email: email.trim(), ...grant })
      select(''); setNotice(s.saved)
      setMembers((await request<{ members: ProjectMember[] }>(path)).members)
    } catch (reason) {
      setError(reason instanceof PrivateApiError && reason.status === 422 ? s.unverified : c.shareFailed)
    } finally { setBusy(false) }
  }
  async function remove(member: ProjectMember) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await mutate(path + '/' + member.userId, {}, 'DELETE')
      setMembers(previous => previous?.filter(item => item.userId !== member.userId) ?? [])
      if (editing?.userId === member.userId) select('')
      setNotice(s.removed)
    } catch { setError(c.shareFailed) }
    finally { setBusy(false) }
  }
  const summary = (permissions: Grant) => [c[permissions.role], permissions.canViewBudget ? s.withBudget : s.noBudget,
    permissions.canDuplicate ? s.withCopy : s.noCopy].join(' · ')
  return <section className={panel + ' tw:min-w-0 tw:p-5'}>
    <h2 className="tw:mt-0 tw:text-lg tw:font-medium">{c.shared}</h2>
    <p className={muted + ' tw:text-sm tw:leading-6'}>{s.verifiedOnly}</p>
    <form className="tw:grid tw:min-w-0 tw:gap-4" ref={form} onSubmit={event => { void share(event) }}>
      <Field label={c.memberEmail}>
        <input className={input} name="email" type="email" required maxLength={254} disabled={busy || !members} value={email} onChange={event => select(event.target.value)} />
      </Field>
      <Field label={c.access} help={s.plans}>
        <select className={input} name="role" disabled={busy} value={grant.role} onChange={event => setGrant({ ...grant, role: event.target.value === 'editor' ? 'editor' : 'viewer' })}>
          <option value="viewer">{c.viewer}</option><option value="editor">{c.editor}</option>
        </select>
      </Field>
      {(['canViewBudget', 'canDuplicate'] as const).map(key => {
        const label = key === 'canViewBudget' ? s.budget : s.duplicate
        return <label key={key} className="tw:flex tw:cursor-pointer tw:items-start tw:gap-3 tw:text-sm tw:font-medium">
          <input type="checkbox" className="tw:m-0 tw:mt-0.5 tw:size-4 tw:shrink-0 tw:accent-[var(--settings-accent)]"
            name={key} aria-label={label} checked={grant[key]} disabled={busy} onChange={event => setGrant({ ...grant, [key]: event.target.checked })} />
          <span>{label}<small className={muted + ' tw:mt-1 tw:block tw:text-xs tw:leading-5 tw:font-normal'}>{key === 'canViewBudget' ? s.budgetHelp : s.duplicateHelp}</small></span>
        </label>
      })}
      <div aria-live="polite" className="tw:rounded-xl tw:bg-[var(--settings-surface)] tw:p-3 tw:text-xs tw:leading-5">
        <b className="tw:block tw:font-medium">{s.preview}</b>{summary(grant)}
      </div>
      <div className="tw:flex tw:flex-wrap tw:gap-2">
        <button className={primary} disabled={busy || !members}>{busy ? c.pending : editing ? s.apply : c.addMember}</button>
        {editing && <button className={button} type="button" disabled={busy} onClick={() => select('')}>{c.cancel}</button>}
      </div>
    </form>
    <Feedback message={error} error /><Feedback message={notice} />
    {members?.length === 0 && <p className={muted + ' tw:text-xs tw:leading-5'}>{c.noMembers}</p>}
    {members?.map(member => <div key={member.userId} className="tw:mt-4 tw:border-0 tw:border-t tw:border-solid tw:border-[var(--settings-border)] tw:pt-4">
      <p className="tw:my-1 tw:break-all tw:text-sm">{member.email}</p>
      <p className={muted + ' tw:mt-0 tw:text-xs tw:leading-5'}>{member.emailVerified ? s.verified : s.pending} · {summary(member)}</p>
      <div className="tw:flex tw:flex-wrap tw:gap-2">
        <button className={button} disabled={busy} onClick={() => { select(member.email); form.current?.querySelector('select')?.focus() }}>{s.edit}</button>
        <button className={button} disabled={busy} onClick={() => { void remove(member) }}>{c.remove}</button>
      </div>
    </div>)}
  </section>
}
