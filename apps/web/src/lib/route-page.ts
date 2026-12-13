import { createElement, useSyncExternalStore, type ComponentType } from 'react'

/** One module request per page, including pointer/focus preloads. Only code
 * is cached. Subscribing to the active route keeps late imports from changing
 * the view and lets fast loads render without a Suspense fallback delay. */
export function routePage<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined
  let loaded: T | undefined
  let failure: unknown

  function preload() {
    return pending ??= load().then(page => {
      failure = undefined
      loaded = page
      return page
    }, error => {
      pending = undefined
      throw error
    })
  }
  function subscribe(notify: () => void) {
    let active = true
    if (!loaded) void preload().then(() => {
      if (active) notify()
    }, error => {
      if (active) { failure = error; notify() }
    })
    return () => { active = false }
  }
  function current() {
    if (failure) throw failure
    return loaded
  }
  return {
    preload: () => { void preload().catch(() => undefined) },
    usePage: () => useSyncExternalStore(subscribe, current),
  }
}

/** The wrapper keeps a stable identity across renders and forwards only the
 * props of the selected page. The fallback can use the current language. */
export function pageWithFallback<Props extends object>(load: () => Promise<ComponentType<Props>>, Loading: ComponentType) {
  const route = routePage(load)
  function Page(props: Props) {
    const Component = route.usePage()
    return Component ? createElement(Component, props) : createElement(Loading)
  }
  return Object.assign(Page, { preload: route.preload })
}
