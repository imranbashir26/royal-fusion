import { ExternalLink, Eye, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { policyPages, policyRelease } from '../../../shared/policyPages.js'
import { policyDeliveryPresentation } from '../services/policyDeliveryPresentation'
import type { PolicyDocument, PolicyListing } from '../../../shared/contracts/policyV1'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminPoliciesApi } from '../services/adminPoliciesApi'
import { BlogBody } from '../components/blog/BlogBody'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminErrorState, AdminPageHeader, AdminStatusBadge } from './AdminUi'
import './AdminPolicyPages.css'

const status = { missing: 'Not Created', draft: 'Drafts', published: 'Published', changes: 'Unpublished Changes' }
const statusHelp = {
  missing: 'Not yet created in the content editor. The existing website page can still be shown.',
  draft: 'A draft exists, but it has not been published.',
  published: 'A published version exists with no draft changes.',
  changes: 'A published version exists with private draft changes.',
}
const sourceLabel = { 'Static Content': 'Static Content', 'CMS Published': 'Published', 'CMS Unavailable': 'Unavailable' }
const sourceHelp = {
  'Static Content': 'Visitors are set to see the existing website page, regardless of its editor status.',
  'CMS Published': 'Visitors are set to see the published version; draft changes stay private.',
  'CMS Unavailable': 'Published content cannot be shown with the current settings.',
}
const date = (value?: string | null) => value ? new Date(value).toLocaleString('en-PK', { timeZone: 'Asia/Karachi' }) : 'Not available'
export function AdminPolicyPages() {
  const { can, identity, refreshSession } = useAdminAuth(), allowed = can('*')
  const [data, setData] = useState<PolicyListing | null>(null), [error, setError] = useState(''), [denied, setDenied] = useState(false)
  const [loading, setLoading] = useState(false), [revision, setRevision] = useState(0)
  const [preview, setPreview] = useState<PolicyDocument | null>(null), [previewError, setPreviewError] = useState(''), [previewLoading, setPreviewLoading] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null), request = useRef<AbortController | null>(null), previewRequest = useRef<AbortController | null>(null)
  const sequence = useRef(0), lastRefresh = useRef(-Infinity)
  useEffect(() => { setData(null); setError(''); setDenied(false); setPreview(null); previewRequest.current?.abort(); dialog.current?.close() }, [identity?.id])
  useEffect(() => {
    if (!allowed || denied) return
    const controller = new AbortController(), currentSequence = ++sequence.current
    request.current = controller; lastRefresh.current = performance.now(); setLoading(true)
    const current = () => !controller.signal.aborted && currentSequence === sequence.current
    void adminPoliciesApi.list(controller.signal).then(value => { if (current()) { setData(value); setError('') } }).catch(cause => {
      if (!current()) return
      if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) {
        setData(null); setPreview(null); dialog.current?.close(); setDenied(true); void refreshSession().catch(() => {})
      }
      setError(cause instanceof Error ? cause.message : 'CMS policy reads are unavailable.')
    }).finally(() => { if (current()) { request.current = null; setLoading(false) } })
    return () => controller.abort()
  }, [allowed, denied, identity?.id, revision, refreshSession])
  const refresh = useCallback(() => {
    if (document.visibilityState !== 'visible' || request.current || performance.now() - lastRefresh.current < 15000) return
    lastRefresh.current = performance.now(); setRevision(value => value + 1)
  }, [])
  useEffect(() => {
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); previewRequest.current?.abort() }
  }, [refresh])
  async function openPreview(key: string) {
    previewRequest.current?.abort(); const controller = new AbortController(); previewRequest.current = controller
    setPreview(null); setPreviewError(''); setPreviewLoading(true); dialog.current?.showModal()
    try { const result = await adminPoliciesApi.preview(key, controller.signal); if (!controller.signal.aborted) setPreview(result) }
    catch (cause) {
      if (controller.signal.aborted) return
      if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) { setData(null); setDenied(true); dialog.current?.close(); void refreshSession().catch(() => {}) }
      setPreviewError(cause instanceof Error ? cause.message : 'Policy preview is unavailable.')
    } finally { if (!controller.signal.aborted) setPreviewLoading(false) }
  }
  if (!allowed || denied) return <p role="alert">{error || 'Policy access is limited to the existing Owner permission. Staff policy authorization has not been approved.'}</p>
  const delivery = data ? policyDeliveryPresentation(data, policyRelease.publicDeliveryEnabled) : null
  const items = data?.items || policyPages.map(page => ({ ...page, cmsStatus: 'missing' as const, effectiveDate: null, updatedAt: null, revision: null, editUrl: null, previewAvailable: false, publishedEffectiveDate: null, source: 'Static Content' as const }))
  return <section className="policies-module space-y-5">
    <AdminPageHeader eyebrow="Content management" title="Custom Policy Pages" description="Review policy status, dates and the content selected for your website." actions={<div className="policies-actions">{data && <a className="admin-button-secondary" href={data.studio.baseUrl} target="_blank" rel="noopener noreferrer" title="Opens the content editor in a new tab; separate sign-in may be required."><ExternalLink size={15} aria-hidden="true"/>Open Content Editor</a>}<button className="admin-button-secondary" type="button" disabled={loading} onClick={() => setRevision(value => value + 1)}><RefreshCw size={15} aria-hidden="true"/>Refresh</button></div>}/>
    <div className="policies-summary">{([
      ['Total Policy Pages', data?.summary.total, 'The four established policy pages.'],
      ['Published', data?.summary.publishedOnly, 'Published pages with no draft changes.'],
      ['Drafts', data?.summary.draftOnly, 'Draft-only pages that have not been published.'],
      ['Unpublished Changes', data?.summary.unpublishedChanges, 'Published pages with private draft changes.'],
      ['Static Content', delivery?.staticCount, 'Pages set to use the existing website content, regardless of their editor status.'],
    ] as const).map(([label, value, help]) => <div className="admin-panel" key={label} title={help} aria-description={help}><p>{label}</p><strong>{value ?? '—'}</strong></div>)}</div>
    <div className="admin-panel p-5 text-sm"><strong>{policyRelease.publicDeliveryEnabled ? 'This website version uses published policies from the content editor.' : 'This website version uses the existing policy pages.'} {data ? `Policy editing is ${data.studio.editingEnabled ? 'enabled' : 'disabled'}.` : ''}</strong>
      <p className="mt-2">Drafts have not been published. Unpublished Changes are private edits to a published page. Content Source shows which version is selected for visitors. Search descriptions are managed in <a href="/admin/seo" className="underline">SEO Settings</a>.</p>
      {data && <p className="mt-2">Not Created: {data.summary.missing ?? '—'} · Published content selected: {delivery?.cmsSelected ?? '—'} · Unavailable: {delivery?.unavailable ?? '—'}</p>}
      {data && !delivery?.serverKnown && <p className="mt-2" role="alert">Restart the local server to load the latest policy status details.</p>}
      {delivery?.mismatch && <p className="mt-2" role="alert">The website and server use different policy settings. Confirm both are updated before switching the website content.</p>}
      <p className="mt-2">{data ? `Last checked: ${date(data.connection.checkedAt)} PKT` : 'The content editor connection has not been confirmed.'}</p></div>
    {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)}/>}
    <div className="admin-panel policies-list" aria-busy={loading}>{loading && !data ? <p className="admin-state">Loading policy details…</p> : <table><thead><tr><th scope="col">Policy Page</th><th scope="col" title="Status in the content editor; check Content Source for what visitors see.">Publication Status</th><th scope="col" title="Date of the latest saved version; unpublished changes show the draft date.">Effective Date</th><th scope="col">Last Updated (PKT)</th><th scope="col" title="The version selected for visitors. Drafts are never shown publicly.">Content Source</th><th scope="col">Actions</th></tr></thead><tbody>{items.map(page => <tr key={page.id}>
      <td><strong>{page.title}</strong><small>{page.path}</small></td><td>{data ? <span title={statusHelp[page.cmsStatus]}><AdminStatusBadge value={status[page.cmsStatus]}/></span> : 'Not checked'}</td><td>{page.effectiveDate || 'Not assigned'}{page.cmsStatus === 'changes' && <small>Draft date</small>}</td><td>{date(page.updatedAt)}</td><td title={data && delivery ? sourceHelp[delivery.source(page)] : undefined}>{data && delivery ? sourceLabel[delivery.source(page)] : 'Not checked'}{data && delivery?.source(page) === 'CMS Published' && <small>Published effective date: {page.publishedEffectiveDate}</small>}</td>
      <td><div className="policies-actions policies-row-actions"><a className="admin-button-secondary" href={page.path} target="_blank" rel="noopener noreferrer" title="Opens the current website page in a new tab."><Eye size={14} aria-hidden="true"/>View Page</a><button className="admin-button-secondary" disabled={!page.previewAvailable || previewLoading} onClick={() => void openPreview(page.key)} type="button" title={page.previewAvailable ? 'Private preview of the latest draft, or the published version if no draft exists.' : 'Available after policy content and an effective date have been saved.'}>Preview Draft</button>{page.editUrl ? <a className="admin-button-secondary" href={page.editUrl} target="_blank" rel="noopener noreferrer" title="Opens this policy in the content editor.">Edit Policy</a> : <button className="admin-button-secondary" type="button" disabled title="Policy editing is disabled until setup is approved.">Edit Policy</button>}</div></td>
    </tr>)}</tbody></table>}</div>
    <dialog ref={dialog} className="policies-preview" aria-labelledby="policy-preview-heading" onClose={() => { previewRequest.current?.abort(); setPreview(null); setPreviewLoading(false) }}>
      <header><div><h2 id="policy-preview-heading">Preview Draft</h2><p>Private preview of the latest saved version. Viewing it does not publish changes.</p></div><button className="admin-button-secondary" type="button" onClick={() => dialog.current?.close()}>Close</button></header>
      <div className="policies-preview-body">{previewLoading ? <p role="status">Loading preview…</p> : previewError ? <p role="alert">{previewError}</p> : preview && <><h3 className="font-serif text-3xl text-burgundy">{preview.title}</h3><p>Effective Date: {preview.effectiveDate} · Last Updated (PKT): {date(preview.updatedAt)}</p><small>Revision: {preview.revision}</small><BlogBody key={preview.revision} body={preview.body}/></>}</div>
    </dialog>
  </section>
}
