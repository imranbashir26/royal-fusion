import { Copy, Eye, Pencil, Plus, RotateCcw, Save, Search, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminCouponsApi, couponRestrictionSources, type Coupon, type CouponConfig, type CouponDetail, type CouponFilters, type CouponPage, type CouponSummary } from '../services/adminPhase3Api'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import { couponDate, couponMoney, couponTimestamp, couponValidity, illustratePercentage } from './adminCouponPresentation'
import './AdminCoupons.css'

const initialFilters: CouponFilters = { page: 1, pageSize: 20, search: '', status: 'All', validity: 'All', sort: 'recent' }
const freshCoupon: CouponConfig = { discountValue: 10, minimumOrderAmount: 0, maxDiscountAmount: null, description: '', startDate: null, endDate: null, usageLimit: 0, perCustomerUsageLimit: 0, status: 'Inactive' }
const tabs = [{ id: 'details', label: 'Coupon Details' }, { id: 'rules', label: 'Discount Rules' }, { id: 'validity', label: 'Usage & Validity' }, { id: 'status', label: 'Status & Summary' }] as const
type Tab = typeof tabs[number]['id']
const counts = (value: number | undefined) => value == null ? '—' : value.toLocaleString('en-PK')
const discountLabel = (type: Coupon['type'], value: number) => type === 'Percentage' ? `${value}%` : type === 'Free Shipping' ? 'Free shipping' : couponMoney(value)
function messageFor(reason: unknown) {
  if (!(reason instanceof AdminAuthError)) return 'Unable to connect to the coupon service. Please try again.'
  if (reason.status === 401) return 'Your session expired. Please sign in again.'
  if (reason.status === 403) return 'You do not have permission to manage coupons.'
  if (reason.status === 409) return reason.code === 'DUPLICATE_RECORD' ? 'This coupon code already exists. Open the existing coupon instead.' : 'The coupon changed since it was opened. Close and reopen it before saving.'
  if (reason.status >= 500) return 'This request could not be completed.'
  return reason.message
}

