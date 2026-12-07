import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminOrdersApi } from '../services/adminOrdersApi'
import { useAdminAuth } from './AdminAuthProvider'
import type { AdminOrderListResponse } from '../types/adminOrders'
import { formatCurrency } from '../utils/format'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'

export function AdminOrdersPage() {
  const { can } = useAdminAuth(), allowed = can('orders.read')
  const [page, setPage] = useState(1), [search, setSearch] = useState(''), [status, setStatus] = useState('All')
  const [paymentStatus, setPaymentStatus] = useState('All'), [paymentMethod, setPaymentMethod] = useState('All')
  const [data, setData] = useState<AdminOrderListResponse | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(false)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!allowed) return
    let active = true
    setLoading(true); setError('')
    const timer = window.setTimeout(() => {
      adminOrdersApi.list({ page, pageSize: 25, search, status, paymentStatus, paymentMethod })
        .then(result => { if (active) setData(result) })
        .catch(reason => { if (active) { setData(null); setError(reason instanceof Error ? reason.message : 'Unable to load orders.') } })
        .finally(() => { if (active) setLoading(false) })
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [allowed, page, search, status, paymentStatus, paymentMethod, revision])

  if (!allowed) return <p role="alert">You do not have permission to read orders.</p>
  const filter = (setter: (value: string) => void) => (value: string) => { setter(value); setPage(1) }
  return <section className="space-y-5">
    <AdminPageHeader eyebrow="Sales / Fulfillment" title="Orders" description="Review order status, payment state and delivery progress." />
    <div className="admin-panel grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
      <label className="admin-field">Search orders<input className="w-full" value={search} onChange={event => filter(setSearch)(event.target.value)} maxLength={120} placeholder="Order, customer, email or phone" /></label>
      <Filter label="Order status" value={status} options={['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned', 'Refunded']} change={filter(setStatus)} />
      <Filter label="Payment status" value={paymentStatus} options={['Unpaid', 'Pending', 'Paid', 'Failed', 'Refunded']} change={filter(setPaymentStatus)} />
      <Filter label="Payment method" value={paymentMethod} options={['Cash on Delivery', 'Bank Transfer']} change={filter(setPaymentMethod)} />
    </div>
    {error && <AdminErrorState message={error} retry={() => setRevision(value => value + 1)} />}
    {loading && <div className="admin-state" role="status">Loading orders...</div>}
    {!loading && data && <>
      {data.items.length === 0 ? <AdminEmptyState title="No orders matched" detail="Adjust the search or filters to see more orders." /> : <div className="admin-panel overflow-x-auto">
        <table className="min-w-[1050px] text-left text-sm">
          <thead><tr>{['Order / date', 'Customer', 'Destination', 'Payment', 'Status', 'Ordered line units', 'Total', 'Fulfillment'].map(title => <th key={title}>{title}</th>)}</tr></thead>
          <tbody>{data.items.map(order => <tr key={order.id}>
            <td><Link className="font-bold text-[#751631] underline-offset-2 hover:underline" to={`/admin/orders/${order.id}`}>{order.orderNumber}</Link><p className="mt-1 whitespace-nowrap text-xs text-[#746b64]">{new Date(order.createdAt).toLocaleString()}</p>{order.checkoutVersion === 2 && <small className="text-[#746b64]">V2 snapshot order</small>}{order.fulfillmentSupported === false && <p className="text-xs text-[#912f43]">Fulfillment unsupported</p>}</td>
            <td><span className="font-semibold">{order.customerName}</span><p className="text-xs text-[#746b64]">{order.phone}</p><p className="text-xs text-[#746b64]">{order.email}</p></td>
            <td>{order.city}, {order.province}</td>
            <td><span className="whitespace-nowrap">{order.paymentMethod}</span><p className="mt-1"><AdminStatusBadge value={order.paymentStatus} /></p></td>
            <td><AdminStatusBadge value={order.status} /></td>
            <td className="tabular-nums">{order.purchasedQuantity} ordered units <span className="text-[#746b64]">/ {order.lineCount} lines</span></td>
            <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatCurrency(order.total)} {order.currency}</td>
            <td><span>{order.courier || 'Not assigned'}</span><p className="text-xs text-[#746b64]">{order.trackingNumber}</p></td>
          </tr>)}</tbody>
        </table>
      </div>}
      <AdminPagination page={page} pages={data.totalPages} total={data.total} noun="orders" previous={() => setPage(value => value - 1)} next={() => setPage(value => value + 1)} />
    </>}
  </section>
}

function Filter({ label, value, options, change }: { label: string; value: string; options: string[]; change: (value: string) => void }) {
  return <label className="admin-field">{label}<select aria-label={label} value={value} onChange={event => change(event.target.value)}>{['All', ...options].map(option => <option key={option}>{option}</option>)}</select></label>
}
