import { useEffect, useState, type ReactNode } from 'react'
import type { CreditSummary } from './account-api'
import { preloadWorkspacePage } from './workspace-pages'
import { getAccountCopy } from './account-copy'
import { goTo, request, type AccountUser } from './api'
import { getPrivateCopy } from './copy'
import { getUsageCopy } from './usage-copy'
import { button } from './ui'
import { WorkspaceIcon } from './WorkspaceIcon'

export function RouteLink({ href, children, className = button, current = false, title }: { href: string; children: ReactNode; className?: string; current?: boolean; title?: string }) {
  const preload = () => preloadWorkspacePage(href)
  return <a onPointerEnter={preload} onFocus={preload} href={href} title={title} className={className} aria-current={current ? 'page' : undefined} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    goTo(href)
  }}>{children}</a>
}

function CreditBadge({ language }: { language: string }) {
  const [credits, setCredits] = useState<CreditSummary | null>(null)
  const a = getAccountCopy(language)
  useEffect(() => {
    const abort = new AbortController()
    const load = () => { if (!document.hidden) void request<CreditSummary>('/api/credits', { signal: abort.signal }).then(data => { if (typeof data.balance === 'number') setCredits(data) }).catch(() => undefined) }
    load(); const interval = setInterval(load, 30_000); window.addEventListener('t3:credits-changed', load)
    return () => { abort.abort(); clearInterval(interval); window.removeEventListener('t3:credits-changed', load) }
  }, [])
  return <RouteLink href="/app/credits" className="tw:mb-5 tw:block tw:rounded-lg tw:bg-[var(--settings-accent-soft)] tw:px-3 tw:py-3 tw:text-sm tw:text-[color:var(--settings-accent)] tw:no-underline">{credits ? `${credits.balance.toLocaleString(language)} ${a.creditUnit}` : a.credits}</RouteLink>
}

export function WorkspaceNavigation({ user, path, language }: { user: AccountUser; path: string; language: string }) {
  const c = getPrivateCopy(language)
  const a = getAccountCopy(language)
  const items = [
    { href: '/app', label: c.projects, icon: 'projects' },
    { href: '/app/assets', label: c.assets, icon: 'assets' },
    { href: '/app/credits', label: a.credits, icon: 'credits' },
    { href: '/app/usage', label: getUsageCopy(language).title, icon: 'usage' },
    ...(user.role === 'admin' || user.canInvite
      ? [{ href: '/app/users', label: user.role === 'admin' ? c.users : a.invitations, icon: 'users' as const }] : []),
  ] as const
  return <aside className="account-sidebar">
    <div className="account-identity">
      <div className="account-details">
        <strong title={user.name}>{user.name}</strong>
        <span title={user.email}>{user.email}</span>
      </div>
      <CreditBadge key={user.id} language={language} />
    </div>
    <nav aria-label={c.workspace}>
      {items.map(item => <RouteLink key={item.href} href={item.href}
        current={path === item.href || (item.href === '/app' && (path.startsWith('/app/projects/') || path === '/app/generate'))}
        className="account-link" title={item.label}>
        <WorkspaceIcon name={item.icon} size={19} /><span>{item.label}</span>
      </RouteLink>)}
    </nav>
  </aside>
}
