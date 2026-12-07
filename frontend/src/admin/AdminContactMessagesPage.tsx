import { Copy, Eye, Mail, MailOpen, RotateCcw, Search, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminContactApi, type ContactFilters, type ContactMessage, type ContactPage, type ContactStatistics, type ContactStatus } from '../services/adminContactApi'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import './AdminCollections.css'
import './AdminContactMessages.css'

const defaults: ContactFilters = { page: 1, pageSize: 20, sort: 'newest' }
const date = (value: string) => new Date(value).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
function message(cause: unknown) {
  if (cause instanceof AdminAuthError && cause.status === 401) return 'Your session expired. Please sign in again.'
  if (cause instanceof AdminAuthError && cause.status === 403) return 'You do not have permission to manage contact messages.'
  return cause instanceof Error ? cause.message : 'The contact request could not be completed. Please try again.'
}

export function AdminContactMessagesPage() {
  const { can, identity, refreshSession } = useAdminAuth(), allowed = can('contact_messages.manage')
  const [filters, setFilters] = useState<ContactFilters>(defaults)
  const [search, setSearch] = useState(''), [from, setFrom] = useState(''), [to, setTo] = useState('')
  const [data, setData] = useState<ContactPage | null>(null), [summary, setSummary] = useState<ContactStatistics | null>(null)
  const [loading, setLoading] = useState(true), [denied, setDenied] = useState(false)
  const [error, setError] = useState(''), [feedback, setFeedback] = useState(''), [revision, setRevision] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null), [detail, setDetail] = useState<ContactMessage | null>(null)
  const [opening, setOpening] = useState(false), [saving, setSaving] = useState(false)
  const request = useRef<AbortController | null>(null), detailRequest = useRef<AbortController | null>(null)
  const sequence = useRef(0), lastRefresh = useRef(-Infinity), operation = useRef(false), mounted = useRef(true)
  const owner = useRef(identity?.id); owner.current = identity?.id
  const fail = useCallback((cause: unknown) => {
    if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) {
      request.current?.abort(); detailRequest.current?.abort()
      setDenied(true); setData(null); setSummary(null); setDetail(null); setSelectedId(null)
      void refreshSession().catch(() => {})
    }
    setError(message(cause))
  }, [refreshSession])
  useEffect(() => {
    setData(null); setSummary(null); setDetail(null); setSelectedId(null); setDenied(false); setFeedback('')
    detailRequest.current?.abort(); detailRequest.current = null; setOpening(false)
  }, [identity?.id])
  const filterKey = JSON.stringify(filters)
  useEffect(() => {
    if (!allowed || denied) return
    const controller = new AbortController(), currentSequence = ++sequence.current
    request.current = controller; lastRefresh.current = performance.now(); setLoading(true); setError('')
    const current = () => !controller.signal.aborted && currentSequence === sequence.current
    const checkSession = (cause: unknown) => { if (current() && cause instanceof AdminAuthError && [401, 403].includes(cause.status)) fail(cause); throw cause }
    void Promise.allSettled([
      adminContactApi.list(JSON.parse(filterKey) as ContactFilters, controller.signal).catch(checkSession),
      adminContactApi.summary(controller.signal).catch(checkSession),
    ]).then(([listed, counted]) => {
      if (!current()) return
      if (listed.status === 'fulfilled') {
        const lastPage = Math.max(1, Math.ceil(listed.value.total / listed.value.pageSize))
        if (listed.value.page > lastPage) setFilters(value => ({ ...value, page: lastPage }))
        else setData(listed.value)
      }
      if (counted.status === 'fulfilled') setSummary(counted.value)
      const failures = [listed, counted].filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (failures.length) setError(failures.map(result => message(result.reason)).join(' '))
    }).finally(() => { if (current()) { request.current = null; setLoading(false) } })
    return () => { controller.abort(); if (request.current === controller) request.current = null }
  }, [allowed, denied, identity?.id, filterKey, revision, fail])
  const refresh = useCallback(() => {
    if (document.visibilityState !== 'visible' || request.current || operation.current || performance.now() - lastRefresh.current < 1000) return
    lastRefresh.current = performance.now(); setRevision(value => value + 1)
  }, [])
  useEffect(() => {
    mounted.current = true
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { mounted.current = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); detailRequest.current?.abort() }
  }, [refresh])
  const filter = (patch: Partial<ContactFilters>) => setFilters(value => ({ ...value, ...patch, page: 1 }))
  const close = () => {
    if (operation.current) return
    detailRequest.current?.abort(); detailRequest.current = null
    setSelectedId(null); setDetail(null); setOpening(false)
  }
  const open = async (id: string) => {
    if (operation.current || detailRequest.current) return
    const controller = new AbortController(); detailRequest.current = controller
    setSelectedId(id); setDetail(null); setOpening(true); setError(''); setFeedback('')
    try { const loaded = await adminContactApi.get(id, controller.signal); if (!controller.signal.aborted) setDetail(loaded) }
    catch (cause) { if (!controller.signal.aborted) fail(cause) }
    finally { if (detailRequest.current === controller) { detailRequest.current = null; setOpening(false) } }
  }
  const update = async (status: ContactStatus) => {
    if (!detail || operation.current || !window.confirm(`Mark this message as ${status.toLowerCase()}? The original customer message will remain unchanged.`)) return
    const actor = identity?.id
    operation.current = true; setSaving(true); setError(''); setFeedback('')
    try {
      const updated = await adminContactApi.setStatus(detail.id, status, detail.status)
      if (!mounted.current || owner.current !== actor) return
      setDetail(updated); setFeedback(`Message marked ${updated.status.toLowerCase()}.`)
      request.current?.abort(); request.current = null; ++sequence.current
      setRevision(value => value + 1)
    } catch (cause) { if (mounted.current && owner.current === actor) fail(cause) }
    finally { operation.current = false; if (mounted.current) setSaving(false) }
  }
  if (!allowed || denied) return <p role="alert">{error || 'You do not have permission to manage contact messages.'}</p>
  return <section className="contact-module space-y-5">
    <AdminPageHeader eyebrow="Customer engagement" title="Contact Messages" description="Review original customer inquiries and manage their read status."/>
    <section className="contact-summary" aria-label="All contact message statistics">{([
      ['Total Messages', summary?.total, 'All inquiries · independent of filters'], ['Unread', summary?.unread, 'Not yet marked as read'], ['Read', summary?.read, 'Marked as read by an administrator'],
    ] as const).map(([title, value, help]) => <div className="admin-panel" key={title}><p>{title}</p><strong>{value ?? '—'}</strong><small>{help}</small></div>)}</section>
    <form className="admin-panel contact-filters" onSubmit={event => { event.preventDefault(); if (from && to && from > to) { setError('The start date must be on or before the end date.'); return } filter({ search: search.trim(), from: from || undefined, to: to || undefined }) }}>
      <label className="admin-field contact-search-field">Search messages<span className="collection-search admin-search"><Search size={16} aria-hidden="true"/><input type="search" value={search} maxLength={120} placeholder="Sender, email, subject or message" onChange={event => setSearch(event.target.value)}/></span></label>
      <label className="admin-field">Message status<select value={filters.status ?? ''} onChange={event => filter({ status: event.target.value as ContactStatus || undefined })}><option value="">All statuses</option><option>Unread</option><option>Read</option></select></label>
      <label className="admin-field">Received from<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)}/></label>
      <label className="admin-field">Received through<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)}/></label>
      <label className="admin-field">Sort messages<select value={filters.sort} onChange={event => filter({ sort: event.target.value as ContactFilters['sort'] })}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="sender_asc">Sender A–Z</option><option value="sender_desc">Sender Z–A</option></select></label>
      <label className="admin-field">Messages per page<select value={filters.pageSize} onChange={event => filter({ pageSize: Number(event.target.value) })}>{[10, 20, 50].map(size => <option key={size}>{size}</option>)}</select></label>
      <div className="contact-filter-actions"><button type="submit" className="admin-button-primary collection-button"><Search size={15} aria-hidden="true"/>Search</button><button type="button" className="admin-button-secondary collection-button" onClick={() => { setSearch(''); setFrom(''); setTo(''); setError(''); setFilters({ ...defaults }) }}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button></div>
      <p className="collection-help contact-filter-help">Dates include the entire selected day in Asia/Karachi. Read status does not indicate that an email reply was sent.</p>
    </form>
    {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)}/>}
    {feedback && <p role="status" className="admin-panel p-4 text-sm text-burgundy">{feedback}</p>}
    <p className="contact-refresh collection-help" role="status">{loading && data ? 'Updating messages in the background…' : '\u00a0'}</p>
    <div className="admin-panel contact-list" aria-busy={loading}>{loading && !data ? <p className="admin-state" role="status">Loading contact messages…</p> : data?.items.length ? <table className="contact-table"><thead><tr><th scope="col">Sender</th><th scope="col">Subject & message</th><th scope="col">Received · Karachi</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>{data.items.map(item => <tr key={item.id}>
      <td data-label="Sender"><strong>{item.name}</strong><span className="contact-email">{item.email}</span></td>
      <td data-label="Subject & message"><strong>{item.subject}</strong><p className="contact-excerpt">{item.excerpt}</p></td>
      <td data-label="Received · Karachi"><time dateTime={item.createdAt}>{date(item.createdAt)}</time></td><td data-label="Status"><AdminStatusBadge value={item.status}/></td>
      <td data-label="Actions"><button type="button" className="admin-button-secondary collection-button" aria-label={`View message from ${item.name}`} disabled={opening || saving} onClick={() => void open(item.id)}><Eye size={15} aria-hidden="true"/>View</button></td>
    </tr>)}</tbody></table> : !error && <AdminEmptyState title={summary?.total === 0 ? 'No contact messages yet' : 'No messages match these filters'} detail={summary?.total === 0 ? 'Inquiries submitted through the storefront contact form will appear here.' : 'Adjust the search and dates or choose Reset Filters.'}/>}</div>
    <AdminPagination page={filters.page} pages={Math.ceil((data?.total ?? 0) / filters.pageSize)} total={data?.total} noun={data?.total === 1 ? 'message' : 'messages'} disabled={loading || !data} previous={() => setFilters(value => ({ ...value, page: value.page - 1 }))} next={() => setFilters(value => ({ ...value, page: value.page + 1 }))}/>
    {selectedId && <MessageDetails detail={detail} loading={opening} busy={saving} error={error} feedback={feedback} onClose={close} onRetry={() => void open(selectedId)} onStatus={status => void update(status)}/>}
  </section>
}