export function AdminCouponsPage() {
  const { can, refreshSession } = useAdminAuth(), allowed = can('coupons.manage')
  const [filters, setFilters] = useState<CouponFilters>(initialFilters), [search, setSearch] = useState('')
  const [data, setData] = useState<CouponPage | null>(null), [summary, setSummary] = useState<CouponSummary | null>(null)
  const [loading, setLoading] = useState(true), [opening, setOpening] = useState(false), [revision, setRevision] = useState(0)
  const [error, setError] = useState(''), [summaryError, setSummaryError] = useState(''), [feedback, setFeedback] = useState('')
  const [editor, setEditor] = useState<{ initial: CouponDetail | null; readOnly: boolean } | null>(null)
  const openingRef = useRef(false), mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const authFailure = useCallback((reason: unknown) => {
    if (reason instanceof AdminAuthError && reason.status === 401) void refreshSession().catch(() => {})
  }, [refreshSession])
  useEffect(() => {
    if (!allowed) return
    let current = true
    setLoading(true); setError(''); setData(null)
    adminCouponsApi.list(filters).then(result => { if (current) setData(result) })
      .catch(reason => { if (current) { authFailure(reason); setError(messageFor(reason)) } })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [allowed, filters, revision, authFailure])
  useEffect(() => {
    if (!allowed) return
    let current = true
    setSummary(null); setSummaryError('')
    adminCouponsApi.summary().then(result => { if (current) setSummary(result) })
      .catch(reason => { if (current) { authFailure(reason); setSummaryError(messageFor(reason)) } })
    return () => { current = false }
  }, [allowed, revision, authFailure])
  const open = async (row: Coupon, readOnly: boolean) => {
    if (openingRef.current) return
    openingRef.current = true; setOpening(true); setError(''); setFeedback('')
    try { const detail = await adminCouponsApi.detail(row.id); if (mounted.current) setEditor({ initial: detail, readOnly }) }
    catch (reason) { if (mounted.current) { authFailure(reason); setError(`Could not load ${row.code}. ${messageFor(reason)}`) } }
    finally { openingRef.current = false; if (mounted.current) setOpening(false) }
  }
  const filter = (patch: Partial<CouponFilters>) => setFilters(value => ({ ...value, ...patch, page: 1 }))
  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(code); setFeedback(`${code} copied.`) }
    catch { setFeedback('Copy was unavailable. Select the coupon code and copy it manually.') }
  }
  if (!allowed) return <p role="alert">You do not have permission to access this module.</p>
  const filtered = Boolean(filters.search || filters.status !== 'All' || filters.validity !== 'All')
  return <section className="coupons-module space-y-5">
    <AdminPageHeader title="Coupons & Discounts" eyebrow="Marketing" description="Manage coupon terms, configured activation and usage. Date validity alone does not make a coupon redeemable."
      actions={<button type="button" className="admin-button-primary coupon-button" disabled={opening} onClick={() => { setFeedback(''); setEditor({ initial: null, readOnly: false }) }}><Plus size={16} aria-hidden="true"/>Add Coupon</button>}/>
    <section className="coupon-summary" aria-label="Complete coupon totals">
      {(['totalCoupons', 'activeCoupons', 'inactiveCoupons', 'totalRedemptions'] as const).map((key, index) => <div className="admin-panel" key={key}><p>{['Total Coupons', 'Active Coupons', 'Inactive Coupons', 'Total Redemptions'][index]}</p><strong>{counts(summary?.[key])}</strong><small>{['All coupons · independent of filters', 'Configured Active · eligibility still applies', 'Configured Inactive · cannot be redeemed', 'Recorded redemptions across all coupons'][index]}</small></div>)}
    </section>
    {summaryError && <AdminErrorState message={`Summary unavailable. ${summaryError}`} retry={() => setRevision(v => v + 1)}/>}
    <form className="admin-panel coupon-filters" onSubmit={event => { event.preventDefault(); filter({ search: search.trim() }) }}>
      <div className="coupon-search-group"><label className="admin-field coupon-search-field">Coupon code<span className="coupon-search admin-search"><Search size={16} aria-hidden="true"/><input type="search" maxLength={40} pattern="[A-Za-z0-9_\-]*" placeholder="Search by coupon code" value={search} onChange={event => setSearch(event.target.value)}/></span></label>
      <button type="submit" className="admin-button-secondary coupon-button">Search</button></div>
      <label className="admin-field">Activation<select value={filters.status} onChange={e => filter({ status: e.target.value as CouponFilters['status'] })}><option>All</option><option>Active</option><option>Inactive</option></select></label>
      <label className="admin-field">Validity<select value={filters.validity} onChange={e => filter({ validity: e.target.value as CouponFilters['validity'] })}>{['All', 'Current', 'Upcoming', 'Expired', 'No Expiry'].map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="admin-field">Sort by<select value={filters.sort} onChange={e => filter({ sort: e.target.value as CouponFilters['sort'] })}><option value="recent">Recently created</option><option value="discount">Discount value · highest</option><option value="expiry">Expiry date · soonest</option><option value="usage">Usage count · highest</option></select></label>
      <label className="admin-field">Records per page<select value={filters.pageSize} onChange={e => filter({ pageSize: Number(e.target.value) })}>{[10, 20, 50].map(value => <option key={value}>{value}</option>)}</select></label>
      <div className="coupon-filter-actions"><button type="button" className="admin-button-secondary coupon-button" onClick={() => { setSearch(''); setFilters({ ...initialFilters }) }}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button></div>
      <p className="coupon-help coupon-filter-note">Validity uses inclusive UTC calendar dates, matching checkout. Current includes undated coupons; No Expiry means no end date. Activation and customer eligibility are separate. Legacy discount values retain their original type.</p>
    </form>
    {error && <AdminErrorState message={error} retry={() => setRevision(v => v + 1)}/>}
    {feedback && <p className="coupon-feedback" role="status">{feedback}</p>}
    {opening && <p role="status" className="coupon-help">Loading complete coupon details…</p>}
    <div className="admin-panel coupon-list-panel" aria-busy={loading}>
      {loading ? <p role="status" className="admin-state">Loading coupons…</p> : data?.items.length ? <><div className="coupon-mobile-heading" aria-hidden="true">Coupons</div><table className="coupon-table" role="table"><thead><tr>
        <th scope="col">Coupon</th><th scope="col" className="coupon-numeric">Discount</th><th scope="col" className="coupon-numeric">Minimum order</th><th scope="col" className="coupon-numeric">Discount cap</th><th scope="col">Usage</th><th scope="col">Validity</th><th scope="col">Activation</th><th scope="col" className="coupon-align-right">Actions</th>
      </tr></thead><tbody>{data.items.map(item => <tr key={item.id}>
        <td data-label="Coupon"><div className="coupon-code"><strong>{item.code}</strong><button className="coupon-copy" type="button" aria-label={`Copy code ${item.code}`} onClick={() => void copy(item.code)}><Copy size={14} aria-hidden="true"/></button></div><small className="coupon-help">{item.type}{item.pricingPolicy === 'LEGACY' ? ' · Legacy' : ''}</small></td>
        <td data-label="Discount" className="coupon-numeric"><strong>{discountLabel(item.type, item.discountValue)}</strong></td>
        <td data-label="Minimum order" className="coupon-numeric">{item.minimumOrderAmount ? couponMoney(item.minimumOrderAmount) : 'None'}</td>
        <td data-label="Discount cap" className="coupon-numeric">{item.maxDiscountAmount == null ? 'None' : couponMoney(item.maxDiscountAmount)}</td>
        <td data-label="Usage"><div className="coupon-usage"><span>{counts(item.usedCount)} / {item.usageLimit ? counts(item.usageLimit) : 'Unlimited'}</span>{item.usageLimit > 0 && <progress aria-label={`${item.code} usage`} value={Math.min(item.usedCount, item.usageLimit)} max={item.usageLimit}/>}<small>{item.perCustomerUsageLimit || 'Unlimited'} per customer</small></div></td>
        <td data-label="Validity"><AdminStatusBadge value={couponValidity(item, data.validityAsOf)}/><small className="coupon-date-range">{item.startDate ? couponDate(item.startDate) : 'No start date'}<br/>{item.endDate ? `to ${couponDate(item.endDate)}` : 'No end date'}</small></td>
        <td data-label="Activation"><AdminStatusBadge value={item.status}/></td>
        <td data-label="Actions"><div className="coupon-row-actions"><button className="admin-button-secondary coupon-button" type="button" disabled={opening} aria-label={`View coupon ${item.code}`} onClick={() => void open(item, true)}><Eye size={14} aria-hidden="true"/>View</button><button className="admin-button-secondary coupon-button" type="button" disabled={opening} aria-label={`Edit coupon ${item.code}`} onClick={() => void open(item, false)}><Pencil size={14} aria-hidden="true"/>Edit</button></div></td>
      </tr>)}</tbody></table></> : !error && <AdminEmptyState title={filtered ? 'No coupons match these filters' : 'No coupons yet'} detail={filtered ? 'Try another code or reset the filters.' : 'Create your first coupon. New coupons start Inactive.'}/>}
    </div>
    <AdminPagination page={filters.page} pages={Math.ceil((data?.total ?? 0) / filters.pageSize)} total={data?.total} noun="coupons" disabled={loading || !data} previous={() => setFilters(v => ({ ...v, page: v.page - 1 }))} next={() => setFilters(v => ({ ...v, page: v.page + 1 }))}/>
    {editor && <CouponEditor initial={editor.initial} readOnly={editor.readOnly} onClose={() => setEditor(null)} onSaved={message => { setEditor(null); setFeedback(message); setRevision(v => v + 1) }}/>} 
  </section>
}

