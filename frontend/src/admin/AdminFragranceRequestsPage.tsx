import { Eye, RefreshCw, Search, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminFragranceRequestsApi as api, type FragranceRequestPage, type FragranceRequestRow, type FragranceRequestStatistics } from '../services/fragranceRequestsApi'
import { useAdminAuth } from './AdminAuthProvider'
import { useDialogFocus } from '../hooks/useDialogFocus'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination } from './AdminUi'
import './AdminFragranceRequests.css'

const initialFilters = { page: 1, pageSize: 20, search: '', productType: '' }
const date = (value: string) => new Date(value).toLocaleString('en-PK', { timeZone: 'Asia/Karachi', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
export function AdminFragranceRequestsPage() {
  const { can, identity, refreshSession } = useAdminAuth(), allowed = can('contact_messages.manage')
  const [filters, setFilters] = useState(initialFilters), [search, setSearch] = useState(''), [refresh, setRefresh] = useState(0)
  const [data, setData] = useState<FragranceRequestPage | null>(null), [stats, setStats] = useState<FragranceRequestStatistics | null>(null)
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [denied, setDenied] = useState(false)
  const [selected, setSelected] = useState<string | null>(null), [detail, setDetail] = useState<FragranceRequestRow | null>(null), [detailError, setDetailError] = useState('')
  const dialog = useRef<HTMLDivElement>(null)
  useDialogFocus(Boolean(selected), dialog, () => setSelected(null))
  useEffect(() => { setData(null); setStats(null); setSelected(null); setDetail(null); setDenied(false) }, [identity?.id])
  const key = JSON.stringify(filters)
  useEffect(() => {
    if (!allowed || denied) return
    const controller = new AbortController()
    setLoading(true); setError('')
    void Promise.all([api.list(JSON.parse(key), controller.signal), api.statistics(controller.signal)]).then(([listed, counted]) => {
      if (controller.signal.aborted) return
      setData(listed); setStats(counted)
    }).catch(cause => {
      if (controller.signal.aborted) return
      if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) { setDenied(true); setData(null); setStats(null); setSelected(null); setDetail(null); void refreshSession().catch(() => {}) }
      setError(cause instanceof Error ? cause.message : 'Fragrance requests could not be loaded.')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [allowed, denied, identity?.id, key, refresh, refreshSession])
  useEffect(() => {
    setDetail(null); setDetailError('')
    if (!selected || !allowed || denied) return
    const controller = new AbortController()
    void api.get(selected, controller.signal).then(value => { if (!controller.signal.aborted) setDetail(value) }).catch(cause => {
      if (controller.signal.aborted) return
      if (cause instanceof AdminAuthError && [401, 403].includes(cause.status)) { setDenied(true); setData(null); setStats(null); setDetail(null); setSelected(null); void refreshSession().catch(() => {}) }
      setDetailError(cause instanceof Error ? cause.message : 'Request details could not be loaded.')
    })
    return () => controller.abort()
  }, [selected, allowed, denied, identity?.id, refreshSession])
  if (!allowed || denied) return <AdminEmptyState title="Access unavailable" detail="Sign in with permission to view customer engagement messages."/>
  const filtered = Boolean(filters.search || filters.productType)
  return <div className="rf-fragrance-requests space-y-5">
    <AdminPageHeader eyebrow="Customer engagement" title="Fragrance Requests" description="Read completed fragrance suggestions and demand by requested format. Counts represent submissions, not verified unique customers." actions={<button className="admin-button-secondary" type="button" disabled={loading} onClick={() => setRefresh(v => v + 1)}><RefreshCw size={16} aria-hidden="true"/>Refresh</button>}/>
    <div className="grid gap-3 sm:grid-cols-3">{[['Total submitted requests', stats?.total], ['Perfume requests', stats?.perfume], ['Attar requests', stats?.attar]].map(([label, value]) => <div className="admin-panel p-5" key={label}><p className="text-xs font-semibold uppercase tracking-wide text-[#6d625a]">{label}</p><p className="mt-2 text-3xl font-semibold text-[#751631]">{value ?? '—'}</p></div>)}</div>
    {error && <AdminErrorState message={error} retry={() => setRefresh(v => v + 1)}/>}
    <form className="admin-panel flex flex-wrap items-end gap-3 p-4" onSubmit={event => { event.preventDefault(); setFilters(v => ({ ...v, page: 1, search: search.trim() })) }}>
      <label className="admin-field min-w-0 flex-1">Search requests<span className="flex items-center gap-2"><Search size={16} aria-hidden="true"/><input type="search" maxLength={120} placeholder="Fragrance, brand or customer name" value={search} onChange={event => setSearch(event.target.value)}/></span></label>
      <label className="admin-field">Product type<select value={filters.productType} onChange={event => setFilters(v => ({ ...v, page: 1, productType: event.target.value }))}><option value="">All product types</option><option>Perfume</option><option>Attar</option></select></label>
      <label className="admin-field">Per page<select value={filters.pageSize} onChange={event => setFilters(v => ({ ...v, page: 1, pageSize: Number(event.target.value) }))}><option>20</option><option>50</option></select></label>
      <button type="submit" className="admin-button-primary">Search</button><button type="button" className="admin-button-secondary" onClick={() => { setSearch(''); setFilters(initialFilters) }}>Reset Filters</button>
    </form>
    {!data && loading && <p role="status" className="admin-state">Loading fragrance requests…</p>}
    {data && !data.items.length ? <AdminEmptyState title={filtered ? 'No matching requests' : 'No fragrance requests yet'} detail={filtered ? 'Adjust or reset the filters.' : 'Completed customer requests will appear here.'}/> : data && <div className="admin-panel rf-request-table"><table className="admin-table"><thead><tr>{['Request ID', 'Fragrance', 'Brand', 'Product type', 'Customer', 'Submitted (PKT)', 'Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{data.items.map(row => <tr key={row.id}><td className="break-all text-xs">{row.id}</td><td>{row.fragranceName}</td><td>{row.brandName}</td><td>{row.productType}</td><td>{row.customerName}</td><td>{date(row.createdAt)}</td><td><button type="button" className="admin-button-secondary" onClick={() => setSelected(row.id)}><Eye size={15} aria-hidden="true"/>View Details</button></td></tr>)}</tbody></table></div>}
    {data && <AdminPagination total={data.total} noun="submissions" page={data.page} pages={Math.ceil(data.total / data.pageSize)} disabled={loading} previous={() => setFilters(v => ({ ...v, page: v.page - 1 }))} next={() => setFilters(v => ({ ...v, page: v.page + 1 }))}/>}
    {stats && <div className="grid items-start gap-4 xl:grid-cols-2">{(['fragrances', 'brands'] as const).map(kind => <section key={kind} className="admin-panel p-4"><h2 className="font-serif text-2xl text-[#751631]">{kind === 'fragrances' ? 'Most requested fragrances' : 'Most requested brands'}</h2><p className="mb-3 mt-1 text-xs text-[#6d625a]">Top 20 · all completed submissions · capitalization and spacing normalized; editions stay separate.</p>{stats[kind].length ? <div className="rf-request-table"><table className="admin-table"><thead><tr><th>{kind === 'fragrances' ? 'Fragrance / brand' : 'Brand'}</th><th className="text-right">Perfume</th><th className="text-right">Attar</th><th className="text-right">Total</th></tr></thead><tbody>{stats[kind].map((row, i) => <tr key={i}><td>{row.fragrance && <strong className="block">{row.fragrance}</strong>}{row.brand}</td><td className="text-right">{row.perfume}</td><td className="text-right">{row.attar}</td><td className="text-right">{row.total}</td></tr>)}</tbody></table></div> : <p className="text-sm text-[#6d625a]">No demand data yet.</p>}</section>)}</div>}
    {selected && createPortal(<div className="rf-admin rf-request-overlay"><div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="fragrance-request-detail-heading" className="rf-request-dialog"><header><h2 id="fragrance-request-detail-heading">Fragrance Request</h2><button className="admin-button-secondary" type="button" onClick={() => setSelected(null)} aria-label="Close request details"><X size={18}/></button></header><div className="rf-request-detail-body">{detailError && <AdminErrorState message={detailError}/>} {!detail && !detailError && <p role="status">Loading request details…</p>}{detail && <dl>{[['Request ID', detail.id], ['Customer name', detail.customerName], ['Email address', detail.email], ['WhatsApp number', detail.whatsapp || 'Not provided'], ['Original fragrance', detail.fragranceName], ['Original brand', detail.brandName], ['Product type', detail.productType], ['Submitted (Asia/Karachi)', date(detail.createdAt)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}</div><footer><button className="admin-button-secondary" type="button" onClick={() => setSelected(null)}>Close</button></footer></div></div>, document.body)}
  </div>
}
