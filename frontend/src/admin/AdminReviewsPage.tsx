import { Check, Eye, RotateCcw, Search, Star, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminReviewsApi, type AdminReview, type ReviewFilters, type ReviewPage, type ReviewProductPage, type ReviewStatus, type ReviewSummary } from '../services/adminReviewsApi'
import { useAdminAuth } from './AdminAuthProvider'
import { CollectionThumbnail } from './AdminCollectionWidgets'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import './AdminCollections.css'
import './AdminReviews.css'

const defaults: ReviewFilters = { page: 1, pageSize: 20, sort: 'newest' }
const date = (value: string) => new Date(value).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
function message(cause: unknown) {
  if (cause instanceof AdminAuthError && cause.status === 401) return 'Your session expired. Please sign in again.'
  if (cause instanceof AdminAuthError && cause.status === 403) return 'You do not have permission to manage reviews.'
  return cause instanceof Error ? cause.message : 'The review request could not be completed.'
}
function Stars({ rating }: { rating: number }) {
  return <span className="review-stars" role="img" aria-label={`${rating} out of 5 stars`}>{[1, 2, 3, 4, 5].map(value => <Star key={value} size={15} fill={value <= rating ? 'currentColor' : 'none'} aria-hidden="true"/>)}</span>
}

export function AdminReviewsPage() {
  const { can, identity, refreshSession } = useAdminAuth(), allowed = can('reviews.manage')
  const [filters, setFilters] = useState<ReviewFilters>(defaults), [search, setSearch] = useState('')
  const [data, setData] = useState<ReviewPage | null>(null), [summary, setSummary] = useState<ReviewSummary | null>(null)
  const [loading, setLoading] = useState(true), [denied, setDenied] = useState(false), [error, setError] = useState(''), [feedback, setFeedback] = useState('')
  const [revision, setRevision] = useState(0), [detail, setDetail] = useState<AdminReview | null>(null), [opening, setOpening] = useState(false), [busy, setBusy] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState<{ id: string; name: string } | null>(null)
  const [selectorRevision, setSelectorRevision] = useState(0)
  const request = useRef<AbortController | null>(null), sequence = useRef(0), lastRefresh = useRef(-Infinity), operation = useRef(false), detailRequest = useRef<AbortController | null>(null), mounted = useRef(true)
  const fail = useCallback((cause: unknown) => {
    if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) {
      setDenied(true); setData(null); setSummary(null); setDetail(null)
      request.current?.abort(); detailRequest.current?.abort()
      void refreshSession().catch(() => {})
    }
    setError(message(cause))
  }, [refreshSession])
  useEffect(() => {
    setData(null); setSummary(null); setDetail(null); setSelectedProduct(null); setDenied(false)
    detailRequest.current?.abort()
  }, [identity?.id])
  const filterKey = JSON.stringify(filters)
  useEffect(() => {
    if (!allowed || denied) return
    const controller = new AbortController(), currentSequence = ++sequence.current
    request.current = controller; lastRefresh.current = performance.now(); setLoading(true); setError('')
    const current = () => !controller.signal.aborted && currentSequence === sequence.current
    const checkSession = (cause: unknown) => { if (current() && cause instanceof AdminAuthError && [401, 403].includes(cause.status)) fail(cause); throw cause }
    void Promise.allSettled([
      adminReviewsApi.list(JSON.parse(filterKey) as ReviewFilters, controller.signal).catch(checkSession),
      adminReviewsApi.summary(controller.signal).catch(checkSession),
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
    if (document.visibilityState !== 'visible' || request.current || performance.now() - lastRefresh.current < 1000) return
    lastRefresh.current = performance.now(); setRevision(value => value + 1)
  }, [])
  useEffect(() => {
    mounted.current = true
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { mounted.current = false; window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); detailRequest.current?.abort() }
  }, [refresh])
  const filter = (patch: Partial<ReviewFilters>) => setFilters(value => ({ ...value, ...patch, page: 1 }))
  const open = async (review: AdminReview) => {
    if (detailRequest.current || operation.current) return
    const controller = new AbortController(); detailRequest.current = controller; setOpening(true); setError('')
    try { const loaded = await adminReviewsApi.get(review.id, controller.signal); if (!controller.signal.aborted) setDetail(loaded) }
    catch (cause) { if (!controller.signal.aborted) fail(cause) }
    finally { if (detailRequest.current === controller) { detailRequest.current = null; setOpening(false) } }
  }
  const moderate = async (review: AdminReview, status: ReviewStatus) => {
    if (operation.current) return
    const action = `${status === 'Approved' ? 'Approve' : 'Reject'} this review by ${review.name}? ${status === 'Approved' ? 'It becomes eligible for public display only if its product is active and Published.' : 'It will be hidden from public review lists and homepage testimonials.'}`
    if (!window.confirm(action)) return
    operation.current = true; setBusy(true); setError(''); setFeedback('')
    try {
      const updated = await adminReviewsApi.update(review.id, status, review.updatedAt)
      if (!mounted.current) return
      request.current?.abort(); setRevision(value => value + 1)
      setFeedback(`Review ${status.toLowerCase()}.`)
      if (detail?.id === review.id) {
        setDetail(value => value?.id === updated.id ? { ...value, ...updated } : value)
        try { const loaded = await adminReviewsApi.get(review.id); if (mounted.current) setDetail(value => value?.id === loaded.id ? loaded : value) } catch (cause) { if (mounted.current) fail(cause) }
      }
    } catch (cause) { if (mounted.current) fail(cause) }
    finally { operation.current = false; if (mounted.current) setBusy(false) }
  }
  const remove = async (review: AdminReview) => {
    if (operation.current || !window.confirm(`Permanently remove the review by ${review.name}? This cannot be undone.`)) return
    operation.current = true; setBusy(true); setError(''); setFeedback('')
    try { await adminReviewsApi.remove(review.id); if (mounted.current) { setDetail(null); setFeedback('Review removed.'); request.current?.abort(); setRevision(value => value + 1) } }
    catch (cause) { if (mounted.current) fail(cause) }
    finally { operation.current = false; if (mounted.current) setBusy(false) }
  }
  if (!allowed || denied) return <p role="alert">{error || 'You do not have permission to manage reviews.'}</p>
  return <section className="reviews-module space-y-5">
    <AdminPageHeader eyebrow="Customer feedback" title="Customer Reviews" description="Review original customer feedback and moderate its public visibility."/>
    <section className="review-summary" aria-label="Complete review statistics">{([
      ['Total Reviews', summary?.total, 'All submissions · independent of filters'], ['Pending', summary?.pending, 'Awaiting moderation'], ['Approved', summary?.approved, 'Subject to public product visibility'], ['Rejected', summary?.rejected, 'Hidden from public review lists'], ['Average Rating', summary ? summary.averageRating === null ? 'No ratings' : `${summary.averageRating.toFixed(2)} / 5` : undefined, 'Approved reviews only'],
    ] as const).map(([title, value, help]) => <div className="admin-panel" key={title}><p>{title}</p><strong>{value ?? '—'}</strong><small>{help}</small></div>)}</section>
    <form className="admin-panel review-filters" onSubmit={event => { event.preventDefault(); filter({ search: search.trim() }) }}>
      <div className="review-search"><label className="admin-field">Search reviewer or review text<span className="collection-search admin-search"><Search size={16} aria-hidden="true"/><input type="search" value={search} maxLength={80} pattern="[\p{L}\p{N} '\-]*" placeholder="Name or review text" onChange={event => setSearch(event.target.value)}/></span></label><button type="submit" className="admin-button-secondary collection-button">Search</button></div>
      <ReviewProductSelector key={selectorRevision} selected={selectedProduct} onSelect={product => { setSelectedProduct(product); filter({ productId: product?.id }) }} onError={fail}/>
      <label className="admin-field">Moderation status<select value={filters.status ?? ''} onChange={event => filter({ status: event.target.value as ReviewStatus || undefined })}><option value="">All statuses</option>{['Pending', 'Approved', 'Rejected'].map(status => <option key={status}>{status}</option>)}</select></label>
      <label className="admin-field">Sort reviews<select value={filters.sort} onChange={event => filter({ sort: event.target.value as ReviewFilters['sort'] })}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="rating_high">Highest rating</option><option value="rating_low">Lowest rating</option></select></label>
      <label className="admin-field">Reviews per page<select value={filters.pageSize} onChange={event => filter({ pageSize: Number(event.target.value) })}>{[10, 20, 50].map(size => <option key={size}>{size}</option>)}</select></label>
      <button type="button" className="admin-button-secondary collection-button" onClick={() => { setSearch(''); setSelectedProduct(null); setSelectorRevision(value => value + 1); setFilters({ ...defaults }) }}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button>
      <fieldset className="review-rating-filter"><legend>Rating</legend><div className="review-rating-options">{[0, 5, 4, 3, 2, 1].map(rating => <label key={rating}><input type="radio" name="review-rating" checked={(filters.rating ?? 0) === rating} onChange={() => filter({ rating: rating || undefined })}/>{rating ? <><Stars rating={rating}/><span className="sr-only">{rating} {rating === 1 ? 'star' : 'stars'}</span></> : <span>All ratings</span>}</label>)}</div></fieldset>
    </form>
    {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)}/>}
    {feedback && <p className="admin-panel p-4 text-sm text-burgundy" role="status">{feedback}</p>}
    <p className="review-refresh collection-help" role="status">{opening ? 'Loading review details…' : loading && data ? 'Updating reviews in the background…' : '\u00a0'}</p>
    <div className="admin-panel review-list" aria-busy={loading}>{loading && !data ? <p className="admin-state" role="status">Loading reviews…</p> : data?.items.length ? <><div className="review-mobile-heading" aria-hidden="true">Customer reviews</div><table className="review-table"><thead><tr><th scope="col">Reviewer</th><th scope="col">Product</th><th scope="col">Rating</th><th scope="col">Review</th><th scope="col">Submitted · Karachi</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead><tbody>{data.items.map(review => <tr key={review.id}>
      <td data-label="Reviewer"><strong>{review.name}</strong><small>{review.city || 'City not provided'}</small></td>
      <td data-label="Product"><div className="review-product"><CollectionThumbnail url={review.productImage}/><span>{review.product || 'Product unavailable'}</span></div></td>
      <td data-label="Rating"><Stars rating={review.rating}/><small>{review.rating} / 5</small></td><td data-label="Review"><p className="review-excerpt">{review.text}</p>{review.featured && <span className="collection-flag">Featured</span>}</td>
      <td data-label="Submitted"><time dateTime={review.createdAt}>{date(review.createdAt)}</time></td><td data-label="Status"><AdminStatusBadge value={review.status}/></td>
      <td data-label="Actions"><div className="review-actions"><button type="button" className="admin-button-secondary collection-button" aria-label={`View review by ${review.name}`} disabled={opening || busy} onClick={() => void open(review)}><Eye size={14} aria-hidden="true"/>View</button><button type="button" className="admin-button-secondary collection-button" aria-label={`Approve review by ${review.name}`} disabled={busy || review.status === 'Approved'} onClick={() => void moderate(review, 'Approved')}><Check size={14} aria-hidden="true"/>Approve</button><button type="button" className="collection-button-danger collection-button" aria-label={`Reject review by ${review.name}`} disabled={busy || review.status === 'Rejected'} onClick={() => void moderate(review, 'Rejected')}><X size={14} aria-hidden="true"/>Reject</button></div></td>
    </tr>)}</tbody></table></> : !error && <AdminEmptyState title={summary?.total === 0 ? 'No reviews yet' : 'No reviews match these filters'} detail={summary?.total === 0 ? 'Customer submissions will appear here for moderation.' : 'Adjust the filters or choose Reset Filters.'}/>}</div>
    <AdminPagination page={filters.page} pages={Math.ceil((data?.total ?? 0) / filters.pageSize)} total={data?.total} noun="reviews" disabled={!data} previous={() => setFilters(value => ({ ...value, page: value.page - 1 }))} next={() => setFilters(value => ({ ...value, page: value.page + 1 }))}/>
    {detail && <ReviewDetails review={detail} busy={busy} error={error} onClose={() => { if (!busy) setDetail(null) }} onModerate={status => void moderate(detail, status)} onRemove={() => void remove(detail)}/>}
  </section>
}

