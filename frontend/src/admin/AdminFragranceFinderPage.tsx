import { Candy, Check, Droplets, Flame, Flower2, Pencil, Save, Search, Sparkles, TreePine, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminFragranceFinderApi, type AdminFinderPreference, type FinderProduct, type FinderProductFilters, type FinderProductPage } from '../services/adminFragranceFinderApi'
import type { FinderPreferenceKey } from '../types'
import { useAdminAuth } from './AdminAuthProvider'
import { CollectionThumbnail } from './AdminCollectionWidgets'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import './AdminCollections.css'
import './AdminFragranceFinder.css'

const icons = { sparkles: Sparkles, candy: Candy, 'tree-pine': TreePine, droplets: Droplets, flame: Flame, 'flower-2': Flower2 }
const productTypes = { perfume: 'Perfume', attar: 'Attar', tester: 'Individual tester', unsupported: 'Unsupported product type' }
const price = (value: number) => new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 2 }).format(value)
function errorText(cause: unknown) {
  if (cause instanceof AdminAuthError && cause.status === 401) return 'Your session expired. Please sign in again.'
  if (cause instanceof AdminAuthError && cause.status === 403) return 'You do not have permission to manage Fragrance Finder.'
  return cause instanceof Error ? cause.message : 'The Fragrance Finder request could not be completed.'
}

export function AdminFragranceFinderPage() {
  const { can, identity, refreshSession } = useAdminAuth(), allowed = can('homepage.manage')
  const [preferences, setPreferences] = useState<AdminFinderPreference[] | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [denied, setDenied] = useState(false), [revision, setRevision] = useState(0)
  const controller = useRef<AbortController | null>(null), sequence = useRef(0), lastRefresh = useRef(-Infinity), dirty = useRef(new Set<FinderPreferenceKey>()), saving = useRef(new Set<FinderPreferenceKey>())
  const fail = useCallback((cause: unknown) => {
    if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) {
      setDenied(true); setPreferences(null); controller.current?.abort(); void refreshSession().catch(() => {})
    }
    setError(errorText(cause))
  }, [refreshSession])
  useEffect(() => { setPreferences(null); setDenied(false); dirty.current.clear(); saving.current.clear() }, [identity?.id])
  useEffect(() => {
    if (!allowed || denied) return
    const request = new AbortController(), id = ++sequence.current
    controller.current = request; lastRefresh.current = performance.now(); setLoading(true); setError('')
    adminFragranceFinderApi.list(request.signal).then(items => { if (!request.signal.aborted && id === sequence.current) setPreferences(items) })
      .catch(cause => { if (!request.signal.aborted && id === sequence.current) fail(cause) })
      .finally(() => { if (!request.signal.aborted && id === sequence.current) { controller.current = null; setLoading(false) } })
    return () => { request.abort(); if (controller.current === request) controller.current = null }
  }, [allowed, denied, identity?.id, revision, fail])
  const refresh = useCallback(() => {
    if (document.visibilityState !== 'visible' || controller.current || performance.now() - lastRefresh.current < 1000) return
    lastRefresh.current = performance.now(); setRevision(value => value + 1)
  }, [])
  useEffect(() => {
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh) }
  }, [refresh])
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => { if (dirty.current.size || saving.current.size) { event.preventDefault(); event.returnValue = '' } }
    const navigate = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (link && (dirty.current.size || saving.current.size) && (saving.current.size || !window.confirm('Discard unsaved Fragrance Finder changes and leave this page?'))) { event.preventDefault(); event.stopPropagation() }
    }
    window.addEventListener('beforeunload', unload); document.addEventListener('click', navigate, true)
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', navigate, true) }
  }, [])
  const trackDirty = useCallback((key: FinderPreferenceKey, value: boolean) => { if (value) dirty.current.add(key); else dirty.current.delete(key) }, [])
  const trackSaving = useCallback((key: FinderPreferenceKey, value: boolean) => { if (value) saving.current.add(key); else saving.current.delete(key) }, [])
  const saved = (updated: AdminFinderPreference) => {
    controller.current?.abort(); sequence.current++
    setPreferences(items => items?.map(item => item.key === updated.key ? updated : item) ?? null)
    setRevision(value => value + 1)
  }
  if (!allowed || denied) return <p role="alert">{error || 'You do not have permission to manage Fragrance Finder.'}</p>
  const assigned = preferences?.filter(item => item.productId).length, active = preferences?.filter(item => item.active).length
  return <section className="finder-admin-module space-y-5">
    <AdminPageHeader eyebrow="Storefront configuration" title="Fragrance Finder" description="Manage the six scent preferences using existing catalogue products."/>
    <section className="finder-admin-summary collection-summary" aria-label="Saved preference counts">{[
      ['Total Preferences', preferences?.length, 'Fixed scent preferences'], ['Assigned Products', assigned, 'Assigned preferences · repeated products count separately'], ['Active Preferences', active, 'Configured Active · eligibility is separate'], ['Unassigned Preferences', preferences ? preferences.length - (assigned ?? 0) : undefined, 'No product linked'],
    ].map(([label, value, help]) => <div className="admin-panel" key={String(label)}><p>{label}</p><strong>{value ?? '—'}</strong><small>{help}</small></div>)}</section>
    <p className="collection-help">Counts reflect saved configuration. An active preference needs a Published, active standard product or individual tester to provide a public recommendation. Stock and global ordering restrictions remain independent.</p>
    {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)}/>}
    <p className="finder-admin-refresh collection-help" role="status">{loading && preferences ? 'Updating saved preferences in the background…' : '\u00a0'}</p>
    <div className="finder-admin-grid" aria-busy={loading}>{loading && !preferences ? <p className="admin-state" role="status">Loading preferences…</p> : preferences?.length ? preferences.map(preference => <PreferenceCard key={preference.key} preference={preference} onSaved={saved} onError={fail} onDirty={trackDirty} onSaving={trackSaving}/>) : !error && <AdminEmptyState title="No Finder preferences are available" detail="The existing fixed preferences must be configured through the approved database release."/>}</div>
  </section>
}