function MessageDetails({ detail, loading, busy, error, feedback, onClose, onRetry, onStatus }: { detail: ContactMessage | null; loading: boolean; busy: boolean; error: string; feedback: string; onClose: () => void; onRetry: () => void; onStatus: (status: ContactStatus) => void }) {
  const dialog = useRef<HTMLDivElement>(null), close = useRef(onClose)
  const [copyFeedback, setCopyFeedback] = useState('')
  close.current = onClose
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; dialog.current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close.current(); return }
      if (event.key !== 'Tab') return
      const controls = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],[tabindex="0"]') ?? [])].filter(control => control.getClientRects().length)
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); if (previous?.isConnected) previous.focus({ preventScroll: true }) }
  }, [])
  const safeEmail = detail && /^[^\s<>?&#\u0000-\u001f\u007f]+@[^\s<>?&#\u0000-\u001f\u007f]+$/.test(detail.email)
  const copy = async () => {
    if (!detail) return
    try { await navigator.clipboard.writeText(detail.email); setCopyFeedback('Email address copied.') }
    catch { setCopyFeedback('Copy unavailable. Select and copy the email address above.') }
  }
  return <div className="collection-modal-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><div className="collection-modal contact-modal" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="contact-detail-title" tabIndex={-1}>
    <header className="collection-modal-header"><div><p>Customer inquiry · original content</p><h2 id="contact-detail-title">View Message</h2></div>{detail && <AdminStatusBadge value={detail.status}/>}<button type="button" className="admin-button-secondary collection-icon-button" disabled={busy} aria-label="Close message" onClick={onClose}><X size={18} aria-hidden="true"/></button></header>
    <div className="collection-modal-content contact-detail-content" aria-busy={loading}>
      {error && <AdminErrorState message={error} retry={!detail && !loading ? onRetry : undefined}/>}
      {loading ? <p className="admin-state" role="status">Loading message…</p> : detail && <>
        <section className="contact-detail-section"><h3>Sender information</h3><dl className="contact-details"><div><dt>Name</dt><dd>{detail.name}</dd></div><div><dt>Email address</dt><dd>{detail.email}</dd></div><div><dt>Phone</dt><dd>{detail.phone || 'Not provided'}</dd></div><div><dt>Received · Asia/Karachi</dt><dd><time dateTime={detail.createdAt}>{date(detail.createdAt)}</time></dd></div></dl><div className="contact-detail-actions"><button type="button" className="admin-button-secondary collection-button" onClick={() => void copy()}><Copy size={15} aria-hidden="true"/>Copy Email Address</button>{safeEmail && <a className="admin-button-secondary collection-button" href={`mailto:${encodeURIComponent(detail.email)}?subject=${encodeURIComponent(`Re: ${detail.subject.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ')}`)}`}><Mail size={15} aria-hidden="true"/>Reply via Email</a>}</div>{copyFeedback && <p role="status" className="collection-help">{copyFeedback}</p>}<p className="collection-help">Reply opens your email client. It does not send email or automatically change this message’s status.</p></section>
        <section className="contact-detail-section"><h3>{detail.subject}</h3><p className="contact-original">{detail.message}</p><p className="collection-help">Original customer information and message content are read-only.</p></section>
        <section className="contact-detail-section"><h3>Message management</h3><p className="collection-help">Only Read and Unread are supported. Resolution, reply tracking and deletion are not available through the current Contact API.</p></section>
      </>}
    </div>
    <footer className="collection-modal-footer"><p className="collection-help" role="status">{busy ? 'Saving status…' : feedback || 'Status updates preserve the original message.'}</p><div className="contact-detail-actions">{detail && ['Read', 'Unread'].includes(detail.status) && <button type="button" className="admin-button-primary collection-button" disabled={busy} onClick={() => onStatus(detail.status === 'Read' ? 'Unread' : 'Read')}>{detail.status === 'Read' ? <Mail size={15} aria-hidden="true"/> : <MailOpen size={15} aria-hidden="true"/>}{busy ? 'Saving…' : `Mark ${detail.status === 'Read' ? 'unread' : 'read'}`}</button>}<button type="button" className="admin-button-secondary collection-button" disabled={busy} onClick={onClose}>Close message</button></div></footer>
  </div></div>
}
