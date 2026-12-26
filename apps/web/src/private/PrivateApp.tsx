import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ApplicationSettings } from '../components/ApplicationSettings'
import { listenForThemeChanges } from '../lib/theme'
import { analytics } from '../lib/analytics'
import { getPrivateCopy, type PrivateCopy } from './copy'
import { goTo, mutate, PrivateApiError, request, type AccountUser } from './api'
import { button, Field, Feedback, input, muted, primary } from './ui'
import { pages, preloadWorkspacePage } from './workspace-pages'
import { getAccountCopy } from './account-copy'
import type { InvitationMetadata } from './account-api'
import { getUsageCopy } from './usage-copy'
import { WorkspaceNavigation } from './WorkspaceNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { PlanMark } from './PlanMark'
import { StudioMark } from '../components/StudioMark'
import './workspace.css'

const { UsagePage, ProjectEditor, Projects, AssetsExplorer, CreditWallet, People, ProjectGenerator } = pages

function AccountForm({ invitation, recovery, token, c, language, onSignedIn, onRecovered }: { invitation: boolean; recovery: boolean; token: string; c: PrivateCopy; language: string; onSignedIn: (user: AccountUser) => void; onRecovered: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const passwordId = useId()
  const [metadata, setMetadata] = useState<InvitationMetadata | null>(null)
  const [checkingInvitation, setCheckingInvitation] = useState(invitation && !!token)
  const [invalidInvitation, setInvalidInvitation] = useState(false)
  const a = getAccountCopy(language)
  useEffect(() => {
    if (!invitation || !token) return
    const abort = new AbortController()
    void request<{ invitation: InvitationMetadata }>('/api/account/invitation', { method: 'POST', body: JSON.stringify({ token }), signal: abort.signal }, false).then(data => { setMetadata(data.invitation); setCheckingInvitation(false) }).catch(() => { if (!abort.signal.aborted) { setInvalidInvitation(true); setCheckingInvitation(false) } })
    return () => abort.abort()
  }, [invitation, token])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || checkingInvitation || invalidInvitation || ((invitation || recovery) && !token)) return
    const data = new FormData(event.currentTarget)
    setBusy(true); setError('')
    try {
      if (recovery) {
        await mutate('/api/account/reset-password', { token, password: String(data.get('password')) }, 'POST', false)
        onRecovered(); goTo('/login', true, true); return
      }
      pages.Projects.preload()
      const body = { email: String(data.get('email')).trim(), password: String(data.get('password')), ...(invitation ? { token, name: String(data.get('name')).trim() } : {}) }
      const { user } = await mutate<{ user: AccountUser }>(`/api/account/${invitation ? 'accept-invitation' : 'sign-in'}`, body, 'POST', false)
      onSignedIn(user)
    } catch (reason) {
      setError(reason instanceof PrivateApiError && reason.status < 500 ? recovery ? c.recoveryFailed : invitation ? c.inviteFailed : c.loginFailed : c.serverUnavailable)
    } finally { setBusy(false) }
  }
  return <div className="account-entry">
    <div className="account-entry-layout">
      <div className="account-introduction">
        <h1>{recovery ? c.recoverTitle : invitation ? c.inviteTitle : c.loginTitle}</h1>
        <p>{recovery ? c.recoverIntro : invitation ? c.inviteIntro : c.loginIntro}</p>
        <PlanMark />
      </div>
      <section className="account-form" aria-label={recovery ? c.resetPassword : invitation ? c.acceptInvite : c.signIn}>
      {metadata && <div className="tw:mb-6 tw:rounded-lg tw:bg-[var(--settings-accent-soft)] tw:p-4 tw:text-sm tw:leading-6"><strong>{metadata.tier === 'premium' ? a.premium : `${metadata.trialCredits} ${a.creditUnit} · ${metadata.trialDays} ${language.startsWith('es') ? 'días' : language.startsWith('fr') ? 'jours' : 'days'}`}</strong><p className="tw:mb-0 tw:text-xs">{metadata.tier === 'premium' ? a.invitePremium : a.trialWelcome}</p><p className="tw:mb-0 tw:text-xs">{a.free}</p></div>}
      {checkingInvitation ? <p role="status" className={muted}>{c.loading}</p> : invalidInvitation || ((invitation || recovery) && !token) ? <Feedback message={recovery ? c.recoveryFailed : c.invalidInvite} error /> : <form onSubmit={event => { void submit(event) }} className="tw:flex tw:flex-col tw:gap-5" aria-busy={busy}>
        {invitation && <Field label={c.name}><input className={input} name="name" autoComplete="name" required maxLength={100} disabled={busy} /></Field>}
        {!recovery && <Field label={c.email}><input className={input} name="email" type="email" autoComplete="email" defaultValue={metadata?.email ?? ''} required maxLength={254} disabled={busy} /></Field>}
        <div className="tw:grid tw:gap-2">
          <label className="tw:text-sm tw:font-medium" htmlFor={passwordId}>{c.password}</label>
          <div className="account-password">
            <input id={passwordId} className={input} name="password" type={showPassword ? 'text' : 'password'}
              autoComplete={invitation || recovery ? 'new-password' : 'current-password'}
              aria-describedby={invitation || recovery ? passwordId + '-help' : undefined}
              minLength={invitation || recovery ? 12 : undefined} maxLength={128} required disabled={busy} />
            <button type="button" aria-label={showPassword ? c.hidePassword : c.showPassword} title={showPassword ? c.hidePassword : c.showPassword}
              disabled={busy} onClick={() => setShowPassword(previous => !previous)}>
              <WorkspaceIcon name={showPassword ? 'hide' : 'show'} size={20} />
            </button>
          </div>
          {(invitation || recovery) && <span id={passwordId + '-help'} className={`${muted} tw:text-xs`}>{c.passwordHelp}</span>}
        </div>
        <Feedback message={error} error />
        <button type="submit" disabled={busy} className={primary}>
          {busy ? c.pending : recovery ? c.resetPassword : invitation ? c.acceptInvite : c.signIn} <WorkspaceIcon name="arrow" />
        </button>
      </form>}
      <div className="account-support">
        {!recovery && <p>{c.invitedOnly}</p>}
        {!invitation && <p>{c.recoveryHelp}</p>}
        <a href="/#apartment">{c.exploreDemo} <WorkspaceIcon name="arrow" size={16} /></a>
      </div>
      </section>
    </div>
  </div>
}