function PreferenceCard({ preference, onSaved, onError, onDirty, onSaving }: { preference: AdminFinderPreference; onSaved: (preference: AdminFinderPreference) => void; onError: (cause: unknown) => void; onDirty: (key: FinderPreferenceKey, value: boolean) => void; onSaving: (key: FinderPreferenceKey, value: boolean) => void }) {
  const [baseline, setBaseline] = useState(preference), [draft, setDraft] = useState({ productId: preference.productId, active: preference.active })
  const [selected, setSelected] = useState(preference.assignedProduct ?? null), [editing, setEditing] = useState(false), [saving, setSaving] = useState(false), [error, setError] = useState(''), [feedback, setFeedback] = useState('')
  const locked = useRef(false), mounted = useRef(true)
  const dirty = draft.productId !== baseline.productId || draft.active !== baseline.active
  const conflict = dirty && preference.updatedAt !== baseline.updatedAt
  useEffect(() => {
    if (!dirty && !saving) { setBaseline(preference); setDraft({ productId: preference.productId, active: preference.active }); setSelected(preference.assignedProduct ?? null) }
    else if (draft.productId === preference.productId) setSelected(preference.assignedProduct ?? null)
  }, [preference, dirty, saving, draft.productId])
  useEffect(() => { onDirty(preference.key, dirty); return () => onDirty(preference.key, false) }, [dirty, preference.key, onDirty])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; onSaving(preference.key, false) } }, [preference.key, onSaving])
  const cancel = () => {
    if (saving || (dirty && !window.confirm(`Discard unsaved changes to ${preference.label}?`))) return
    setBaseline(preference); setDraft({ productId: preference.productId, active: preference.active }); setSelected(preference.assignedProduct ?? null); setError(''); setFeedback('')
  }
  const save = async () => {
    if (locked.current || !dirty || conflict) return
    if (draft.productId !== baseline.productId && draft.productId && (!selected || !selected.assignmentEligible)) { setError('Choose a Published, active standard product or individual tester.'); return }
    locked.current = true; setSaving(true); onSaving(preference.key, true); setError(''); setFeedback('')
    try {
      const response = await adminFragranceFinderApi.update(preference.key, draft.productId, draft.active, baseline.updatedAt)
      if (!mounted.current) return
      const updated = { ...response, assignedProduct: response.productId === selected?.id ? selected : response.productId === preference.assignedProduct?.id ? preference.assignedProduct : null }
      setBaseline(updated); setDraft({ productId: updated.productId, active: updated.active }); setSelected(updated.assignedProduct ?? null); onSaved(updated); setFeedback(`${updated.label} preference saved.`)
    } catch (cause) { if (mounted.current) { setError(errorText(cause)); if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) onError(cause) } }
    finally { locked.current = false; onSaving(preference.key, false); if (mounted.current) setSaving(false) }
  }
  const Icon = icons[preference.iconKey as keyof typeof icons] ?? Sparkles
  const eligible = Boolean(preference.active && preference.productId && preference.assignedProduct?.assignmentEligible)
  return <article className="admin-panel finder-preference" aria-labelledby={`finder-${preference.key}`}>
    <header className="finder-preference-header"><span className="finder-preference-icon"><Icon size={22} aria-hidden="true"/></span><div><h2 id={`finder-${preference.key}`}>{preference.label}</h2><p>{preference.descriptors}</p></div><AdminStatusBadge value={preference.active ? 'Active' : 'Inactive'}/></header>
    <div className="finder-preference-body"><div className="finder-assignment-heading"><h3>{dirty ? 'Assignment preview' : 'Assigned product'}</h3>{dirty && <span className="collection-flag">Unsaved changes</span>}</div><ProductPresentation product={selected} assigned={Boolean(draft.productId)}/>
      <p className={`finder-eligibility${eligible ? ' is-eligible' : ''}`}><strong>Saved public eligibility:</strong> {eligible ? 'Eligible for recommendation' : !preference.active ? 'Inactive preference · not recommended' : !preference.productId ? 'Unassigned · no recommendation' : 'Assigned product is not eligible'}</p>
      <div className="collection-featured-control"><div><strong>Preference activation</strong><p className="collection-help">Active includes this preference in public configuration. A recommendation also requires an eligible assigned product.</p></div><button type="button" className="collection-switch" role="switch" aria-label={`${preference.label} preference active`} aria-checked={draft.active} disabled={saving} onClick={() => { setDraft(value => ({ ...value, active: !value.active })); setFeedback('') }}><span/></button></div>
      <button type="button" className="admin-button-secondary collection-button finder-change-assignment" disabled={saving} onClick={() => setEditing(true)}><Pencil size={15} aria-hidden="true"/>Change Assignment</button>
      {conflict && <p className="admin-error" role="alert">Saved configuration changed while you were editing. Your changes are retained. Cancel to load the latest saved values.</p>}{error && <AdminErrorState message={error}/>}{feedback && <p className="finder-save-feedback" role="status">{feedback}</p>}
    </div><footer className="finder-preference-footer"><span className="collection-help">{saving ? 'Saving this preference…' : dirty ? 'Changes affect this preference only.' : 'Saved configuration'}</span><div><button type="button" className="admin-button-secondary collection-button" disabled={!dirty || saving} onClick={cancel}>Cancel</button><button type="button" className="admin-button-primary collection-button" disabled={!dirty || saving || conflict} onClick={() => void save()}><Save size={15} aria-hidden="true"/>{saving ? 'Saving…' : 'Save Changes'}</button></div></footer>
    {editing && <AssignmentDialog label={preference.label} selected={selected} assignedId={draft.productId} onError={onError} onClose={() => setEditing(false)} onApply={product => { setSelected(product); setDraft(value => ({ ...value, productId: product?.id ?? null })); setEditing(false); setError(''); setFeedback('') }}/>}
  </article>
}

