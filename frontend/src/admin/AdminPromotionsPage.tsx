import { Check, Eye, LockKeyhole, Pencil, Plus, RotateCcw, Save, Search, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminPromotionsApi, type Promotion, type PromotionFilters, type PromotionInput, type PromotionPage, type PromotionSummary } from '../services/adminPromotionsApi'
import type { AdminProduct } from '../services/adminProductsApi'
import type { CollectionBannerOption } from '../services/adminCollectionsApi'
import { karachiInput, promotionPlacements, promotionTime, storedInstant } from '../services/promotionSchedule'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import { CollectionCatalogueSearch, CollectionThumbnail } from './AdminCollectionWidgets'
import './AdminCollections.css'
import './AdminPromotions.css'

const defaults: PromotionFilters = { page: 1, pageSize: 20, search: '', placement: 'All', activation: 'All', validity: 'All' }
const blank: PromotionInput = { name: '', slug: '', type: 'campaign', title: '', subtitle: '', body: '', ctaText: '', ctaUrl: '', placement: 'homepage_hero', imageUrl: '', imagePublicId: '', imageAlt: '', active: false, startsAt: null, endsAt: null, displayOrder: 0 }
const sections = [{ id: 'basic', label: 'Basic Information' }, { id: 'content', label: 'Content & CTA' }, { id: 'media', label: 'Media & Appearance' }, { id: 'schedule', label: 'Scheduling & Visibility' }, { id: 'preview', label: 'Preview & Summary' }] as const
type Tab = typeof sections[number]['id']
const placementName = (value: string) => promotionPlacements.find(item => item.value === value)?.label ?? `Unsupported: ${value}`
const typeName = (value: string) => ({ banner: 'Banner', campaign: 'Campaign', featured_section: 'Featured section' })[value] ?? value
function errorMessage(error: unknown) {
  if (!(error instanceof AdminAuthError)) return error instanceof Error ? error.message : 'The campaign request could not be completed.'
  if (error.status === 401) return 'Your session expired. Please sign in again.'
  if (error.status === 403) return 'You do not have permission to manage this campaign or photography.'
  return error.message
}
export function AdminPromotionsPage() {
  const { can, refreshSession, identity } = useAdminAuth(), allowed = can('homepage.manage')
  const [filters, setFilters] = useState<PromotionFilters>(defaults), [search, setSearch] = useState('')
  const [data, setData] = useState<PromotionPage | null>(null), [summary, setSummary] = useState<PromotionSummary | null>(null)
  const [loading, setLoading] = useState(true), [opening, setOpening] = useState(false), [error, setError] = useState(''), [feedback, setFeedback] = useState(''), [revision, setRevision] = useState(0)
  const [editor, setEditor] = useState<{ initial: Promotion | null; readOnly: boolean } | null>(null)
  const requestId = useRef(0), openingLock = useRef(false)
  const [denied, setDenied] = useState(false)
  const listRequest = useRef<AbortController | null>(null), listSequence = useRef(0), lastRevalidation = useRef(-Infinity)
  const filterKey = JSON.stringify(filters)
  const fail = useCallback((cause: unknown) => {
    if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) {
      setDenied(true); setData(null); setSummary(null); setEditor(null)
      listRequest.current?.abort()
      void refreshSession().catch(() => {})
    }
    setError(errorMessage(cause))
  }, [refreshSession])
  useEffect(() => { setData(null); setSummary(null); setEditor(null); setDenied(false) }, [identity?.id])
  useEffect(() => {
    if (!allowed || denied) return
    const controller = new AbortController(), sequence = ++listSequence.current
    listRequest.current = controller; lastRevalidation.current = performance.now()
    // Keep the accepted DOM/data snapshot during refresh; never reset modal or page scroll.
    setLoading(true); setError('')
    const current = () => !controller.signal.aborted && sequence === listSequence.current
    const sessionFailure = (cause: unknown) => {
      if (current() && cause instanceof AdminAuthError && [401, 403].includes(cause.status)) fail(cause)
      throw cause
    }
    void Promise.allSettled([
      adminPromotionsApi.list(JSON.parse(filterKey) as PromotionFilters, controller.signal).catch(sessionFailure),
      adminPromotionsApi.summary(controller.signal).catch(sessionFailure),
    ]).then(([listed, counted]) => {
      if (!current()) return
      if (listed.status === 'fulfilled') setData(listed.value)
      if (counted.status === 'fulfilled') setSummary(counted.value)
      const failures = [listed, counted].filter((result): result is PromiseRejectedResult => result.status === 'rejected')
      if (failures.length) setError(failures.map(result => errorMessage(result.reason)).join(' '))
    }).finally(() => {
      if (current()) { listRequest.current = null; setLoading(false) }
    })
    return () => { controller.abort(); if (listRequest.current === controller) listRequest.current = null }
  }, [allowed, denied, identity?.id, filterKey, revision, fail])
  const revalidate = useCallback(() => {
    // Focus and visibilitychange commonly arrive together. Reuse the active read.
    if (document.visibilityState !== 'visible' || listRequest.current || performance.now() - lastRevalidation.current < 1000) return
    lastRevalidation.current = performance.now(); setRevision(v => v + 1)
  }, [])
  useEffect(() => {
    const timer = window.setInterval(revalidate, 30000)
    window.addEventListener('focus', revalidate); document.addEventListener('visibilitychange', revalidate)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', revalidate); document.removeEventListener('visibilitychange', revalidate); requestId.current++ }
  }, [revalidate])
  const open = async (row: Promotion, readOnly: boolean) => {
    if (openingLock.current) return
    const sequence = ++requestId.current; openingLock.current = true; setOpening(true); setError('')
    try { const initial = await adminPromotionsApi.get(row.id); if (sequence === requestId.current) setEditor({ initial, readOnly }) }
    catch (cause) { if (sequence === requestId.current) fail(cause) }
    finally { openingLock.current = false; if (sequence === requestId.current) setOpening(false) }
  }
  const filter = (patch: Partial<PromotionFilters>) => setFilters(value => ({ ...value, ...patch, page: 1 }))
  if (!allowed || denied) return <p role="alert">{error || 'You do not have permission to manage campaigns.'}</p>
  return <section className="promotions-module space-y-5">
    <AdminPageHeader title="Banners & Campaigns" eyebrow="Marketing" description="Manage homepage hero and announcement campaigns using approved product photography."
      actions={<button type="button" className="admin-button-primary collection-button" disabled={opening} onClick={() => { setFeedback(''); setEditor({ initial: null, readOnly: false }) }}><Plus size={16} aria-hidden="true"/>Add Campaign</button>}/>
    <section className="collection-summary" aria-label="Complete campaign counts">{(['total', 'live', 'scheduled', 'inactive'] as const).map((key, index) => <div className="admin-panel" key={key}><p>{['Total Campaigns', 'Live Campaigns', 'Scheduled Campaigns', 'Inactive Campaigns'][index]}</p><strong>{summary ? summary[key].toLocaleString('en-PK') : '—'}</strong><small>{['All campaigns · independent of filters', 'Active and within the inclusive schedule', 'Active with a future start', 'Activation off · regardless of schedule'][index]}</small></div>)}</section>
    <p className="collection-help">{summary ? `${summary.expired} active ${summary.expired === 1 ? 'campaign has' : 'campaigns have'} expired and ${summary.expired === 1 ? 'is' : 'are'} included in Total only. ` : ''}Activation is never changed automatically. Schedule validity does not override Inactive.</p>
    <form className="admin-panel promotion-filters" onSubmit={event => { event.preventDefault(); filter({ search: search.trim() }) }}>
      <div className="promotion-search-group"><label className="admin-field">Search campaigns<span className="collection-search admin-search"><Search size={16} aria-hidden="true"/><input type="search" maxLength={100} pattern="[\p{L}\p{N} _'\-]*" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name or slug"/></span></label><button type="submit" className="admin-button-secondary collection-button">Search</button></div>
      <label className="admin-field">Placement<select value={filters.placement} onChange={e => filter({ placement: e.target.value as PromotionFilters['placement'] })}><option value="All">All placements</option>{promotionPlacements.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      <label className="admin-field">Activation<select value={filters.activation} onChange={e => filter({ activation: e.target.value as PromotionFilters['activation'] })}><option>All</option><option>Active</option><option>Inactive</option></select></label>
      <label className="admin-field">Schedule validity<select value={filters.validity} onChange={e => filter({ validity: e.target.value as PromotionFilters['validity'] })}>{['All', 'Current', 'Scheduled', 'Expired', 'Unscheduled'].map(item => <option key={item}>{item}</option>)}</select></label>
      <label className="admin-field">Records per page<select value={filters.pageSize} onChange={e => filter({ pageSize: Number(e.target.value) })}>{[10, 20, 50].map(size => <option key={size}>{size}</option>)}</select></label>
      <button type="button" className="admin-button-secondary collection-button" onClick={() => { setFilters({ ...defaults }); setSearch('') }}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button>
    </form>
    {error && <AdminErrorState message={error} retry={() => setRevision(v => v + 1)}/>}{feedback && <p className="admin-panel p-4 text-sm text-burgundy" role="status">{feedback}</p>}{opening && <p role="status" className="collection-help">Loading campaign…</p>}
    <p className="promotion-revalidation collection-help" role="status" aria-live="polite">{loading && data ? 'Updating campaigns in the background…' : '\u00a0'}</p>
    <div className="admin-panel promotion-list-panel" aria-busy={loading}>{loading && !data ? <p role="status" className="admin-state">Loading campaigns…</p> : data?.items.length ? <><div className="promotion-mobile-heading" aria-hidden="true">Campaigns</div><table className="promotion-table" role="table"><thead><tr><th scope="col">Campaign</th><th scope="col">Type / Placement</th><th scope="col">Schedule · Asia/Karachi</th><th scope="col" className="promotion-numeric">Order</th><th scope="col">Activation / Status</th><th scope="col" className="promotion-align-right">Actions</th></tr></thead><tbody>{data.items.map(item => <tr key={item.id}>
      <td data-label="Campaign"><div className="collection-list-identity"><CollectionThumbnail url={item.imageUrl} alt={item.imageAlt}/><div><strong>{item.name}</strong><small>/{item.slug}</small></div></div></td><td data-label="Type / Placement"><strong>{typeName(item.type)}</strong><small className="promotion-detail">{placementName(item.placement)}</small></td>
      <td data-label="Schedule"><span>{item.startsAt ? promotionTime(item.startsAt) : 'No start'}</span><small className="promotion-detail">{item.endsAt ? `to ${promotionTime(item.endsAt)}` : 'No expiry'}</small><small className="promotion-detail">Validity: {item.validity}</small></td><td className="promotion-numeric" data-label="Order">{item.displayOrder}</td><td data-label="Activation / Status"><AdminStatusBadge value={item.status}/><small className="promotion-detail">Configured {item.active ? 'Active' : 'Inactive'}</small></td><td data-label="Actions"><div className="collection-row-actions"><button type="button" className="admin-button-secondary collection-button" aria-label={`View campaign ${item.name}`} disabled={opening} onClick={() => void open(item, true)}><Eye size={14} aria-hidden="true"/>View</button><button type="button" className="admin-button-secondary collection-button" aria-label={`Edit campaign ${item.name}`} disabled={opening} onClick={() => void open(item, false)}><Pencil size={14} aria-hidden="true"/>Edit</button></div></td>
    </tr>)}</tbody></table></> : !error && <AdminEmptyState title={summary?.total === 0 ? 'No campaigns yet' : 'No campaigns match these filters'} detail={summary?.total === 0 ? 'Create an inactive campaign to prepare approved content.' : 'Adjust your search or reset the filters.'}/>}</div>
    <AdminPagination page={filters.page} pages={Math.ceil((data?.total ?? 0) / filters.pageSize)} total={data?.total} noun="campaigns" disabled={!data} previous={() => setFilters(v => ({ ...v, page: v.page - 1 }))} next={() => setFilters(v => ({ ...v, page: v.page + 1 }))}/>
    {editor && <CampaignEditor initial={editor.initial} readOnly={editor.readOnly} onClose={() => setEditor(null)} onSaved={message => { setEditor(null); setFeedback(message); setRevision(v => v + 1) }}/>}
  </section>
}