export function ReviewProductSelector({ selected, onSelect, onError, load = adminReviewsApi.searchProducts }: { selected: { id: string; name: string } | null; onSelect: (product: { id: string; name: string } | null) => void; onError: (cause: unknown) => void; load?: typeof adminReviewsApi.searchProducts }) {
  const [query, setQuery] = useState(''), [page, setPage] = useState(1), [open, setOpen] = useState(false), [result, setResult] = useState<ReviewProductPage | null>(null), [loading, setLoading] = useState(false), [error, setError] = useState('')
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!selected) { setQuery(''); setPage(1); setOpen(false) } }, [selected])
  useEffect(() => {
    const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', outside); return () => document.removeEventListener('mousedown', outside)
  }, [])
  useEffect(() => {
    if (!open) return
    const controller = new AbortController(); setLoading(true); setError('')
    const timer = window.setTimeout(() => {
      load(query.trim(), page, controller.signal).then(value => { if (!controller.signal.aborted) setResult(value) })
        .catch(cause => { if (!controller.signal.aborted) { setError(message(cause)); if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) onError(cause) } })
        .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    }, 250)
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [open, query, page, onError, load])
  return <div className="review-product-selector" ref={root} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); root.current?.querySelector('input')?.focus(); setOpen(false) } }}>
    <label className="admin-field">Filter by product<input type="search" maxLength={120} pattern="[\p{L}\p{N} '\-]*" placeholder="Search product names" value={query} aria-expanded={open} aria-controls="review-product-options" onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setPage(1); setOpen(true) }}/></label>
    {selected && <div className="review-product-selection"><span>{selected.name}</span><button type="button" className="review-clear" aria-label="Clear product filter" onClick={() => onSelect(null)}><X size={14} aria-hidden="true"/></button></div>}
    {open && <div className="review-product-options" id="review-product-options" role="region" aria-label="Matching products"><button type="button" className="review-product-option" onClick={() => { onSelect(null); setQuery(''); setOpen(false) }}>All products</button>{loading ? <p role="status">Searching products…</p> : error ? <p role="alert">{error}</p> : <>{result?.items.map(product => <button type="button" key={product.id} className="review-product-option" aria-pressed={selected?.id === product.id} onClick={() => { onSelect(product); setOpen(false) }}>{product.name}{selected?.id === product.id && <Check size={14} aria-hidden="true"/>}</button>)}{result?.items.length === 0 && <p>No matching products.</p>}<div className="review-product-pager"><button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous</button><small>Page {page}</small><button type="button" disabled={!result || page * result.pageSize >= result.total} onClick={() => setPage(value => value + 1)}>Next</button></div></>}</div>}
  </div>
}

