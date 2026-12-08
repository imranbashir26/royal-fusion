import { useLayoutEffect } from 'react'

interface NavigationGuard { index: number | undefined; url: string; state: unknown; message: string }
let activeGuard: NavigationGuard | null = null
let installed = false
let restoring = false
const message = 'You have unsaved Store Settings changes. Leave this page and discard them?'

/** Install before BrowserRouter mounts. A page-local listener can be removed by
 * Router's earlier popstate listener before it gets a chance to protect drafts.
 * This boundary is inert outside an editor that explicitly enables it. */
export function installSettingsNavigationGuard() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('popstate', event => {
    const guard = activeGuard
    if (!guard) return
    if (restoring) {
      restoring = false
      event.stopImmediatePropagation()
      return
    }
    if (window.confirm(guard.message)) return
    event.stopImmediatePropagation()
    const next = window.history.state?.idx as number | undefined
    if (typeof guard.index === 'number' && typeof next === 'number' && next !== guard.index) {
      restoring = true
      window.history.go(guard.index - next)
    } else {
      // BrowserRouter supplies indexed entries. Preserve the editor as well if
      // an external same-document entry has no usable index.
      window.history.replaceState(guard.state, '', guard.url)
    }
  }, true)
}

export function useSettingsNavigationGuard(dirty: boolean, prompt = message) {
  useLayoutEffect(() => {
    if (!dirty) return
    installSettingsNavigationGuard()
    const guard: NavigationGuard = { index: window.history.state?.idx, url: window.location.href, state: window.history.state, message: prompt }
    activeGuard = guard
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const target = (event.target as Element).closest('a,button')
      if (!target) return
      const link = target instanceof HTMLAnchorElement ? target : null
      if (link && (link.target === '_blank' || link.href === window.location.href || !/^https?:/.test(link.href))) return
      if (!link && target.textContent?.trim() !== 'Logout') return
      if (!window.confirm(prompt)) { event.preventDefault(); event.stopImmediatePropagation() }
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', click, true)
    return () => {
      if (activeGuard === guard) { activeGuard = null; restoring = false }
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', click, true)
    }
  }, [dirty,prompt])
}