function ProductPresentation({ product, assigned }: { product: FinderProduct | null; assigned: boolean }) {
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    const end = product?.validUntil ? Date.parse(product.validUntil) : Infinity
    setExpired(end <= Date.now())
    if (!Number.isFinite(end) || end <= Date.now()) return
    let timer: number
    const expire = () => { if (end <= Date.now()) setExpired(true); else timer = window.setTimeout(expire, Math.min(2147483647, end - Date.now() + 1)) }
    expire()
    return () => window.clearTimeout(timer)
  }, [product?.validUntil, product?.pricingAt])
  if (!product) return <div className="finder-product-empty"><Sparkles size={22} aria-hidden="true"/><p>{assigned ? 'Assigned product details are unavailable.' : 'No product assigned.'}</p></div>
  return <div className="finder-product-presentation"><div className="finder-product-identity"><CollectionThumbnail url={product.image}/><div><strong>{product.name}</strong><small>{product.sku || 'SKU unavailable'} · {product.size || 'Size unavailable'}</small><span className="collection-flag">{productTypes[product.type]}</span></div></div><dl><div><dt>Fragrance family</dt><dd>{product.scentFamily || 'Not specified'}</dd></div><div><dt>Current effective price</dt><dd>{product.effectivePrice !== null && !expired ? price(product.effectivePrice) : 'Price unavailable'}</dd></div><div><dt>Publication</dt><dd><AdminStatusBadge value={product.status}/>{!product.active && <small>Product inactive</small>}</dd></div><div><dt>Catalogue availability</dt><dd>{({ available: 'In stock', out_of_stock: 'Out of stock', unavailable: 'Currently unavailable', unknown: 'Availability unavailable' })[product.availability]}</dd></div></dl><p className="collection-help">Catalogue availability does not override global ordering controls. Fragrance profiles are shown as saved.</p></div>
}