function ReviewDetails({ review, busy, error, onClose, onModerate, onRemove }: { review: AdminReview; busy: boolean; error: string; onClose: () => void; onModerate: (status: ReviewStatus) => void; onRemove: () => void }) {
  const dialog = useRef<HTMLDivElement>(null), close = useRef(onClose)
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
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); previous?.focus({ preventScroll: true }) }
  }, [])
  const eligible = review.status === 'Approved' && review.productStatus === 'Published' && review.productActive
  return <div className="collection-modal-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}><div className="collection-modal review-modal" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="review-detail-title" tabIndex={-1}>
    <header className="collection-modal-header"><div><p>Customer feedback · read-only original</p><h2 id="review-detail-title">View Review</h2></div><AdminStatusBadge value={review.status}/><button type="button" className="admin-button-secondary collection-icon-button" aria-label="Close review" disabled={busy} onClick={onClose}><X size={18} aria-hidden="true"/></button></header>
    <div className="collection-modal-content review-detail-content">
      {error && <AdminErrorState message={error}/>}
      <section className="review-detail-section"><div className="review-detail-heading"><div><h3>{review.name}</h3><p>{review.city || 'City not provided'}</p></div><div><Stars rating={review.rating}/><p>{review.rating} out of 5</p></div></div><dl className="review-detail-metadata"><div><dt>Submitted · Asia/Karachi</dt><dd><time dateTime={review.createdAt}>{date(review.createdAt)}</time></dd></div><div><dt>Record last updated</dt><dd>{date(review.updatedAt)}</dd></div></dl><h4>Original customer review</h4><p className="review-original">{review.text}</p><p className="collection-help">Customer identity, rating and review content cannot be edited here.</p></section>
      <section className="review-detail-section"><h3>Product & public visibility</h3><div className="review-product"><CollectionThumbnail url={review.productImage}/><div><strong>{review.product || 'Product unavailable'}</strong><p>{review.productStatus || 'Linked product unavailable'}</p></div></div><p>{eligible ? 'Approved and eligible for public review display.' : 'Not currently eligible for public review display. Approval and an active, Published linked product are both required.'}</p><p className="collection-help">Homepage selection: {review.featured ? 'Featured' : 'Not featured'}. Manage homepage curation in Testimonials; it does not affect product review ratings.</p></section>
      <section className="review-detail-section"><h3>Recorded moderation activity</h3><p className="collection-help">Latest 50 recorded audit events. Audit logging is best effort; this is not a complete status history. The record update time is not a dedicated moderation timestamp.</p>{review.moderationHistoryAvailable === false ? <p role="status">Moderation activity is temporarily unavailable.</p> : review.moderationHistory?.length ? <ol className="review-history">{review.moderationHistory.map((event, index) => <li key={`${event.createdAt}-${index}`}><strong>{{ 'review.approve': 'Review approved', 'review.reject': 'Review rejected', 'review.update': 'Review settings updated' }[event.action] ?? 'Review updated'}</strong><time dateTime={event.createdAt}>{date(event.createdAt)}</time></li>)}</ol> : <p>No recorded moderation activity.</p>}<p className="collection-help">Purchase verification and moderation reasons are not recorded by the existing review workflow.</p></section>
    </div><footer className="collection-modal-footer review-detail-footer"><button type="button" className="collection-button-danger collection-button" disabled={busy} onClick={onRemove}><Trash2 size={15} aria-hidden="true"/>Remove Review</button><div className="collection-footer-actions"><button type="button" className="admin-button-secondary collection-button" disabled={busy} onClick={onClose}>Close</button><button type="button" className="collection-button-danger collection-button" disabled={busy || review.status === 'Rejected'} onClick={() => onModerate('Rejected')}><X size={15} aria-hidden="true"/>Reject</button><button type="button" className="admin-button-primary collection-button" disabled={busy || review.status === 'Approved'} onClick={() => onModerate('Approved')}><Check size={15} aria-hidden="true"/>{busy ? 'Saving…' : 'Approve'}</button></div></footer>
  </div></div>
}
