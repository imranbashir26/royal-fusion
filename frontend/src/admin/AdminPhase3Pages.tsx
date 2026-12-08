import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminCustomersApi, type Filters, type Page, type Customer, type CustomerDetail, type CustomerOrder } from '../services/adminPhase3Api'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminEmptyState, AdminPageHeader, AdminStatusBadge } from './AdminUi'

function useAccess(permission: string) {
  const { can, refreshSession } = useAdminAuth(), allowed = can(permission)
  const [error, setError] = useState(''), [denied, setDenied] = useState(false)
  const fail = useCallback((reason: unknown) => {
    if (reason instanceof AdminAuthError && reason.status === 401) {
      setDenied(true); setError('Session expired. Please sign in again.'); void refreshSession().catch(() => {})
    } else if (reason instanceof AdminAuthError && reason.status === 403) {
      setDenied(true); setError('You do not have permission to access this module.')
    } else setError(reason instanceof AdminAuthError && reason.status === 409 ? 'This record changed or already exists. Reload before saving again.' : 'This request could not be completed. Please check your information and try again.')
  }, [refreshSession])
  return { allowed: allowed && !denied, error, setError, fail, can }
}
function useList<T>(load: (f: Filters) => Promise<Page<T>>, allowed: boolean, fail: (reason: unknown) => void) {
  const [filters, setFilters] = useState<Filters>({ page: 1, pageSize: 20 }), [draft, setDraft] = useState('')
  const [data, setData] = useState<Page<T> | null>(null), [loading, setLoading] = useState(true), [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!allowed) return
    let active = true
    setLoading(true); setData(null)
    load(filters).then(result => { if (active) setData(result) }).catch(reason => { if (active) fail(reason) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [load, allowed, filters, revision, fail])
  return { data, loading, filters, setFilters, draft, setDraft, reload: () => setRevision(value => value + 1) }
}
type ListControls = { loading: boolean; filters: Filters; setFilters: (f: Filters) => void; draft: string; setDraft: (v: string) => void; data: { total: number } | null }
function Controls({ list }: { list: ListControls }) {
  return <><form className="admin-toolbar" onSubmit={event => { event.preventDefault(); list.setFilters({ ...list.filters, page: 1, search: list.draft }) }}>
    <label className="admin-field min-w-[230px] flex-1">Search<input maxLength={80} value={list.draft} onChange={event => list.setDraft(event.target.value)} /></label><Button className="self-end" type="submit">Search</Button>
  </form><div className="admin-pager"><span>{list.data?.total ?? 0} records · Page {list.filters.page}</span><div className="flex gap-2">
    <Button variant="outline" disabled={list.loading || list.filters.page === 1} onClick={() => list.setFilters({ ...list.filters, page: list.filters.page - 1 })}>Previous</Button>
    <Button variant="outline" disabled={list.loading || !list.data || list.filters.page * list.filters.pageSize >= list.data.total} onClick={() => list.setFilters({ ...list.filters, page: list.filters.page + 1 })}>Next</Button></div></div></>
}
const box = 'rounded-lg border border-champagne/30 bg-ivory p-5'
function ErrorMessage({ error }: { error: string }) { return error ? <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-red-800">{error}</p> : null }
function PermissionDenied() { return <p role="alert">You do not have permission to access this module.</p> }

export function AdminCustomersPage() {
  const access = useAccess('customers.read'), list = useList<Customer>(adminCustomersApi.list, access.allowed, access.fail)
  const [id, setId] = useState<string | null>(null), [detail, setDetail] = useState<CustomerDetail | null>(null)
  const [orders, setOrders] = useState<Page<CustomerOrder> | null>(null), [orderPage, setOrderPage] = useState(1), [detailLoading, setDetailLoading] = useState(false)
  const ordersAllowed = access.can('orders.read')
  const { allowed, fail } = access
  useEffect(() => {
    setDetail(null); setOrders(null)
    if (!id || !allowed) return
    let active = true
    setDetailLoading(true)
    adminCustomersApi.detail(id).then(data => { if (active) setDetail(data) }).catch(reason => { if (active) fail(reason) }).finally(() => { if (active) setDetailLoading(false) })
    return () => { active = false }
  }, [id, allowed, fail])
  useEffect(() => {
    if (!id || !allowed || !ordersAllowed) return
    let active = true
    setOrders(null)
    adminCustomersApi.orders(id, orderPage).then(data => { if (active) setOrders(data) }).catch(reason => { if (active) fail(reason) })
    return () => { active = false }
  }, [id, orderPage, allowed, ordersAllowed, fail])
  if (!access.allowed) return <PermissionDenied />
  return <section className="space-y-5"><AdminPageHeader title="Customers" eyebrow="Customer database" description="Read customer profiles, addresses and linked order summaries." /><ErrorMessage error={access.error} />
    <Controls list={list} />{list.loading ? <p className="admin-state" role="status">Loading customers…</p> : list.data?.items.length ? <div className="admin-panel overflow-x-auto"><table className="min-w-[600px] text-left"><thead><tr><th>Customer</th><th>Phone</th><th>Status</th><th className="text-right">Action</th></tr></thead><tbody>{list.data.items.map(item => <tr key={item.id}><td><span className="font-semibold text-burgundy">{item.name || 'Unnamed customer'}</span><span className="block break-all text-xs text-[#746b64]">{item.email}</span></td><td>{item.phone}</td><td><AdminStatusBadge value={item.status} /></td><td className="text-right"><Button variant="outline" onClick={() => { setId(item.id); setOrderPage(1) }}>View customer {item.name || item.id}</Button></td></tr>)}</tbody></table></div> : <AdminEmptyState title="No customers match this search." detail="Try another name, email or phone number." />}
    {access.error && <Button onClick={() => { access.setError(''); list.reload() }} variant="outline">Retry loading</Button>}
    {id && <section className={box} aria-label="Customer details">{detailLoading ? <p role="status">Loading customer…</p> : detail && <><h2 className="font-serif text-2xl">{detail.name}</h2><p>{detail.email} · {detail.phone} · {detail.status}</p><h3 className="mt-4 font-semibold">Addresses</h3>{detail.addresses.length ? detail.addresses.map(address => <p key={address.id}>{address.label}{address.is_default ? ' (default)' : ''} · {address.recipient_name} · {address.phone} · {address.address_line_1} {address.address_line_2}, {address.city}, {address.province} {address.postal_code} · {address.country_code}</p>) : <p>No saved addresses.</p>}{detail.addressesTruncated && <p>Only the first 50 addresses are shown.</p>}</>}
      {ordersAllowed && <div className="mt-4"><h3 className="font-semibold">Order history</h3>{!orders ? <p role="status">Loading order history…</p> : !orders.items.length ? <p>No linked orders.</p> : orders.items.map(order => <p key={order.id}><Link className="underline" to={`/admin/orders/${order.id}`}>{order.orderNumber}</Link> · {order.status} · {order.paymentStatus} · {order.currency} {order.total}</p>)}<div className="mt-3 flex gap-3"><Button variant="outline" disabled={!orders || orderPage <= 1} onClick={() => setOrderPage(v => v - 1)}>Previous orders</Button><Button variant="outline" disabled={!orders || orderPage * 10 >= orders.total} onClick={() => setOrderPage(v => v + 1)}>Next orders</Button></div></div>}
      <Button className="mt-4" variant="outline" onClick={() => setId(null)}>Close customer</Button></section>}
  </section>
}
export { AdminCouponsPage } from './AdminCouponsPage'
export { AdminSeoSettingsPage } from './AdminSeoSettingsPage'