function Field({ label, error, help, children }: { label: string; error?: string; help?: string; children: ReactNode }) {
  return <label className="admin-field"><span>{label}</span>{children}{help && <small className="coupon-help">{help}</small>}{error && <small className="coupon-field-error" role="alert">{error}</small>}</label>
}
function Restrictions({ detail }: { detail: CouponDetail }) {
  return <div className="coupon-policy"><strong>{detail.pricingPolicy === 'GLOBAL_PERCENTAGE_V1' ? 'Global percentage comparison' : 'Legacy coupon · original terms preserved'}</strong>
    {(['Product', 'Category'] as const).map(label => {
      const result = couponRestrictionSources(label === 'Product' ? detail.productIds : detail.categoryIds, label === 'Product' ? detail.legacyProductIds : detail.legacyCategoryIds)
      return <details key={label}><summary>{label} restrictions: {result.source}</summary>{result.modernIds.length > 0 && <p>Modern IDs: {result.modernIds.join(', ')}</p>}{result.historicalIds.length > 0 && <p>Historical IDs: {result.historicalIds.join(', ')}</p>}</details>
    })}<p>Restrictions cannot be edited here. Checkout determines actual eligibility.{detail.restrictionsTruncated ? ' Only the first 100 restrictions of each type are shown.' : ''}</p></div>
}

