import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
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
import { AccountSettings } from './AccountSettings'
import type { Session } from './useSession'
import { PrivacyPage } from '../components/PrivacyPage'
import { isPrivacyPath } from '../lib/privacy-route'
import { privacyCopy } from '../lib/privacy-copy'
import { RouteLink, WorkspaceNavigation } from './WorkspaceNavigation'
import { WorkspaceIcon } from './WorkspaceIcon'
import { PlanMark } from './PlanMark'
import { StudioMark } from '../components/StudioMark'
import './workspace.css'

const { ProjectEditor, Projects, AssetsExplorer, ProjectGenerator } = pages

function AccountForm({ guest, invitation, recovery, token, c, language, onSignedIn, onRecovered }: { guest: boolean; invitation: boolean; recovery: boolean; token: string; c: PrivateCopy; language: string; onSignedIn: (user: AccountUser) => void; onRecovered: () => void }) {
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
        {guest && <a href="/#apartment">{c.exploreDemo} <WorkspaceIcon name="arrow" size={16} /></a>}
      </div>
      </section>
    </div>
  </div>
}

export default function PrivateApp({ path, session }: { path: string; session: Session }) {
  const { i18n } = useTranslation('common')
  const language = i18n.resolvedLanguage || 'en'
  const c = getPrivateCopy(language)
  const { user, status, changeAccount, message, setMessage, retry } = session
  const [busy, setBusy] = useState(false)
  const error = message ? c[message] : ''
  const privacy = isPrivacyPath(path)
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') || '')
  const invitation = path === '/invite'
  const recovery = path === '/recover'
  const accountPage = path === '/login' || invitation || recovery
  const linkedSection = path === '/app/credits' ? 'credits' : path === '/app/usage' ? 'usage'
    : path === '/app/archive' ? 'archive'
    : path === '/app/security' ? 'security'
    : path === '/app/users' && (user?.role === 'admin' || user?.canInvite) ? 'users' : undefined
  const title = privacy ? privacyCopy[language === 'es' || language === 'fr' ? language : 'en'].policy
    : recovery ? c.resetPassword : invitation ? c.acceptInvite : accountPage ? c.signIn : path === '/app' ? c.projects : c.workspace
  const projectId = /^\/app\/projects\/([a-zA-Z0-9-]+)\/?$/.exec(path)?.[1]
  // Capture the section before the redirect clears it, including on effect replay.
  const section = ['#planning', '#editor', '#renovations', '#walkthrough', '#info', '#projects', '#library', '#info/records', '#info/pending', '#info/energy'].includes(window.location.hash) ? window.location.hash : ''
  const requestedProject = useRef<string | undefined>(undefined)
  const projectAccount = useRef<string | undefined>(undefined)
  useEffect(listenForThemeChanges, [])
  // Fetch only the requested route's code while the session check is pending.
  useEffect(() => { if (status === 'loading') preloadWorkspacePage(path) }, [status, path])
  useEffect(() => { analytics.view(null, false); if (/^\/(invite|recover)\/?$/.test(window.location.pathname) && window.location.hash) window.history.replaceState(null, '', window.location.pathname) }, [])
  useEffect(() => { document.title = `${title} · T3 Designer` }, [title])
  useEffect(() => {
    if (status !== 'ready' || accountPage) return
    if (user) {
      projectAccount.current = projectId ? user.id : undefined
      return
    }
    // Keep only the recognized project and section in this tab during sign-in. Never
    // write private links to browser storage or accept arbitrary redirects.
    requestedProject.current = projectId && '/app/projects/' + projectId + section
    goTo('/login', true, true)
  }, [status, user, accountPage, projectId, section])
  function signedIn(account: AccountUser) {
    changeAccount(account)
    // A cold link can be opened by any authorized account. Only the same
    // account may resume the previous project's URL after session expiry.
    const destination = !projectAccount.current || projectAccount.current === account.id ? requestedProject.current : undefined
    requestedProject.current = undefined
    projectAccount.current = undefined
    goTo(destination && !invitation ? destination : '/app', true)
  }
  async function signOut() {
    if (busy || !window.dispatchEvent(new CustomEvent('t3:before-navigate', { cancelable: true }))) return
    setBusy(true)
    setMessage(null)
    try {
      await mutate('/api/account/sign-out', {})
      changeAccount(null)
      goTo('/login', true, true)
    } catch { setMessage('genericError') }
    finally { setBusy(false) }
  }
  return <main className="account-workspace">
    <header className="account-header">
      {user ? <RouteLink className="account-brand" href="/app"><StudioMark />T3 Designer</RouteLink>
        : <a className="account-brand" href="/"><StudioMark />T3 Designer</a>}
      {user && !accountPage && !privacy && <WorkspaceNavigation path={path} language={language} />}
      <div className="account-actions">
        {status === 'ready' && !user && <a href="/#apartment" aria-label={c.demo} title={c.demo}><WorkspaceIcon name="demo" /><span>{c.demo}</span></a>}
        {user ? <AccountSettings key={user.id} user={user} language={language} linkedSection={linkedSection}
          onSignOut={signOut} signingOut={busy} signOutFailed={message === 'genericError'} />
          : <ApplicationSettings />}
      </div>
    </header>
    {privacy ? <PrivacyPage />
    : status === 'loading' ? <p className={`${muted} tw:p-10 tw:text-center`} role="status">{c.loading}</p>
    : status === 'unavailable' ? <div className="tw:mx-auto tw:max-w-lg tw:p-8">
      <Feedback message={c.unavailable} error />
      <button className={button} onClick={retry}>{c.retry}</button>
    </div>
    : accountPage ? <>
      <div className="tw:mx-auto tw:max-w-5xl tw:px-5"><Feedback message={error} /></div>
      <AccountForm guest={!user} key={path} invitation={invitation} recovery={recovery} token={token}
        c={c} language={language} onSignedIn={signedIn} onRecovered={() => changeAccount(null, 'recoveryDone')} />
    </>
    : user && (!linkedSection || linkedSection === 'archive') ? <div className="account-content">
      <Feedback message={error} error />
      {projectId ? <ProjectEditor key={`${user.id}:${projectId}`} id={projectId} c={c} />
      : path === '/app/assets' ? <AssetsExplorer key={user.id} />
      : path === '/app/generate' ? <ProjectGenerator key={user.id} c={c} language={language} />
      : <Projects key={user.id} c={c} language={language} />}
    </div> : null}
  </main>
}
