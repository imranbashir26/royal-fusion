import { Eye, RotateCcw, Search, Star } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminTestimonialsApi, type CuratedReview, type TestimonialFilters, type TestimonialPage } from '../services/adminTestimonialsApi'
import { useAdminAuth } from './AdminAuthProvider'
import { ReviewProductSelector } from './AdminReviewsPage'
import { CollectionThumbnail } from './AdminCollectionWidgets'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import './AdminTestimonials.css'

const defaults: TestimonialFilters = { page: 1, pageSize: 20, search: '', featured: 'all', sort: 'newest' }
const date = (value: string) => new Date(value).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
function Stars({ rating }: { rating: number }) { return <span className="review-stars" role="img" aria-label={`${rating} out of 5 stars`}>{[1,2,3,4,5].map(value => <Star key={value} size={15} aria-hidden="true" fill={value <= rating ? 'currentColor' : 'none'}/>)}</span> }

export function AdminTestimonialsPage() {
  const { can, identity, refreshSession } = useAdminAuth(), allowed = can('homepage.manage')
  const [filters, setFilters] = useState<TestimonialFilters>(defaults), [search, setSearch] = useState('')
  const [data, setData] = useState<TestimonialPage | null>(null), [error, setError] = useState(''), [feedback, setFeedback] = useState('')
  const [loading, setLoading] = useState(true), [denied, setDenied] = useState(false), [busy, setBusy] = useState(false), [opening, setOpening] = useState(false)
  const [revision, setRevision] = useState(0), [preview, setPreview] = useState<CuratedReview | null>(null)
  const [product, setProduct] = useState<{ id: string; name: string } | null>(null), [selectorRevision, setSelectorRevision] = useState(0)
  const request = useRef<AbortController | null>(null), detailRequest = useRef<AbortController | null>(null), sequence = useRef(0), lastRefresh = useRef(-Infinity), operation = useRef(false), mounted = useRef(true)
  const fail = useCallback((cause: unknown) => {
    if (cause instanceof AdminAuthError && [401,403].includes(cause.status)) {
      setDenied(true); setData(null); setPreview(null); request.current?.abort(); detailRequest.current?.abort(); void refreshSession().catch(() => {})
    }
    setError(cause instanceof AdminAuthError && cause.status === 401 ? 'Your session expired. Please sign in again.' : cause instanceof Error ? cause.message : 'The testimonial request failed.')
  }, [refreshSession])
  useEffect(() => { setData(null); setPreview(null); setDenied(false) }, [identity?.id])
  const filterKey = JSON.stringify(filters)
  useEffect(() => {
    if (!allowed || denied) return
    const controller = new AbortController(), currentSequence = ++sequence.current
    request.current = controller; lastRefresh.current = performance.now(); setLoading(true)
    const current = () => !controller.signal.aborted && currentSequence === sequence.current
    void adminTestimonialsApi.list(JSON.parse(filterKey) as TestimonialFilters, controller.signal).then(result => {
      if (!current()) return
      const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize))
      if (result.page > lastPage) setFilters(previous => ({ ...previous, page: lastPage }))
      else { setData(result); setError('') }
    }).catch(cause => { if (current()) fail(cause) }).finally(() => { if (current()) { request.current = null; setLoading(false) } })
    return () => { controller.abort(); if (request.current === controller) request.current = null }
  }, [allowed, denied, identity?.id, filterKey, revision, fail])
  const refresh = useCallback(() => {
    if (document.visibilityState !== 'visible' || request.current || operation.current || performance.now() - lastRefresh.current < 15000) return
    lastRefresh.current = performance.now(); setRevision(value => value + 1)
  }, [])
  useEffect(() => {
    mounted.current = true
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { mounted.current = false; detailRequest.current?.abort(); window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])
  const filter = (patch: Partial<TestimonialFilters>) => setFilters(previous => ({ ...previous, ...patch, page: 1 }))
  const open = async (row: CuratedReview) => {
    detailRequest.current?.abort(); const controller = new AbortController(); detailRequest.current = controller; setOpening(true)
    try { const detail = await adminTestimonialsApi.get(row.id, controller.signal); if (!controller.signal.aborted) setPreview(detail) }
    catch (cause) { if (!controller.signal.aborted) fail(cause) }
    finally { if (detailRequest.current === controller) { detailRequest.current = null; setOpening(false) } }
  }
  const curate = async (row: CuratedReview) => {
    if (operation.current || !window.confirm(`${row.featured ? 'Remove' : 'Add'} this review ${row.featured ? 'from' : 'to'} homepage testimonial selection? Original feedback and moderation status remain unchanged.`)) return
    operation.current = true; setBusy(true); setError(''); setFeedback('')
    try {
      const saved = await adminTestimonialsApi.curate(row)
      if (!mounted.current) return
      setPreview(value => value?.id === saved.id ? saved : value)
      setFeedback(saved.featured ? 'Review selected as a testimonial. Public eligibility is checked on every refresh.' : 'Featured selection removed. Open storefronts update within the bounded refresh policy.')
      request.current?.abort(); setRevision(value => value + 1)
    } catch (cause) {
      if (mounted.current) { fail(cause); if (cause instanceof AdminAuthError && [404,409].includes(cause.status)) {
        setPreview(null); setFeedback(cause.status === 409 ? 'This review changed. The list has been refreshed; preview its current state before trying again.' : 'This review is no longer available for curation. The list has been refreshed.')
        request.current?.abort(); setRevision(value => value + 1)
      } }
    } finally { operation.current = false; if (mounted.current) setBusy(false) }
  }
  if (!allowed || denied) return <p role="alert">{error || 'You do not have permission to curate testimonials.'}</p>
  return <section className="reviews-module testimonials-module space-y-5">
    <AdminPageHeader eyebrow="Homepage curation" title="Testimonials" description="Select original approved customer feedback for the homepage. Moderation stays in Customer Reviews."/>
    <div className="testimonial-summary" aria-label="Complete testimonial statistics">{([
      ['Eligible Reviews', data?.summary.eligible, 'Approved · active, Published product'], ['Featured Testimonials', data?.summary.featured, 'All selections, including currently excluded reviews'],
      ['Not Featured', data?.summary.notFeatured, 'Eligible reviews not selected'], ['Currently Displayed', data?.summary.displayed, 'Selected and publicly eligible at the last read'],
    ] as const).map(([label,value,help]) => <div className="admin-panel" key={label}><p>{label}</p><strong>{value ?? '—'}</strong><small>{help}</small></div>)}</div>
    <form className="admin-panel testimonial-filters" onSubmit={event => { event.preventDefault(); filter({ search: search.trim() }) }}>
      <div className="testimonial-search"><label className="admin-field">Search customer, product or review<span className="admin-search"><Search size={16} aria-hidden="true"/><input type="search" maxLength={120} value={search} placeholder="Name, product or original feedback" onChange={event => setSearch(event.target.value)}/></span></label><button className="admin-button-secondary" type="submit">Search</button></div>
      <ReviewProductSelector key={selectorRevision} selected={product} onSelect={value => { setProduct(value); filter({ productId: value?.id }) }} onError={fail} load={adminTestimonialsApi.searchProducts}/>
      <label className="admin-field">Featured selection<select value={filters.featured} onChange={event => filter({ featured: event.target.value as TestimonialFilters['featured'] })}><option value="all">Eligible or selected reviews</option><option value="featured">Featured</option><option value="not_featured">Not featured</option></select></label>
      <label className="admin-field">Sort testimonials<select value={filters.sort} onChange={event => filter({ sort: event.target.value as TestimonialFilters['sort'] })}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="rating_high">Highest rating</option><option value="rating_low">Lowest rating</option></select></label>
      <label className="admin-field">Reviews per page<select value={filters.pageSize} onChange={event => filter({ pageSize: Number(event.target.value) })}>{[10,20,50].map(size => <option key={size}>{size}</option>)}</select></label>
      <button className="admin-button-secondary" type="button" onClick={() => { setSearch(''); setProduct(null); setSelectorRevision(value => value + 1); setFilters({ ...defaults }) }}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button>
      <fieldset className="review-rating-filter"><legend>Star rating</legend><div className="review-rating-options">{[0,5,4,3,2,1].map(rating => <label key={rating}><input type="radio" name="testimonial-rating" checked={(filters.rating || 0) === rating} onChange={() => filter({ rating: rating || undefined })}/>{rating ? <><Stars rating={rating}/><span className="sr-only">{rating} {rating === 1 ? 'star' : 'stars'}</span></> : 'All ratings'}</label>)}</div></fieldset>
    </form>
    {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)}/>}{feedback && <p className="admin-panel p-4 text-sm text-burgundy" role="status">{feedback}</p>}
    <p className="review-refresh" role="status">{opening ? 'Loading original feedback…' : loading && data ? 'Updating testimonials in the background…' : '\u00a0'}</p>
    <div className="admin-panel review-list" aria-busy={loading}>{loading && !data ? <p className="admin-state" role="status">Loading testimonials…</p> : data?.items.length ? <table className="testimonial-table"><thead><tr><th scope="col">Customer</th><th scope="col">Product</th><th scope="col">Rating</th><th scope="col">Original feedback</th><th scope="col">Submitted · Karachi</th><th scope="col">Selection & eligibility</th><th scope="col">Actions</th></tr></thead><tbody>{data.items.map(row => <tr key={row.id}>
      <td data-label="Customer"><strong>{row.name}</strong><small>{row.city || 'City not provided'}</small></td><td data-label="Product"><div className="review-product"><CollectionThumbnail url={row.productImage}/><span>{row.product}</span></div></td>
      <td data-label="Rating"><Stars rating={row.rating}/><small>{row.rating} / 5</small></td><td data-label="Feedback"><p className="review-excerpt">{row.text}</p></td><td data-label="Submitted"><time dateTime={row.createdAt}>{date(row.createdAt)}</time></td>
      <td data-label="Selection"><strong>{row.featured ? 'Featured' : 'Not featured'}</strong><small>{row.displayed ? 'Currently displayed' : row.eligibilityReason || 'Eligible · not selected'}</small></td>
      <td data-label="Actions"><div className="review-actions"><button className="admin-button-secondary" type="button" disabled={opening || busy} onClick={() => void open(row)} aria-label={`Preview review by ${row.name}`}><Eye size={14} aria-hidden="true"/>Preview</button><button className={row.featured ? 'admin-button-secondary' : 'admin-button-primary'} type="button" disabled={busy || (!row.featured && !row.eligible)} onClick={() => void curate(row)} aria-label={`${row.featured ? 'Unfeature' : 'Feature'} review by ${row.name}`}>{row.featured ? 'Unfeature' : 'Feature'}</button></div></td>
    </tr>)}</tbody></table> : !error && <AdminEmptyState title={data?.summary.eligible === 0 && data.summary.featured === 0 ? 'No eligible reviews yet' : 'No reviews match these filters'} detail={data?.summary.eligible === 0 && data.summary.featured === 0 ? 'Approve genuine feedback in Customer Reviews for an active, Published product. No sample testimonials are created.' : 'Adjust your filters or choose Reset Filters.'}/>}</div>
    <AdminPagination page={filters.page} pages={Math.ceil((data?.total || 0) / filters.pageSize)} total={data?.total} noun={data?.total === 1 ? 'review' : 'reviews'} disabled={!data || loading} previous={() => setFilters(value => ({ ...value, page: value.page - 1 }))} next={() => setFilters(value => ({ ...value, page: value.page + 1 }))}/>
    <p className="collection-help">Featured selection never overrides moderation or product visibility. Storefront feedback refreshes every 30 seconds while visible and expires after 60 seconds. Product ratings continue to use all eligible approved reviews.</p>
    {preview && <TestimonialPreview review={preview} busy={busy} error={error} close={() => { if (!busy) setPreview(null) }} curate={() => void curate(preview)}/>}
  </section>
}