function CouponEditor({ initial, readOnly, onClose, onSaved }: { initial: CouponDetail | null; readOnly: boolean; onClose: () => void; onSaved: (message: string) => void }) {
  const { refreshSession } = useAdminAuth()
  const [config, setConfig] = useState<CouponConfig>(() => initial ? { discountValue: initial.discountValue, minimumOrderAmount: initial.minimumOrderAmount, maxDiscountAmount: initial.maxDiscountAmount, description: initial.description, startDate: initial.startDate, endDate: initial.endDate, usageLimit: initial.usageLimit, perCustomerUsageLimit: initial.perCustomerUsageLimit, status: initial.status } : { ...freshCoupon })
  const [code, setCode] = useState(initial?.code ?? ''), type = initial?.type ?? 'Percentage'
  const [tab, setTab] = useState<Tab>('details'), [errors, setErrors] = useState<Record<string, string>>({}), [error, setError] = useState('')
  const [saving, setSaving] = useState(false), [uncertain, setUncertain] = useState(false)
  const [regular, setRegular] = useState('5000'), [sale, setSale] = useState('4500')
  const snapshot = useRef(JSON.stringify({ code, config })), busy = useRef(false), dialog = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null)
  const dirty = !readOnly && snapshot.current !== JSON.stringify({ code, config }), disabled = readOnly || saving || uncertain
  const closeRef = useRef<() => void>(() => {})
  const close = () => {
    if (busy.current) return
    if ((dirty || uncertain) && !window.confirm(uncertain ? 'Creation may have succeeded. Close and locate this exact code in the listing before attempting creation again?' : 'Discard unsaved coupon changes?')) return
    onClose()
  }
  closeRef.current = close
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; dialog.current?.focus()
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]') ?? []).filter(element => element.getClientRects().length > 0)
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keyboard)
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keyboard); previous?.focus() }
  }, [])
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => { if (dirty || saving || uncertain) { event.preventDefault(); event.returnValue = '' } }
    const navigation = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null
      if ((dirty || saving || uncertain) && target && !dialog.current?.contains(target)) {
        if (saving || !window.confirm('Leave this page and discard unsaved coupon changes?')) { event.preventDefault(); event.stopPropagation() }
      }
    }
    window.addEventListener('beforeunload', unload); document.addEventListener('click', navigation, true)
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', navigation, true) }
  }, [dirty, saving, uncertain])
  const changeTab = (next: Tab) => { setTab(next); body.current?.scrollTo({ top: 0 }) }
  const set = <K extends keyof CouponConfig>(key: K, value: CouponConfig[K]) => { setConfig(v => ({ ...v, [key]: value })); setErrors(v => ({ ...v, [key]: '' })) }
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (disabled || busy.current) return
    const form = event.currentTarget, fields = new FormData(form)
    // Read native date controls at submission as well as on input. Preserve DATE strings, never ISO-convert them.
    const next = { ...config, startDate: String(fields.get('startDate') ?? '') || null, endDate: String(fields.get('endDate') ?? '') || null }
    setConfig(next)
    const invalid: Record<string, string> = {}
    for (const control of Array.from(form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input,textarea,select'))) {
      if (control.name && !control.disabled && !control.validity.valid) invalid[control.name] = control.validationMessage
    }
    if (/[<>\u0000-\u001f\u007f]/.test(next.description.trim())) invalid.description = 'Use plain text without angle brackets or control characters.'
    if (next.startDate && next.endDate && next.startDate > next.endDate) invalid.endDate = 'End date must be on or after the start date.'
    if (initial && next.usageLimit > 0 && next.usageLimit < initial.usedCount) invalid.usageLimit = `Limit cannot be less than ${initial.usedCount} existing uses.`
    if (Object.keys(invalid).length) {
      setErrors(invalid); setError('Correct the highlighted fields before saving.')
      const control = form.elements.namedItem(Object.keys(invalid)[0]) as HTMLInputElement | null
      const nextTab = control?.closest<HTMLElement>('[data-coupon-tab]')?.dataset.couponTab as Tab | undefined
      if (nextTab) changeTab(nextTab)
      requestAnimationFrame(() => control?.focus()); return
    }
    busy.current = true; setSaving(true); setError(''); setErrors({})
    try {
      if (initial) await adminCouponsApi.update(initial.id, { ...next, expectedUpdatedAt: initial.updatedAt })
      else await adminCouponsApi.create({ ...next, code: code.trim().toUpperCase(), type: 'Percentage' })
      onSaved(initial ? `${initial.code} changes saved.` : `${code.trim().toUpperCase()} created.`)
    } catch (reason) {
      if (reason instanceof AdminAuthError && reason.status === 401) void refreshSession().catch(() => {})
      const ambiguous = !initial && (!(reason instanceof AdminAuthError) || reason.status === 0 || reason.status >= 500)
      if (ambiguous) setUncertain(true)
      setError(`${messageFor(reason)}${ambiguous ? ' Creation outcome is uncertain. Close and find this exact code before creating again.' : ''}`)
    } finally { busy.current = false; setSaving(false) }
  }
  const preview = illustratePercentage(config, regular, sale)
  const numberField = (key: 'discountValue' | 'minimumOrderAmount' | 'maxDiscountAmount' | 'usageLimit' | 'perCustomerUsageLimit', label: string, help?: string) => {
    const limit = key.includes('Limit')
    return <Field label={label} error={errors[key]} help={help}><input name={key} type="number" min={key === 'discountValue' && type !== 'Free Shipping' ? .01 : 0} max={key === 'discountValue' && type === 'Percentage' ? 100 : limit ? 2147483647 : 9999999999.99} step={limit ? 1 : .01} required={key !== 'maxDiscountAmount'} value={config[key] ?? ''} disabled={disabled || type === 'Free Shipping' && (key === 'discountValue' || key === 'maxDiscountAmount')} aria-invalid={Boolean(errors[key])} onChange={e => set(key, key === 'maxDiscountAmount' && e.target.value === '' ? null : Number(e.target.value))}/></Field>
  }
  return <div className="coupon-modal-overlay"><div className={`coupon-modal${readOnly ? ' coupon-modal-readonly' : ''}`} role="dialog" aria-modal="true" aria-labelledby="coupon-editor-title" tabIndex={-1} ref={dialog}>
    <header className="coupon-modal-header"><div><p>{readOnly ? 'Read-only coupon' : initial ? 'Edit coupon' : 'New coupon'}</p><h2 id="coupon-editor-title" className="font-serif font-semibold">{initial?.code ?? 'Add Coupon'}</h2></div><AdminStatusBadge value={initial?.status ?? 'Unsaved'}/><button className="admin-button-secondary coupon-button" type="button" aria-label="Close coupon" disabled={saving} onClick={close}><X size={16} aria-hidden="true"/>Close</button></header>
    <div className="coupon-tabs" role="tablist" aria-label="Coupon configuration sections">{tabs.map((item, index) => <button key={item.id} id={`coupon-tab-${item.id}`} type="button" role="tab" aria-selected={tab === item.id} aria-controls={`coupon-panel-${item.id}`} tabIndex={tab === item.id ? 0 : -1} onClick={() => changeTab(item.id)} onKeyDown={event => {
      const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (!offset && event.key !== 'Home' && event.key !== 'End') return
      event.preventDefault(); const next = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[tabs.length - 1] : tabs[(index + offset + tabs.length) % tabs.length]
      changeTab(next.id); document.getElementById(`coupon-tab-${next.id}`)?.focus()
    }}>{item.label}</button>)}</div>
    <form noValidate className="coupon-modal-form" aria-label="Coupon configuration" onSubmit={event => void save(event)}>
      <div className="coupon-modal-body" ref={body} aria-busy={saving}>
        {error && <div className="admin-error coupon-modal-error" role="alert">{error}</div>}
        <section className="coupon-tab-panel" role="tabpanel" id="coupon-panel-details" aria-labelledby="coupon-tab-details" hidden={tab !== 'details'} data-coupon-tab="details">
          <h3>Coupon Details</h3><div className="coupon-fields">
            <Field label="Coupon code" error={errors.code} help={initial ? 'Coupon codes cannot be changed after creation.' : '2–40 letters, numbers, underscores or hyphens.'}><input name="code" required minLength={2} maxLength={40} pattern="[A-Za-z0-9_\-]+" value={code} disabled={disabled || Boolean(initial)} aria-invalid={Boolean(errors.code)} onChange={e => { setCode(e.target.value); setErrors(v => ({ ...v, code: '' })) }}/></Field>
            <Field label="Coupon type" help={initial ? 'Original coupon type is immutable.' : 'New coupons use the global percentage policy.'}><select value={type} disabled><option>{type}</option></select></Field>
          </div><Field label="Description" error={errors.description}><textarea name="description" rows={4} maxLength={500} value={config.description} disabled={disabled} onChange={e => set('description', e.target.value)}/><small className="coupon-help">{config.description.length}/500 characters</small></Field>
          {initial && <Restrictions detail={initial}/>}
        </section>
        <section className="coupon-tab-panel" role="tabpanel" id="coupon-panel-rules" aria-labelledby="coupon-tab-rules" hidden={tab !== 'rules'} data-coupon-tab="rules">
          <h3>Discount Rules</h3><div className="coupon-fields">{numberField('discountValue', type === 'Percentage' ? 'Discount percentage (%)' : 'Legacy discount value', type === 'Free Shipping' ? 'Free-shipping coupons retain a zero discount value.' : undefined)}{numberField('minimumOrderAmount', 'Minimum order amount (PKR)', '0 means no minimum. Global percentages use regular merchandise subtotal.')}{numberField('maxDiscountAmount', 'Maximum discount amount (PKR)', 'Leave blank for no cap. A zero cap is preserved as zero.')}</div>
          {type === 'Percentage' && (!initial || initial.pricingPolicy === 'GLOBAL_PERCENTAGE_V1') ? <section className="coupon-preview" aria-label="Illustrative discount calculation"><h4>Illustrative discount calculation</h4><p className="coupon-help">Merchandise only · no shipping. This is not a checkout quote or redemption. Activation, date validity, customer usage and stock are not evaluated.</p><div className="coupon-fields"><Field label="Sample regular merchandise subtotal (PKR)"><input type="number" min="0.01" step="0.01" value={regular} onChange={e => setRegular(e.target.value)}/></Field><Field label="Sample active-sale merchandise subtotal (PKR)"><input type="number" min="0.01" step="0.01" value={sale} onChange={e => setSale(e.target.value)}/></Field></div>
            {preview ? <><dl className="coupon-definition"><div><dt>Percentage discount ({config.discountValue}%)</dt><dd>{couponMoney(preview.percentageDiscount)}</dd></div><div><dt>Minimum-spend eligibility</dt><dd>{preview.eligible ? 'Met' : 'Not met'}</dd></div><div><dt>Maximum discount cap</dt><dd>{config.maxDiscountAmount == null ? 'None' : couponMoney(config.maxDiscountAmount)}</dd></div><div><dt>Discount after cap</dt><dd>{couponMoney(preview.discount)}</dd></div><div><dt>Coupon-adjusted merchandise total</dt><dd>{preview.eligible ? couponMoney(preview.couponTotal) : 'Not applicable'}</dd></div><div className="coupon-preview-total"><dt>Lower applicable merchandise total</dt><dd>{couponMoney(preview.lowerTotal)}</dd></div></dl><p className="coupon-help" role="status">{preview.choice}</p></> : <p className="coupon-help" role="status">Enter positive subtotals with up to two decimal places; the active-sale subtotal cannot exceed the regular subtotal. Complete valid discount rules.</p>}
          </section> : <p className="coupon-policy">Legacy pricing and product/category restrictions remain unchanged. A generic preview cannot represent their eligible merchandise or shipping terms; checkout remains authoritative.</p>}
        </section>
        <section className="coupon-tab-panel" role="tabpanel" id="coupon-panel-validity" aria-labelledby="coupon-tab-validity" hidden={tab !== 'validity'} data-coupon-tab="validity">
          <h3>Usage & Validity</h3><div className="coupon-fields">{numberField('usageLimit', 'Total usage limit', '0 means unlimited. Cannot be lower than existing usage.')}{numberField('perCustomerUsageLimit', 'Per-customer usage limit', '0 means unlimited.')}
            {(['startDate', 'endDate'] as const).map(key => <Field key={key} label={key === 'startDate' ? 'Start date' : 'End date'} error={errors[key]} help={key === 'startDate' ? 'Optional · leave blank for no start date.' : 'Optional · leave blank for no expiry.'}><input name={key} type="date" value={config[key] ?? ''} disabled={disabled} aria-invalid={Boolean(errors[key])} onInput={e => set(key, e.currentTarget.value || null)} onChange={e => set(key, e.target.value || null)}/></Field>)}</div>
          <p className="coupon-help">Saved validity fields are calendar dates, with inclusive boundaries evaluated using UTC at checkout. Audit and redemption timestamps below are displayed in Asia/Karachi; their stored precision is retained.</p>
          {initial && <section className="coupon-policy"><h4>Existing redemption information</h4><p>{counts(initial.usedCount)} recorded uses · {counts(initial.redemptionCount)} redemption records</p><p>Last saved: {couponTimestamp(initial.updatedAt)} (Asia/Karachi)</p>{initial.redemptions.length ? <ul className="coupon-redemptions">{initial.redemptions.map(row => <li key={row.id}><time dateTime={row.created_at} title={row.created_at}>{couponTimestamp(row.created_at)}</time><span>{couponMoney(Number(row.discount_amount))}</span></li>)}</ul> : <p>No recorded redemptions.</p>}<small className="coupon-help">Latest 20 redemption records shown. Usage is read-only.</small></section>}
        </section>
        <section className="coupon-tab-panel" role="tabpanel" id="coupon-panel-status" aria-labelledby="coupon-tab-status" hidden={tab !== 'status'} data-coupon-tab="status">
          <h3>Status & Summary</h3><div className="coupon-activation"><div><strong>Configured activation: {config.status}</strong><p className="coupon-help">Inactive coupons cannot be redeemed. Active coupons must also satisfy dates, usage limits and checkout eligibility.</p></div><button className="coupon-switch" type="button" role="switch" aria-label="Coupon active" aria-checked={config.status === 'Active'} disabled={disabled} onClick={() => set('status', config.status === 'Active' ? 'Inactive' : 'Active')}><span/></button></div>
          <dl className="coupon-definition"><div><dt>Coupon code / type</dt><dd>{code || 'Unsaved'} · {type}</dd></div><div><dt>Description</dt><dd>{config.description || 'None'}</dd></div><div><dt>Discount</dt><dd>{discountLabel(type, config.discountValue)}</dd></div><div><dt>Minimum order amount</dt><dd>{config.minimumOrderAmount ? couponMoney(config.minimumOrderAmount) : 'None'}</dd></div><div><dt>Maximum discount</dt><dd>{config.maxDiscountAmount == null ? 'None' : couponMoney(config.maxDiscountAmount)}</dd></div><div><dt>Total / per-customer limits</dt><dd>{config.usageLimit || 'Unlimited'} / {config.perCustomerUsageLimit || 'Unlimited'}</dd></div><div><dt>Start / end date (inclusive)</dt><dd>{config.startDate ? couponDate(config.startDate) : 'No start date'} / {config.endDate ? couponDate(config.endDate) : 'No end date'}</dd></div><div><dt>Configured activation</dt><dd><AdminStatusBadge value={config.status}/></dd></div></dl>
          <div className="coupon-policy"><h4>Applicable discount rules</h4><p>{!initial || initial.pricingPolicy === 'GLOBAL_PERCENTAGE_V1' ? 'The percentage is calculated on regular merchandise prices. The optional cap applies once to the total discount. Checkout compares the coupon-adjusted merchandise total with the active-sale merchandise total and selects the lower; ties retain sale pricing. Shipping is separate.' : 'This legacy coupon retains its original calculation policy and saved product/category restrictions. Checkout determines eligible amounts and shipping behavior.'}</p><p>Changing activation does not change dates or override purchasing restrictions. This summary is configuration information, not a promise of redemption eligibility.</p></div>
        </section>
      </div>
      <footer className="coupon-modal-footer"><p className="coupon-help">{readOnly ? 'Read-only view · no changes can be saved.' : initial ? 'Code, type, existing restrictions and revision protection are preserved.' : 'Unsaved · defaults to Inactive.'}</p><div className="coupon-footer-actions"><button className="admin-button-secondary coupon-button" type="button" disabled={saving} onClick={close}>{readOnly ? 'Close' : 'Cancel'}</button>{!readOnly && <button type="submit" className="admin-button-primary coupon-button" disabled={saving || uncertain}><Save size={16} aria-hidden="true"/>{saving ? 'Saving…' : initial ? 'Save Changes' : 'Create Coupon'}</button>}</div></footer>
    </form>
  </div></div>
}
