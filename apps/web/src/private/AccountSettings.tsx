import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApplicationSettingsDialog, SettingsTrigger } from '../components/ApplicationSettings'
import { AvatarSettings, ProfileAvatar } from '../components/ProfileAvatar'
import type { SettingsSection } from '../components/SettingsDialog'
import type { CreditSummary } from './account-api'
import { getAccountCopy } from './account-copy'
import { securityCopy } from './security-copy'
import { goTo, request, type AccountUser } from './api'
import { getPrivateCopy } from './copy'
import { getUsageCopy } from './usage-copy'
import { pages } from './workspace-pages'
import { WorkspaceIcon } from './WorkspaceIcon'
import { WorkshopSettings } from './WorkshopSettings'
import './account-settings.css'

const { ArchivedProjects, CreditWallet, People, SecuritySettings, UsagePage } = pages

type AccountProps = {
  user: AccountUser; language: string; linkedSection?: string
  onSignOut: () => void; signingOut: boolean; signOutFailed: boolean
}

// One request feeds the profile, wallet and invitation terms while settings are open.
function useAccountCredits() {
  const [credits, setCredits] = useState<CreditSummary | null>()
  useEffect(() => {
    let closed = false
    let pending: AbortController | undefined
    async function refresh() {
      if (closed || document.hidden) return
      pending?.abort()
      pending = new AbortController()
      const { signal } = pending
      try {
        const summary = await request<CreditSummary>('/api/credits', { signal })
        if (!signal.aborted) setCredits(summary)
      } catch {
        if (!signal.aborted) setCredits(null)
      }
    }
    // Let Strict Mode finish replaying the mount before starting the request.
    queueMicrotask(refresh)
    const interval = setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('t3:credits-changed', refresh)
    return () => {
      closed = true
      pending?.abort()
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('t3:credits-changed', refresh)
    }
  }, [])
  return credits
}

function AccountProfile({ user, language, balance, onCredits }: Pick<AccountProps, 'user' | 'language'> & { balance?: number; onCredits: () => void }) {
  const a = getAccountCopy(language)
  return <div className="account-identity">
    <AvatarSettings name={user.name} />
    <div className="account-details">
      <strong title={user.name}>{user.name}</strong>
      <span title={user.email}>{user.email}</span>
    </div>
    {typeof balance === 'number' && <button type="button" className="account-balance" title={a.credits} onClick={onCredits}>
      {balance.toLocaleString(language)} {a.creditUnit}
    </button>}
  </div>
}

export function AccountSettings(props: AccountProps) {
  const [section, setSection] = useState<string>()
  useEffect(() => {
    const showGeneration = () => setSection('generation')
    const showAccount = () => setSection('general')
    window.addEventListener('t3:open-generation-settings', showGeneration)
    window.addEventListener('t3:open-account-settings', showAccount)
    return () => {
      window.removeEventListener('t3:open-generation-settings', showGeneration)
      window.removeEventListener('t3:open-account-settings', showAccount)
    }
  }, [])
  function close() {
    setSection(undefined)
    if (props.linkedSection) goTo('/app', true)
  }
  const initialSection = props.linkedSection ?? section
  return <>
    <SettingsTrigger avatar={<ProfileAvatar name={props.user.name} />} onOpen={() => setSection('general')} />
    {initialSection && <AccountDialog {...props} initialSection={initialSection} onClose={close} />}
  </>
}

function AccountDialog({ user, language, linkedSection, initialSection, onClose, onSignOut, signingOut, signOutFailed }: AccountProps & { initialSection: string; onClose: () => void }) {
  const credits = useAccountCredits()
  const { t } = useTranslation('assets')
  const c = getPrivateCopy(language)
  const a = getAccountCopy(language)
  const usage = getUsageCopy(language)
  const sections: SettingsSection[] = [
    { id: 'security', label: securityCopy(language).title, icon: <WorkspaceIcon name="security" />,
      content: <SecuritySettings key={user.id} user={user} language={language} /> },
    { id: 'archive', label: c.archivedProjects, description: c.archiveDescription, icon: <WorkspaceIcon name="archive" />,
      content: <ArchivedProjects c={c} language={language} /> },
    { id: 'generation', label: t('workshop.generation'), icon: <WorkspaceIcon name="assets" />,
      content: <WorkshopSettings credits={credits} /> },
    { id: 'credits', label: a.credits, description: a.walletIntro, icon: <WorkspaceIcon name="credits" />,
      content: <CreditWallet c={c} language={language} credits={credits} /> },
    { id: 'usage', label: usage.title, description: usage.intro, icon: <WorkspaceIcon name="usage" />,
      content: <UsagePage language={language} /> },
  ]
  if (user.role === 'admin' || user.canInvite) {
    sections.push({ id: 'users', label: user.role === 'admin' ? c.users : a.invitations, icon: <WorkspaceIcon name="users" />,
      content: <People c={c} user={user} language={language} trial={credits} /> })
  }

  return <ApplicationSettingsDialog
    onClose={onClose}
    navigationFooter={<>
      <button type="button" className="account-sign-out" disabled={signingOut} onClick={onSignOut}>
        <WorkspaceIcon name="signOut" /><span>{signingOut ? c.pending : c.signOut}</span>
      </button>
      {signOutFailed && <p role="alert">{c.genericError}</p>}
    </>}
    profile={select => <AccountProfile user={user} language={language} balance={credits?.balance} onCredits={() => select('credits')} />}
    sections={sections}
    // Only explicit account URLs participate in history. Opening the avatar
    // over a project must leave its URL, selection and unsaved draft intact.
    route={{
      section: initialSection,
      onSelect: id => {
        if (linkedSection && id !== linkedSection && id !== 'generation' && sections.some(section => section.id === id)) goTo('/app/' + id)
      },
    }}
  />
}
