import { useEffect } from 'react'
import { isPrivacyPath } from '../lib/privacy-route'
import { routePage } from '../lib/route-page'
import { goTo } from './api'
import { useSession, type Session } from './useSession'
import { publicApp, preloadPublicEntry } from '../public-pages'

const privateApp = routePage(() => import('./PrivateApp').then(module => module.default))
const isAccountPath = (path: string) => /^\/(app(?:\/|$)|login\/?$|invite\/?$|recover\/?$)/.test(path)

// Private routes can load their shell in parallel with the session check.
if (isAccountPath(window.location.pathname)) privateApp.preload()

function GuestPage() {
  const Page = publicApp.usePage()
  return Page ? <Page /> : <Loading />
}

function Loading() {
  return <div className="workspace-loading" role="status">T3 Designer…</div>
}

function AccountPage({ path, session }: { path: string; session: Session }) {
  const Page = privateApp.usePage()
  return Page ? <Page path={path} session={session} /> : <Loading />
}

export default function FullApp({ path }: { path: string }) {
  const session = useSession()
  const { user, status } = session
  const account = isAccountPath(path)
  const redirect = !!user && ((!account && !isPrivacyPath(path)) || path === '/login')
  const guest = !account && status === 'ready' && !user

  useEffect(() => {
    if (redirect) goTo('/app', true)
    else if (guest) preloadPublicEntry()
  }, [redirect, guest])

  if (guest) return <GuestPage />
  if (redirect || (!account && status === 'loading')) return <Loading />
  return <AccountPage path={path} session={session} />
}
