import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { getPublicTestimonials, TESTIMONIAL_MAX_AGE_MS, TESTIMONIAL_REFRESH_MS, type PublicTestimonial } from './publicTestimonials'

/** Independent of catalogue state. Never persists feedback or uses prototype fallbacks. */
export function usePublicTestimonials() {
  const [items, setItems] = useState<PublicTestimonial[]>([])
  const { key } = useLocation()
  useEffect(() => {
    let disposed = false, pending: AbortController | undefined, expiry: ReturnType<typeof setTimeout> | undefined
    let accepted = 0, lastAttempt = -Infinity
    setItems([])
    const clear = () => { accepted = 0; window.clearTimeout(expiry); if (!disposed) setItems([]) }
    const refresh = () => {
      if (disposed || document.visibilityState !== 'visible') return
      if (accepted && Date.now() - accepted >= TESTIMONIAL_MAX_AGE_MS) clear()
      if (pending || Date.now() - lastAttempt < 1000) return
      lastAttempt = Date.now()
      const controller = new AbortController(); pending = controller
      void getPublicTestimonials(controller.signal).then(data => {
        if (disposed || controller.signal.aborted) return
        accepted = Date.now(); setItems(data); window.clearTimeout(expiry)
        // Expiry remains armed even if the next fetch hangs or the tab was suspended.
        expiry = window.setTimeout(clear, TESTIMONIAL_MAX_AGE_MS)
      }).catch(() => { if (!disposed && !controller.signal.aborted) clear() })
        .finally(() => { if (pending === controller) pending = undefined })
    }
    refresh()
    const timer = window.setInterval(refresh, TESTIMONIAL_REFRESH_MS)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { disposed = true; pending?.abort(); window.clearInterval(timer); window.clearTimeout(expiry); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [key])
  return items
}