function TestimonialPreview({ review, busy, error, close, curate }: { review: CuratedReview; busy: boolean; error: string; close: () => void; curate: () => void }) {
  const dialog = useRef<HTMLDivElement>(null), onClose = useRef(close); onClose.current = close
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; dialog.current?.focus()
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose.current(); return }
      if (event.key !== 'Tab') return
      const controls = [...(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') || [])], first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', key); previous?.focus({ preventScroll: true }) }
  }, [])
  return <div className="collection-modal-overlay" onMouseDown={event => { if (event.target === event.currentTarget) close() }}><div className="collection-modal review-modal" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="testimonial-preview-title" tabIndex={-1}>
    <header className="collection-modal-header"><div><h2 id="testimonial-preview-title">Testimonial preview</h2><p>Original customer feedback · read only</p></div><button className="admin-button-secondary" type="button" disabled={busy} onClick={close}>Close</button></header>
    <div className="collection-modal-content review-detail-content">{error && <AdminErrorState message={error}/>}<section className="review-detail-section"><Stars rating={review.rating}/><blockquote className="review-original">{review.text}</blockquote><h3>{review.name}</h3><p>{review.city || 'City not provided'}</p><time dateTime={review.createdAt}>{date(review.createdAt)} · Asia/Karachi</time></section><section className="review-detail-section"><div className="review-product"><CollectionThumbnail url={review.productImage}/><strong>{review.product}</strong></div><AdminStatusBadge value={review.status}/><p>{review.featured ? 'Featured selection' : 'Not featured'} · {review.displayed ? 'Currently displayed' : review.eligibilityReason || 'Eligible for selection'}</p><p className="collection-help">Names, ratings and review content cannot be rewritten here. Moderation belongs in Customer Reviews.</p></section></div>
    <footer className="collection-modal-footer"><button className="admin-button-secondary" type="button" disabled={busy} onClick={close}>Close preview</button><button className="admin-button-primary" type="button" disabled={busy || (!review.featured && !review.eligible)} onClick={curate}>{busy ? 'Saving…' : review.featured ? 'Unfeature' : 'Feature'}</button></footer>
  </div></div>
}