function Field({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return <label className="admin-field"><span>{label}</span>{children}{help && <small className="collection-help">{help}</small>}</label>
}
function CampaignEditor({ initial, readOnly, onClose, onSaved }: { initial: Promotion | null; readOnly: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  const { refreshSession } = useAdminAuth()
  const [form, setForm] = useState<PromotionInput>(() => initial ? Object.fromEntries(Object.keys(blank).map(key => [key, initial[key as keyof PromotionInput]])) as unknown as PromotionInput : { ...blank })
  const [start, setStart] = useState(karachiInput(initial?.startsAt ?? null)), [end, setEnd] = useState(karachiInput(initial?.endsAt ?? null))
  const [tab, setTab] = useState<Tab>('basic'), [invalidTabs, setInvalidTabs] = useState<string[]>([]), [error, setError] = useState(''), [saving, setSaving] = useState(false), [uncertain, setUncertain] = useState(false)
  const [options, setOptions] = useState<CollectionBannerOption[]>([]), [source, setSource] = useState(''), [imageError, setImageError] = useState(''), [imageLoading, setImageLoading] = useState(false)
  const snapshot = useRef(JSON.stringify({ form, start, end })), lock = useRef(false), sequence = useRef(0)
  const dialog = useRef<HTMLDivElement>(null), scroll = useRef<HTMLDivElement>(null), closeRef = useRef<() => void>(() => {})
  const disabled = readOnly || saving || uncertain, dirty = !readOnly && snapshot.current !== JSON.stringify({ form, start, end })
  const announcement = form.placement === 'announcement_bar'
  const close = () => { if (lock.current) return; if ((dirty || uncertain) && !window.confirm(uncertain ? 'Creation may have succeeded. Close and locate this exact slug before attempting creation again?' : 'Discard unsaved campaign changes?')) return; onClose() }
  closeRef.current = close
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; dialog.current?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]') ?? []).filter(control => control.getClientRects().length > 0)
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); previous?.focus(); sequence.current++ }
  }, [])
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => { if (dirty || saving || uncertain) { event.preventDefault(); event.returnValue = '' } }
    const navigate = (event: MouseEvent) => { const link = event.target instanceof Element ? event.target.closest('a[href]') : null; if ((dirty || saving || uncertain) && link && !dialog.current?.contains(link) && (saving || !window.confirm('Discard unsaved campaign changes and leave this page?'))) { event.preventDefault(); event.stopPropagation() } }
    window.addEventListener('beforeunload', unload); document.addEventListener('click', navigate, true)
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', navigate, true) }
  }, [dirty, saving, uncertain])
  const change = <K extends keyof PromotionInput>(key: K, value: PromotionInput[K]) => setForm(current => ({ ...current, [key]: value }))
  const changeTab = (id: Tab) => { setTab(id); scroll.current?.scrollTo({ top: 0 }) }
  const browse = async (product: AdminProduct) => {
    const request = ++sequence.current; setSource(product.name); setOptions([]); setImageError(''); setImageLoading(true)
    try { const result = await adminPromotionsApi.imageOptions(product.id); if (request === sequence.current) { setOptions(result); if (!result.length) setImageError('No recorded, reusable photography is available for this product.') } }
    catch (cause) { if (request === sequence.current) { if (cause instanceof AdminAuthError && cause.status === 401) void refreshSession().catch(() => {}); setImageError(errorMessage(cause)) } }
    finally { if (request === sequence.current) setImageLoading(false) }
  }
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (disabled || lock.current || imageLoading) return
    const native = event.currentTarget
    for (const input of Array.from(native.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input,textarea'))) { input.setCustomValidity(''); input.removeAttribute('aria-invalid') }
    const mark = (name: string, message: string) => { const control = native.elements.namedItem(name) as HTMLInputElement | null; control?.setCustomValidity(message) }
    let payload: PromotionInput
    try { payload = { ...form, startsAt: storedInstant(start, initial?.startsAt ?? null), endsAt: storedInstant(end, initial?.endsAt ?? null) } }
    catch (cause) { setError(errorMessage(cause)); changeTab('schedule'); return }
    if (payload.startsAt && payload.endsAt && Date.parse(payload.startsAt) > Date.parse(payload.endsAt)) mark('endsAt', 'End must be on or after start.')
    if (Boolean(form.ctaText.trim()) !== Boolean(form.ctaUrl.trim())) mark('ctaUrl', 'Provide both CTA text and destination, or leave both blank.')
    if (form.ctaUrl && !safeCta(form.ctaUrl)) mark('ctaUrl', 'Use a site path or a safe HTTPS URL.')
    if (form.active && form.placement === 'homepage_hero' && !form.imageUrl) { setError('An active hero campaign requires approved photography.'); setInvalidTabs(['media']); changeTab('media'); return }
    const invalid = Array.from(native.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input,textarea,select')).filter(control => !control.disabled && !control.validity.valid)
    if (invalid.length) {
      const ids = [...new Set(invalid.map(control => control.closest<HTMLElement>('[data-promotion-tab]')?.dataset.promotionTab).filter((id): id is Tab => Boolean(id)))]
      setInvalidTabs(ids); if (ids[0]) changeTab(ids[0]); setError(invalid.map(control => `${control.name}: ${control.validationMessage}`).join(' '))
      invalid.forEach(control => control.setAttribute('aria-invalid', 'true')); requestAnimationFrame(() => { invalid[0]?.focus(); invalid[0]?.reportValidity() }); return
    }
    setInvalidTabs([]); setError(''); setSaving(true); lock.current = true
    try {
      if (initial) await adminPromotionsApi.update(initial.id, { ...payload, expectedUpdatedAt: initial.updatedAt })
      else await adminPromotionsApi.create(payload)
      onSaved(initial ? 'Campaign changes saved.' : 'Campaign created.')
    } catch (cause) {
      if (cause instanceof AdminAuthError && cause.status === 401) void refreshSession().catch(() => {})
      const unknown = !initial && (!(cause instanceof AdminAuthError) || cause.status === 0 || cause.status >= 500)
      if (unknown) setUncertain(true)
      setError(`${errorMessage(cause)}${unknown ? ' Creation outcome is uncertain. Close and locate this exact slug before attempting creation again.' : ''}`)
    } finally { lock.current = false; setSaving(false) }
  }
  const text = (key: 'name' | 'slug' | 'title' | 'subtitle' | 'body' | 'ctaText' | 'ctaUrl' | 'imageAlt', label: string, max: number, required = false, help?: string) => <Field label={label} help={help}>{['subtitle', 'body'].includes(key) ? <textarea name={key} rows={key === 'body' ? 4 : 3} maxLength={max} value={form[key]} disabled={disabled} onChange={e => change(key, e.target.value)}/> : <input name={key} required={required} minLength={required ? 2 : undefined} maxLength={max} pattern={key === 'slug' ? '[a-z0-9]+(-[a-z0-9]+)*' : undefined} value={form[key]} disabled={disabled} onChange={e => change(key, e.target.value)}/>}</Field>
  return <div className="collection-modal-overlay"><div className={`collection-modal promotion-modal${readOnly ? ' promotion-readonly' : ''}`} role="dialog" aria-modal="true" aria-labelledby="campaign-editor-title" tabIndex={-1} ref={dialog}>
    <header className="collection-modal-header"><div><p>{readOnly ? 'Read-only campaign' : initial ? 'Edit campaign' : 'New campaign'}</p><h2 id="campaign-editor-title" className="font-serif font-semibold">{initial?.name ?? 'Add Campaign'}</h2></div><AdminStatusBadge value={initial?.status ?? 'Unsaved'}/><button type="button" className="admin-button-secondary collection-button" disabled={saving} aria-label="Close campaign" onClick={close}><X size={16} aria-hidden="true"/>Close</button></header>
    <nav className="collection-tabs" role="tablist" aria-label="Campaign sections">{sections.map((section, index) => <button key={section.id} id={`promotion-tab-${section.id}`} type="button" role="tab" aria-selected={tab === section.id} aria-controls={`promotion-panel-${section.id}`} tabIndex={tab === section.id ? 0 : -1} onClick={() => changeTab(section.id)} onKeyDown={event => {
      const offset = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
      if (!offset && event.key !== 'Home' && event.key !== 'End') return
      event.preventDefault(); const next = event.key === 'Home' ? sections[0] : event.key === 'End' ? sections[sections.length - 1] : sections[(index + offset + sections.length) % sections.length]
      changeTab(next.id); document.getElementById(`promotion-tab-${next.id}`)?.focus()
    }}>{section.label}{invalidTabs.includes(section.id) && <span className="collection-tab-error" aria-label="Contains invalid fields">!</span>}</button>)}</nav>
    <form className="collection-modal-form" aria-label="Campaign configuration" noValidate onSubmit={event => void save(event)}><div className="collection-modal-content" ref={scroll} aria-busy={saving}>
      {error && <div className="admin-error promotion-modal-error" role="alert">{error}</div>}
      <section className="collection-tab-panel" role="tabpanel" id="promotion-panel-basic" aria-labelledby="promotion-tab-basic" hidden={tab !== 'basic'} data-promotion-tab="basic"><h3>Basic Information</h3><div className="collection-fields">{text('name', 'Campaign name', 120, true)}{text('slug', 'Slug', 120, true, 'Unique lowercase words separated by hyphens.')}<Field label="Promotion type"><select name="type" value={form.type} disabled={disabled} onChange={e => change('type', e.target.value as PromotionInput['type'])}>{['banner', 'campaign', 'featured_section'].map(value => <option key={value} value={value}>{typeName(value)}</option>)}</select></Field><Field label="Placement" help="Only homepage hero and top announcement bar have supported storefront renderers."><select name="placement" value={form.placement} disabled={disabled} onChange={e => change('placement', e.target.value as PromotionInput['placement'])}>{promotionPlacements.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field></div></section>
      <section className="collection-tab-panel" role="tabpanel" id="promotion-panel-content" aria-labelledby="promotion-tab-content" hidden={tab !== 'content'} data-promotion-tab="content"><h3>Content & CTA</h3>{text('title', 'Display title / announcement message', 180, true)}<div hidden={announcement}>{text('subtitle', 'Subtitle', 1000, false, 'Displayed by the hero. Announcements use the title.')}</div>{text('body', 'Additional campaign copy', 3000, false, 'Saved for reference; the existing hero and announcement templates do not render this field.')}<div className="collection-fields">{text('ctaText', 'CTA text', 100)}{text('ctaUrl', 'CTA destination', 2048, false, 'Use /shop, /collections/... or an HTTPS destination. Both CTA fields are optional together.')}</div></section>
      <section className="collection-tab-panel" role="tabpanel" id="promotion-panel-media" aria-labelledby="promotion-tab-media" hidden={tab !== 'media'} data-promotion-tab="media"><h3>Media & Appearance</h3><p className="collection-help">Reference recorded product photography. Selection never transfers ownership, uploads files or deletes Cloudinary assets. Announcement bars remain text-only.</p><div hidden={announcement} className={`collection-banner-preview${form.imageUrl ? '' : ' promotion-media-empty'}`}><div className="collection-banner-frame"><CollectionThumbnail url={form.imageUrl} alt={form.imageAlt}/>{!form.imageUrl && <p>No photography selected</p>}</div></div>
        {announcement && <p className="promotion-placement-note">Announcement bars use text and an optional CTA. Subtitle and photography values are retained when switching placements, but are not displayed.</p>}<div hidden={announcement}>{text('imageAlt', 'Image alt text', 300, Boolean(form.imageUrl))}</div>{!readOnly && !announcement && <button className="admin-button-secondary collection-button promotion-remove" type="button" disabled={disabled || !form.imageUrl} onClick={() => setForm(value => ({ ...value, imageUrl: '', imagePublicId: '', imageAlt: '' }))}><X size={15} aria-hidden="true"/>Remove Image Reference</button>}
        {!readOnly && !announcement && <><CollectionCatalogueSearch mode="banner" disabled={disabled || imageLoading} onBrowse={product => void browse(product)}/>{source && <p className="collection-source-title">Photography from {source}</p>}{imageLoading && <p role="status" className="collection-help">Loading saved photography…</p>}{imageError && <AdminErrorState message={imageError}/>}<div className="collection-banner-options">{options.map(option => { const selected = option.secureUrl === form.imageUrl && option.publicId === form.imagePublicId; return <button type="button" key={option.mediaId} disabled={disabled} className={selected ? 'is-selected' : ''} aria-pressed={selected} onClick={() => setForm(value => ({ ...value, imageUrl: option.secureUrl, imagePublicId: option.publicId, imageAlt: value.imageAlt || option.altText || `${value.name || 'Royal Fusion'} campaign featuring ${option.sourceProductName}` }))}><img src={option.secureUrl} alt={option.altText || option.sourceProductName} loading="lazy"/><strong>{option.slots.join(' · ')}</strong><small>{option.sourceProductName}</small>{selected && <span><Check size={14} aria-hidden="true"/>Selected</span>}</button> })}</div></>}
        <details className="collection-advanced"><summary>Advanced Media Details</summary><p className="promotion-readonly-note"><LockKeyhole size={14} aria-hidden="true"/>Read-only recorded media identity. Replace it through authorized photography selection.</p><Field label="Saved image URL (read-only)"><input readOnly aria-readonly="true" value={form.imageUrl}/></Field><Field label="Cloudinary public ID (read-only)"><input readOnly aria-readonly="true" value={form.imagePublicId}/></Field></details>
      </section>
      <section className="collection-tab-panel" role="tabpanel" id="promotion-panel-schedule" aria-labelledby="promotion-tab-schedule" hidden={tab !== 'schedule'} data-promotion-tab="schedule"><h3>Scheduling & Visibility</h3><div className="collection-featured-control"><div><strong>Configured activation: {form.active ? 'Active' : 'Inactive'}</strong><p className="collection-help">Inactive content never appears publicly. Active content is Live only within its inclusive schedule. Expiry does not change activation.</p></div><button className="collection-switch" role="switch" aria-label="Campaign active" aria-checked={form.active} type="button" disabled={disabled} onClick={() => change('active', !form.active)}><span/></button></div><div className="collection-fields"><Field label="Start · Asia/Karachi" help="Optional; blank means no start restriction."><input name="startsAt" type="datetime-local" step="0.001" value={start} disabled={disabled} onChange={e => setStart(e.target.value)}/></Field><Field label="End · Asia/Karachi" help="Optional; blank means no expiry. End is inclusive."><input name="endsAt" type="datetime-local" step="0.001" value={end} disabled={disabled} onChange={e => setEnd(e.target.value)}/></Field><Field label="Display order" help="Lower values appear first. Equal values are resolved consistently by campaign ID."><input name="displayOrder" type="number" min={0} max={100000} required step={1} value={form.displayOrder} disabled={disabled} onChange={e => change('displayOrder', Number(e.target.value))}/></Field></div><p className="collection-help">Dates are entered in Asia/Karachi (UTC+05:00), stored as instants and compared using inclusive timestamps. Unchanged timestamps preserve their original precision.</p>{initial && <p className="collection-help">Last saved {promotionTime(initial.updatedAt)} · server status {initial.status}.</p>}</section>
      <section className="collection-tab-panel" role="tabpanel" id="promotion-panel-preview" aria-labelledby="promotion-tab-preview" hidden={tab !== 'preview'} data-promotion-tab="preview"><h3>Preview & Summary</h3><p className="collection-help">Illustrative content preview in the existing placement. The live storefront retains its own layout, animations and fallback artwork.</p><div className={`promotion-preview ${form.placement === 'announcement_bar' ? 'promotion-preview-announcement' : ''}`}>{form.placement === 'homepage_hero' && form.imageUrl && <img src={form.imageUrl} alt={form.imageAlt}/>}<div><h4>{form.title || 'Campaign title'}</h4>{form.placement === 'homepage_hero' && <p>{form.subtitle || 'Hero subtitle'}</p>}{form.ctaText && <span className="promotion-preview-cta">{form.ctaText}</span>}</div></div><dl className="promotion-summary-list"><div><dt>Name / Slug</dt><dd>{form.name || 'Unsaved'} / {form.slug || 'Not set'}</dd></div><div><dt>Type / Placement</dt><dd>{typeName(form.type)} / {placementName(form.placement)}</dd></div><div><dt>Activation</dt><dd>{form.active ? 'Active · subject to schedule' : 'Inactive'}</dd></div><div><dt>Start / End · Asia/Karachi</dt><dd>{start || 'No start'} / {end || 'No expiry'}</dd></div><div><dt>Display order</dt><dd>{form.displayOrder}</dd></div><div><dt>CTA destination</dt><dd>{form.ctaUrl || 'None'}</dd></div><div><dt>Image</dt><dd>{announcement ? form.imageUrl ? 'Not displayed · stored reference retained' : 'None · text-only placement' : form.imageUrl ? form.imageAlt || 'Alt text required' : 'None'}</dd></div></dl><p className="collection-help">The first live hero in display order wins. Announcement campaigns rotate with existing settings announcements. Campaigns never change prices, eligibility or ordering availability.</p></section>
    </div><footer className="collection-modal-footer"><p className="collection-help">{readOnly ? 'Read-only presentation · no changes can be saved.' : initial ? 'Save changes to this campaign only. Deactivate here instead of permanently deleting.' : 'Unsaved · starts Inactive. Choose activation explicitly before creating if required.'}</p><div className="collection-footer-actions"><button type="button" className="admin-button-secondary collection-button" disabled={saving} onClick={close}>{readOnly ? 'Close' : 'Cancel'}</button>{!readOnly && <button type="submit" className="admin-button-primary collection-button" disabled={saving || uncertain || imageLoading}><Save size={16} aria-hidden="true"/>{saving ? 'Saving…' : initial ? 'Save Changes' : 'Create Campaign'}</button>}</div></footer></form>
  </div></div>
}
function safeCta(value: string) {
  if (/[\s\\\u0000-\u001f\u007f]/.test(value) || /%0[ad]/i.test(value)) return false
  if (value.startsWith('/') && !value.startsWith('//')) return true
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password } catch { return false }
}
