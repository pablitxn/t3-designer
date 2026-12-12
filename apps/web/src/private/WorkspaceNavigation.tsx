import type { ReactNode } from 'react'
import { CreditBadge } from './AccountHub'
import { getAccountCopy } from './account-copy'
import { goTo, type AccountUser } from './api'
import { getPrivateCopy } from './copy'
import { getUsageCopy } from './usage-copy'
import { button } from './ui'
import { WorkspaceIcon } from './WorkspaceIcon'

export function RouteLink({ href, children, className = button, current = false, title }: { href: string; children: ReactNode; className?: string; current?: boolean; title?: string }) {
  return <a href={href} title={title} className={className} aria-current={current ? 'page' : undefined} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    goTo(href)
  }}>{children}</a>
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
