import { useCallback, useEffect, useRef, useState } from 'react'
import { PrivateApiError, request, type AccountUser } from './api'

type SessionMessage = 'expired' | 'unavailable' | 'recoveryDone' | 'genericError'

export function useSession() {
  const [user, setUser] = useState<AccountUser | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [message, setMessage] = useState<SessionMessage | null>(null)
  const channel = useRef<BroadcastChannel | null>(null)
  const sequence = useRef(0)
  const authenticated = useRef(false)

  const checkSession = useCallback(async (signal?: AbortSignal) => {
    // Explicit account changes and newer checks supersede stale responses.
    const current = ++sequence.current
    try {
      const data = await request<{ user: AccountUser }>('/api/me', { signal, referrerPolicy: 'no-referrer' }, false)
      if (current !== sequence.current || signal?.aborted) return
      if (!data.user?.id) throw new Error('Invalid session response')
      authenticated.current = true
      setUser(data.user)
      setStatus('ready')
      setMessage(null)
    } catch (reason) {
      if (current !== sequence.current || signal?.aborted) return
      if (reason instanceof PrivateApiError && reason.status === 401) {
        authenticated.current = false
        setUser(null)
        setStatus('ready')
      } else if (authenticated.current) setMessage('unavailable')
      else setStatus('unavailable')
    }
  }, [])

  useEffect(() => {
    const abort = new AbortController()
    const check = () => { void checkSession(abort.signal) }
    // React Strict Mode remounts effects synchronously in development.
    queueMicrotask(() => { if (!abort.signal.aborted) check() })
    function revalidate() {
      // A late 401 may belong to a previous account. Never trust a message
      // from another tab as proof of identity either. Read the current cookie.
      authenticated.current = false
      setUser(null)
      setStatus('loading')
      check()
    }
    function expired() { setMessage('expired'); revalidate() }
    function restore(event: PageTransitionEvent) { if (event.persisted) revalidate() }
    function focus() { if (!document.hidden) check() }
    window.addEventListener('t3:session-expired', expired)
    window.addEventListener('pageshow', restore)
    window.addEventListener('focus', focus)
    const interval = setInterval(() => { if (authenticated.current) focus() }, 60_000)
    try {
      channel.current = new BroadcastChannel('t3:session')
      // Preserve an editor draft if another tab signs in to the same account.
      channel.current.onmessage = () => authenticated.current ? check() : revalidate()
    } catch { /* Focus and page restoration still check the cookie. */ }
    return () => {
      abort.abort()
      clearInterval(interval)
      channel.current?.close()
      channel.current = null
      window.removeEventListener('t3:session-expired', expired)
      window.removeEventListener('pageshow', restore)
      window.removeEventListener('focus', focus)
    }
  }, [checkSession])

  function changeAccount(account: AccountUser | null, notice: SessionMessage | null = null) {
    sequence.current++
    authenticated.current = !!account
    setUser(account)
    setStatus('ready')
    setMessage(notice)
    channel.current?.postMessage('changed')
  }
  function retry() { setStatus('loading'); void checkSession() }
  return { user, status, message, setMessage, changeAccount, retry }
}

export type Session = ReturnType<typeof useSession>
