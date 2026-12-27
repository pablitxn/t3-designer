import { useEffect, useRef, useState } from 'react'
import { entry } from './app-routes'

export default function App() {
  const [path, setPath] = useState(window.location.pathname)
  const currentLocation = useRef({ path: window.location.pathname, url: window.location.pathname + window.location.search + window.location.hash })
  useEffect(() => {
    const onNavigation = (event: PopStateEvent) => {
      const nextPath = window.location.pathname
      // Ask the mounted editor before any route listener can discard its draft.
      // Programmatic navigation already dispatched this guard in goTo().
      if (event.isTrusted && nextPath !== currentLocation.current.path
        && !window.dispatchEvent(new CustomEvent('t3:before-navigate', { cancelable: true }))) {
        window.history.pushState(null, '', currentLocation.current.url)
        event.stopImmediatePropagation()
        return
      }
      currentLocation.current = { path: nextPath, url: window.location.pathname + window.location.search + window.location.hash }
      setPath(nextPath)
    }
    // Preloaded pages can mount their own listeners before this effect runs.
    window.addEventListener('popstate', onNavigation, true)
    return () => window.removeEventListener('popstate', onNavigation, true)
  }, [])
  const Page = entry.usePage()
  return Page ? <Page path={path.replace(/\/$/, '') || '/'} /> : <div className="workspace-loading" role="status">T3 Designer…</div>
}
