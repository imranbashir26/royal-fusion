import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/** Keep link navigation predictable across BrowserRouter history entries. */
export function RouteScrollManager() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const previous = useRef<{ key: string; pathname: string; hash: string } | null>(null)

  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual'
    const resetOnPageShow = () => { if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' }) }
    window.addEventListener('pageshow', resetOnPageShow)
    return () => window.removeEventListener('pageshow', resetOnPageShow)
  }, [])

  useLayoutEffect(() => {
    const resetOnHistory = () => {
      if (window.location.pathname !== location.pathname && !window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }
    const resetBeforeLinkNavigation = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
      if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return
      const destination = new URL(anchor.href, window.location.href)
      if (destination.origin !== window.location.origin || destination.pathname === location.pathname || destination.hash) return
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }
    window.addEventListener('popstate', resetOnHistory)
    document.addEventListener('click', resetBeforeLinkNavigation, true)
    return () => { window.removeEventListener('popstate', resetOnHistory); document.removeEventListener('click', resetBeforeLinkNavigation, true) }
  }, [location.key, location.pathname])

  useLayoutEffect(() => {
    const old = previous.current
    previous.current = { key: location.key, pathname: location.pathname, hash: location.hash }
    const changedPage = old !== null && old.pathname !== location.pathname
    const changedHash = old?.hash !== location.hash

    // Browser Back from an anchor to its original unanchored entry restores the top.
    // Same-page PUSH links and search/filter changes retain their current position.
    const returnedFromAnchor = navigationType === 'POP' && Boolean(old?.hash) && !location.hash
    if ((!old || changedPage || returnedFromAnchor) && !location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (!location.hash || (!changedPage && !changedHash && old !== null)) return

    let id: string
    try { id = decodeURIComponent(location.hash.slice(1)) }
    catch { return }
    if (!id) return

    let observer: MutationObserver | undefined
    const scrollToAnchor = () => {
      const target = document.getElementById(id)
      if (!target) return false
      target.scrollIntoView({ behavior: 'instant', block: 'start' })
      observer?.disconnect()
      return true
    }
    if (scrollToAnchor()) return
    observer = new MutationObserver(scrollToAnchor)
    observer.observe(document.getElementById('root') ?? document.body, { childList: true, subtree: true })
    const timeout = window.setTimeout(() => observer?.disconnect(), 5000)
    return () => { observer?.disconnect(); window.clearTimeout(timeout) }
  }, [location.pathname, location.hash, location.key, navigationType])

  return null
}