function AssignmentDialog({ label, selected, assignedId, onClose, onApply, onError }: { label: string; selected: FinderProduct | null; assignedId: string | null; onClose: () => void; onApply: (product: FinderProduct | null) => void; onError: (cause: unknown) => void }) {
  const [candidate, setCandidate] = useState(selected), [candidateId, setCandidateId] = useState(assignedId)
  const [filters, setFilters] = useState<FinderProductFilters>({ search: '', type: 'perfume', page: 1, pageSize: 6 }), [result, setResult] = useState<FinderProductPage | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''), [revision, setRevision] = useState(0)
  const dialog = useRef<HTMLDivElement>(null), closeRef = useRef<() => void>(() => {}), filterKey = JSON.stringify(filters)
  const changed = candidateId !== assignedId
  const close = () => { if (!changed || window.confirm('Discard this assignment selection?')) onClose() }
  closeRef.current = close
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; dialog.current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const controls = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]') ?? [])].filter(control => control.getClientRects().length)
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keydown)
    const unload = (event: BeforeUnloadEvent) => { if (dialog.current?.dataset.dirty === 'true') { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', unload)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); window.removeEventListener('beforeunload', unload); previous?.focus({ preventScroll: true }) }
  }, [])
  useEffect(() => {
    const request = new AbortController(); setLoading(true); setError('')
    const timer = window.setTimeout(() => {
      adminFragranceFinderApi.searchProducts(JSON.parse(filterKey) as FinderProductFilters, request.signal).then(data => { if (!request.signal.aborted) setResult(data) })
        .catch(cause => { if (!request.signal.aborted) { setError(errorText(cause)); if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) onError(cause) } })
        .finally(() => { if (!request.signal.aborted) setLoading(false) })
    }, 250)
    return () => { request.abort(); window.clearTimeout(timer) }
  }, [filterKey, revision, onError])
  return <div className="collection-modal-overlay" onMouseDown={event => { if (event.target === event.currentTarget) close() }}><div className="collection-modal finder-assignment-modal" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="finder-assignment-title" tabIndex={-1} data-dirty={changed}>
    <header className="collection-modal-header"><div><p>Fragrance Finder · {label}</p><h2 id="finder-assignment-title">Change Assignment</h2></div><button type="button" className="admin-button-secondary collection-icon-button" aria-label="Close assignment selector" onClick={close}><X size={18} aria-hidden="true"/></button></header>
    <div className="collection-modal-content finder-assignment-content"><section><h3>Find an eligible product</h3><p className="collection-help">Published, active standard products and individual testers are supported. Full-size perfumes are selected by default; stock does not determine assignment eligibility.</p><div className="finder-product-filters"><label className="admin-field">Search products<span className="collection-search admin-search"><Search size={16} aria-hidden="true"/><input type="search" placeholder="Product name or SKU" maxLength={120} value={filters.search} onChange={event => setFilters(value => ({ ...value, search: event.target.value, page: 1 }))}/></span></label><label className="admin-field">Product type<select value={filters.type} onChange={event => setFilters(value => ({ ...value, type: event.target.value as FinderProductFilters['type'], page: 1 }))}><option value="perfume">Full-size perfumes</option><option value="attar">Attars</option><option value="tester">Individual testers</option><option value="all">All supported types</option></select></label></div>
      {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)}/>}
      <div className="finder-product-results" aria-busy={loading}>{loading ? <p className="collection-help" role="status">Searching eligible products…</p> : result?.items.length ? <ul>{result.items.map(product => <li key={product.id}><div className="finder-result-identity"><CollectionThumbnail url={product.image}/><div><strong>{product.name}</strong><small>{product.sku} · {product.size}</small><small>{productTypes[product.type]} · {product.status} · {product.assignmentEligible ? 'Eligible' : 'Not eligible'}</small></div></div><button type="button" className="admin-button-secondary collection-button" aria-label={`Select ${product.name}`} aria-pressed={candidateId === product.id} disabled={!product.assignmentEligible} onClick={() => { setCandidate(product); setCandidateId(product.id) }}>{candidateId === product.id && <Check size={14} aria-hidden="true"/>}{candidateId === product.id ? 'Selected' : 'Select'}</button></li>)}</ul> : !error && <AdminEmptyState title="No matching eligible products" detail="Try another search or supported product type."/>}</div>
      <AdminPagination page={filters.page} pages={Math.ceil((result?.total ?? 0) / filters.pageSize)} total={result?.total} noun="products" disabled={loading} previous={() => setFilters(value => ({ ...value, page: value.page - 1 }))} next={() => setFilters(value => ({ ...value, page: value.page + 1 }))}/></section>
      <section className="finder-selection-preview"><div className="finder-assignment-heading"><h3>Selected assignment</h3><button type="button" className="admin-button-secondary collection-button" disabled={!candidateId} onClick={() => { setCandidate(null); setCandidateId(null) }}><X size={14} aria-hidden="true"/>Clear Assignment</button></div><ProductPresentation product={candidate} assigned={Boolean(candidateId)}/></section>
    </div><footer className="collection-modal-footer finder-assignment-footer"><p className="collection-help">Use Assignment updates the local preview. Save Changes on the preference card to persist it.</p><div className="collection-footer-actions"><button type="button" className="admin-button-secondary collection-button" onClick={close}>Cancel</button><button type="button" className="admin-button-primary collection-button" disabled={!changed || Boolean(candidateId && !candidate?.assignmentEligible)} onClick={() => onApply(candidate)}><Check size={15} aria-hidden="true"/>Use Assignment</button></div></footer>
  </div></div>
}