export default function PrivateApp() {
  const { i18n } = useTranslation('common')
  const language = i18n.resolvedLanguage || 'en'
  const c = getPrivateCopy(language)
  const [path, setPath] = useState(window.location.pathname.replace(/\/$/, ''))
  const [user, setUser] = useState<AccountUser | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '')
  const invitation = path === '/invite'
  const recovery = path === '/recover'
  const accountPage = path === '/login' || invitation || recovery
  const projectId = /^\/app\/projects\/([a-zA-Z0-9-]+)\/?$/.exec(path)?.[1]
  const mounted = useRef(true)
  const sessionEpoch = useRef(0)
  const sessionCheckSequence = useRef(0)
  const authenticated = useRef(false)
  const requestedProject = useRef<string | undefined>(undefined)
  const currentCopy = useRef(c)
  useEffect(() => { currentCopy.current = c }, [c])
  useEffect(listenForThemeChanges, [])
  // Fetch only the requested route's code while the session check is pending.
  useEffect(() => { if (status === 'loading') preloadWorkspacePage(path) }, [status, path])
  useEffect(() => { analytics.view(null, false); if (/^\/(invite|recover)\/?$/.test(window.location.pathname) && window.location.hash) window.history.replaceState(null, '', window.location.pathname) }, [])
  useEffect(() => { const listener = () => setPath(window.location.pathname.replace(/\/$/, '')); window.addEventListener('popstate', listener); return () => window.removeEventListener('popstate', listener) }, [])
  useEffect(() => { document.title = `${accountPage ? recovery ? c.resetPassword : invitation ? c.acceptInvite : c.signIn : c.workspace} · T3 Designer` }, [accountPage, invitation, recovery, c])
  const checkSession = useCallback(async (signal?: AbortSignal) => {
    const epoch = sessionEpoch.current
    const sequence = ++sessionCheckSequence.current
    try { const data = await request<{ user: AccountUser }>('/api/me', { signal }, false); if (!signal?.aborted && mounted.current && epoch === sessionEpoch.current && sequence === sessionCheckSequence.current) { authenticated.current = true; setUser(data.user); setStatus('ready'); setError('') } }
    catch (reason) { if (signal?.aborted || !mounted.current || epoch !== sessionEpoch.current || sequence !== sessionCheckSequence.current) return; if (reason instanceof PrivateApiError && reason.status === 401) { authenticated.current = false; setUser(null); setStatus('ready') } else if (authenticated.current) setError(currentCopy.current.unavailable); else setStatus('unavailable') }
  }, [])
  useEffect(() => { mounted.current = true; const abort = new AbortController(); void checkSession(abort.signal); return () => { mounted.current = false; abort.abort() } }, [checkSession])
  useEffect(() => {
    function expired() {
      // Clear mounted private data immediately, then check the current cookie.
      // A late 401 from another tab's previous account is not proof that the
      // account now signed in has expired as well.
      sessionEpoch.current++; authenticated.current = false; setUser(null); setStatus('loading'); setError(c.expired)
      void checkSession()
    }
    window.addEventListener('t3:session-expired', expired)
    return () => window.removeEventListener('t3:session-expired', expired)
  }, [c.expired, checkSession])
  useEffect(() => {
    if (status !== 'ready' || user || accountPage) return
    // Keep only the recognized project and section in this tab during sign-in. Never
    // write private links to browser storage or accept arbitrary redirects.
    requestedProject.current = projectId && '/app/projects/' + projectId + (window.location.hash === '#planning' ? '#planning' : '')
    goTo('/login', true, true)
  }, [status, user, accountPage, projectId])
  function signedIn(account: AccountUser) {
    sessionEpoch.current++
    authenticated.current = true
    setUser(account); setStatus('ready'); setError('')
    const destination = requestedProject.current
    requestedProject.current = undefined
    goTo(destination && !invitation ? destination : '/app', true)
  }
  useEffect(() => { if (!user) return; const onFocus = () => { if (!document.hidden) void checkSession() }; window.addEventListener('focus', onFocus); const interval = setInterval(onFocus, 60_000); return () => { window.removeEventListener('focus', onFocus); clearInterval(interval) } }, [user, checkSession])
  async function signOut() { if (busy || !window.dispatchEvent(new CustomEvent('t3:before-navigate', { cancelable: true }))) return; setBusy(true); setError(''); try { await mutate('/api/account/sign-out', {}); sessionEpoch.current++; authenticated.current = false; setUser(null); setStatus('ready'); goTo('/login', true, true) } catch { setError(c.genericError) } finally { setBusy(false) } }
  return <main className="account-workspace">
    <header className="account-header">
      <a className="account-brand" href="/"><StudioMark />T3 Designer</a>
      <div className="account-actions">
        <a href="/#apartment" aria-label={c.demo} title={c.demo}><WorkspaceIcon name="demo" /><span>{c.demo}</span></a>
        <ApplicationSettings key={user?.id ?? 'guest'} sections={user ? [{
          id: 'usage', label: getUsageCopy(language).title, description: getUsageCopy(language).intro,
          icon: <WorkspaceIcon name="usage" />,
          content: <UsagePage key={user.id} language={language} embedded />,
        }] : []} />
        {user && <button className={button} aria-label={busy ? c.pending : c.signOut} title={c.signOut} disabled={busy} onClick={() => { void signOut() }}>
          <WorkspaceIcon name="signOut" /><span>{busy ? c.pending : c.signOut}</span>
        </button>}
      </div>
    </header>
    {status === 'loading' ? <p className={`${muted} tw:p-10 tw:text-center`} role="status">{c.loading}</p> : status === 'unavailable' ? <div className="tw:mx-auto tw:max-w-lg tw:p-8"><Feedback message={c.unavailable} error /><button className={button} onClick={() => { setStatus('loading'); void checkSession() }}>{c.retry}</button></div> : accountPage ? <><div className="tw:mx-auto tw:max-w-5xl tw:px-5"><Feedback message={error} /></div><AccountForm key={path} invitation={invitation} recovery={recovery} token={token} c={c} language={language} onSignedIn={signedIn} onRecovered={() => { sessionEpoch.current++; authenticated.current = false; setUser(null); setStatus('ready'); setError(c.recoveryDone) }} /></> : user ? <div className="account-shell">
      <WorkspaceNavigation user={user} path={path} language={language} />
      <div className="account-content">
        <Feedback message={error} error />
        {projectId ? <ProjectEditor key={`${user.id}:${projectId}`} id={projectId} c={c} />
        : path === '/app/assets' ? <AssetsExplorer key={user.id} />
        : path === '/app/generate' ? <ProjectGenerator key={user.id} c={c} language={language} />
        : path === '/app/usage' ? <UsagePage key={user.id} language={language} />
        : path === '/app/credits' ? <CreditWallet key={user.id} c={c} language={language} />
        : path === '/app/users' && (user.role === 'admin' || user.canInvite) ? <People key={user.id} c={c} user={user} language={language} />
        : <Projects key={user.id} c={c} language={language} />}
      </div>
    </div> : null}
  </main>
}
