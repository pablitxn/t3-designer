import type { ReactNode } from 'react'
import { allowPrefetch, preloadWorkspacePage } from './workspace-pages'
import { goTo } from './api'
import { getPrivateCopy } from './copy'
import { button } from './ui'
import { WorkspaceIcon } from './WorkspaceIcon'

export function RouteLink({ href, children, className = button, current = false, title, 'aria-label': label }: {
  href: string; children: ReactNode; className?: string; current?: boolean; title?: string; 'aria-label'?: string
}) {
  const preload = () => { if (allowPrefetch()) preloadWorkspacePage(href) }
  return <a onPointerEnter={preload} onFocus={preload} href={href} title={title} aria-label={label} className={className} aria-current={current ? 'page' : undefined} onClick={event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    goTo(href)
  }}>{children}</a>
}

export function WorkspaceNavigation({ path, language }: { path: string; language: string }) {
  const c = getPrivateCopy(language)
  const inProjects = path === '/app' || path === '/app/archive' || path === '/app/generate' || path.startsWith('/app/projects/')
  return <nav className="account-nav" aria-label={c.workspace}>
    <RouteLink href="/app" current={inProjects} className="account-link">
      <WorkspaceIcon name="projects" size={19} />{c.projects}
    </RouteLink>
    <RouteLink href="/app/assets" current={path === '/app/assets'} className="account-link">
      <WorkspaceIcon name="assets" size={19} />{c.assets}
    </RouteLink>
  </nav>
}
