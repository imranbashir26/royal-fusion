import { useEffect, useRef, useState, type ReactNode } from 'react'
import { policyPages, policyRelease } from '../../../../shared/policyPages.js'
import type { PolicyDocument } from '../../../../shared/contracts/policyV1'
import { BlogBody } from '../blog/BlogBody'
import { PolicyPageLayout } from '../layout/PolicyPageLayout'
import { API_BASE_URL } from '../../services/apiClient'

export class PolicyDeliveryError extends Error {
  status: number
  constructor(status: number) { super('Policy content could not be retrieved.'); this.status = status }
}
export async function readPublicPolicy(key: string, signal: AbortSignal): Promise<PolicyDocument> {
  const response = await fetch(`${API_BASE_URL}/v1/public/policies/${encodeURIComponent(key)}`, { signal, credentials: 'omit', cache: 'no-store' })
  if (!response.ok) throw new PolicyDeliveryError(response.status)
  const result = await response.json()
  const page = policyPages.find(page => page.key === key)
  if (!page || result.data?.id !== page.id || result.data?.path !== page.path || !Array.isArray(result.data?.body)) throw new Error('Policy content is invalid.')
  return result.data
}
/** No public requests while held. The enabled branch is exercised only by isolated
 * fixtures until an explicit cutover; it never falls back to static content. */
export function PolicyDelivery({ policyKey, children, enabled = policyRelease.publicDeliveryEnabled, read = readPublicPolicy }: {
  policyKey: string; children: ReactNode; enabled?: boolean; read?: typeof readPublicPolicy
}) {
  const [document, setDocument] = useState<PolicyDocument | null>(null), [error, setError] = useState(false)
  const acceptedAt = useRef(0)
  useEffect(() => {
    if (!enabled) return
    let disposed = false, active: AbortController | null = null, started = -Infinity
    const refresh = () => {
      if (disposed || active || window.document.visibilityState !== 'visible' || performance.now() - started < 15000) return
      const controller = new AbortController(); active = controller; started = performance.now()
      const timer = window.setTimeout(() => controller.abort(), 8000)
      void read(policyKey, controller.signal).then(value => {
        if (disposed || controller.signal.aborted) return
        acceptedAt.current = Date.now(); setDocument(value); setError(false)
      }).catch(cause => {
        if (disposed) return
        if (cause instanceof PolicyDeliveryError && cause.status >= 400 && cause.status < 500) { acceptedAt.current = 0; setDocument(null) }
        setError(true)
      }).finally(() => { window.clearTimeout(timer); if (active === controller) active = null })
    }
    setDocument(null); setError(false); acceptedAt.current = 0; refresh()
    const timer = window.setInterval(refresh, 60000)
    const expire = window.setInterval(() => { if (acceptedAt.current && Date.now() - acceptedAt.current > 300000) { setDocument(null); setError(true) } }, 5000)
    window.addEventListener('focus', refresh); window.document.addEventListener('visibilitychange', refresh)
    return () => { disposed = true; active?.abort(); window.clearInterval(timer); window.clearInterval(expire); window.removeEventListener('focus', refresh); window.document.removeEventListener('visibilitychange', refresh) }
  }, [enabled, policyKey, read])
  if (!enabled) return children
  const page = policyPages.find(page => page.key === policyKey)
  if (!page) return <p role="alert">Policy route is unavailable.</p>
  return <PolicyPageLayout title={document?.title || page.title} description="" activePath={page.path}>
    {error && <p role="alert">{document ? 'CMS refresh failed. Showing the last successfully retrieved policy temporarily; its currency could not be confirmed.' : 'Policy content is temporarily unavailable. Please contact our concierge.'}</p>}
    {document ? <><p>Effective date: {document.effectiveDate}</p><BlogBody key={document.revision} body={document.body}/></> : !error && <p role="status">Loading policy content…</p>}
  </PolicyPageLayout>
}
