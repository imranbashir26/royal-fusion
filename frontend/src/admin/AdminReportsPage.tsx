import { ArrowDownToLine, ArrowLeft, ArrowRight, Box, Clock3, RefreshCw, ShoppingBag, TrendingUp } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { adminReportsApi, type AdminReport, type ReportPeriod } from '../services/adminReportsApi'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminDashboardTrend } from './AdminDashboardTrend'
import { AdminStatusBadge } from './AdminUi'
import { AdminReportsWorkspace } from './AdminReportsWorkspace'

const money = (value: number) => new Intl.NumberFormat('en-PK', { style: 'currency', currency: 'PKR', maximumFractionDigits: 2 }).format(value)
const integer = (value: number) => new Intl.NumberFormat('en-PK').format(value)
const orderLabel = (count: number) => count === 1 ? 'order' : 'orders'
const dateTime = (value: string) => new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' }).format(new Date(value))
const surface = 'rounded-lg border border-[#e7dfd4] bg-white shadow-[0_1px_2px_rgba(41,37,36,0.03)]'
const muted = 'text-[#746b64]'
const productTypeLabels: Record<string, string> = { normal_variant: 'Product', fixed_pack: 'Curated tester pack', configurable_pack: 'Custom tester pack' }
const productTypeLabel = (kind: string) => (productTypeLabels[kind]
  ?? kind.replaceAll('_', ' ').replace(/^./, character => character.toUpperCase()))

function csvCell(value: string | number) {
  const raw = String(value)
  const safe = /^[\s]*[=+@-]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}
function exportCsv(report: AdminReport) {
  const lines: (string | number)[][] = [
    ['Royal Fusion report', report.period.from, report.period.to, report.period.timeZone],
    ['Metric', 'Value'], ['Orders', report.selected.orders], ['Active orders', report.selected.activeOrders],
    ['Order value (PKR)', report.selected.orderValue], ['Paid order value (PKR)', report.selected.paidOrderValue],
    ['Discounts (PKR)', report.selected.discounts], ['Cancelled orders', report.selected.cancelled], ['Returned / refunded orders', report.selected.returned],
    [], ['Sales trend'], ['Period', 'Orders', 'Order value (PKR)'],
    ...report.selected.trend.map(row => [row.from, row.orders, row.orderValue]),
    [], ['Payment methods'], ['Method', 'Orders', 'Order value (PKR)', 'Paid orders', 'Paid order value (PKR)'],
    ...report.selected.paymentMethods.map(row => [row.method, row.orders, row.orderValue, row.paidOrders, row.paidOrderValue]),
    [], ['Top products and packs'], ['Name', 'Kind', 'Units', 'Order value (PKR)'],
    ...report.topProducts.map(row => [row.name, row.kind, row.units, row.orderValue]),
    [], ['Coupons'], ['Code', 'Orders', 'Discount (PKR)'],
    ...report.selected.coupons.map(row => [row.code, row.orders, row.discount]),
  ]
  const blob = new Blob([lines.map(row => row.map(csvCell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `royal-fusion-report-${report.period.from}-${report.period.to}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function AdminReportsPage() { return <AdminReportsWorkspace /> }

export function AdminReportingView({ mode }: { mode: 'dashboard' | 'reports' }) {
  const dashboard = mode === 'dashboard'
  const { can } = useAdminAuth()
  const allowed = can('orders.read')
  const [period, setPeriod] = useState<ReportPeriod>('monthly')
  const [offset, setOffset] = useState(0)
  const [draftFrom, setDraftFrom] = useState('')
  const [draftTo, setDraftTo] = useState('')
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null)
  const [report, setReport] = useState<AdminReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (!allowed || (period === 'custom' && !custom)) return
    const controller = new AbortController()
    setLoading(true); setError(''); setReport(null)
    adminReportsApi.get({ period, offset, ...(period === 'custom' ? custom ?? {} : {}) }, controller.signal)
      .then(setReport)
      .catch(failure => { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Reporting data unavailable.') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [allowed, period, offset, custom, revision])

  if (!allowed) return <div className={`${surface} p-8`} role="alert">Operational reporting requires permission to read orders.</div>

  const selected = report?.selected
  const setKind = (kind: ReportPeriod) => { setPeriod(kind); setOffset(0); if (kind === 'custom') setCustom(null) }
  const applyCustom = (event: FormEvent) => {
    event.preventDefault()
    if (draftFrom && draftTo && draftFrom <= draftTo) setCustom({ from: draftFrom, to: draftTo })
  }
  return <div className={`mx-auto max-w-[1600px] space-y-5 text-[#292524]${dashboard ? ' admin-dashboard' : ''}`}>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#9d7937]">Royal Fusion / {mode === 'dashboard' ? 'Overview' : 'Reports'}</p>
        <h2 className="mt-1 font-serif text-4xl font-semibold leading-tight text-[#751631] md:text-5xl">{mode === 'dashboard' ? 'Dashboard' : 'Reports & Analytics'}</h2>
        <p className={`mt-1 text-sm ${muted}`}>{mode === 'dashboard' ? 'A clear view of orders, stock and sales activity.' : 'Explore the recorded orders and inventory behind each figure.'}</p>
      </div>
      {report && mode === 'reports' && <button className="inline-flex items-center gap-2 rounded-md border border-[#751631] px-3 py-2 text-sm font-semibold text-[#751631] hover:bg-[#f7f3ec] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#751631]" onClick={() => exportCsv(report)} type="button"><ArrowDownToLine size={16} /> Export CSV</button>}
    </div>

    <section className={`${surface} flex flex-wrap items-end gap-3 p-4`} aria-label="Reporting period">
      <div className="flex flex-wrap gap-1 rounded-md bg-[#f7f3ec] p-1" role="group" aria-label="Period">
        {(['weekly', 'monthly', 'yearly', 'custom'] as const).map(kind => <button key={kind} type="button" aria-pressed={period === kind} onClick={() => setKind(kind)} className={`rounded px-3 py-2 text-sm font-semibold capitalize focus-visible:outline-2 focus-visible:outline-[#751631] ${period === kind ? 'bg-[#751631] text-white' : 'text-[#5e5049] hover:bg-white'}`}>{kind}</button>)}
      </div>
      {period !== 'custom' && <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous period" className="rounded p-2 hover:bg-[#f7f3ec] focus-visible:outline-2 focus-visible:outline-[#751631]" onClick={() => setOffset(value => Math.max(-120, value - 1))}><ArrowLeft size={17} /></button>
        <span className="min-w-24 text-center text-xs font-semibold text-[#5e5049]">{offset === 0 ? 'Current period' : `${Math.abs(offset)} period${offset === -1 ? '' : 's'} ago`}</span>
        <button type="button" aria-label="Next period" className="rounded p-2 hover:bg-[#f7f3ec] focus-visible:outline-2 focus-visible:outline-[#751631] disabled:opacity-30" disabled={offset === 0} onClick={() => setOffset(value => Math.min(0, value + 1))}><ArrowRight size={17} /></button>
      </div>}
      {period === 'custom' && <form onSubmit={applyCustom} className="flex flex-wrap items-end gap-2 text-xs">
        <label className="font-semibold">From<input className="mt-1 block rounded border border-[#cfc2b2] px-2 py-2" type="date" required value={draftFrom} onChange={event => setDraftFrom(event.target.value)} /></label>
        <label className="font-semibold">To<input className="mt-1 block rounded border border-[#cfc2b2] px-2 py-2" type="date" min={draftFrom} required value={draftTo} onChange={event => setDraftTo(event.target.value)} /></label>
        <button className="rounded bg-[#751631] px-3 py-2 text-sm font-semibold text-white" type="submit">Apply range</button>
      </form>}
      {report && <p className="ml-auto text-xs text-[#746b64]">{report.period.from} – {report.period.to} · {report.period.timeZone}</p>}
    </section>

    {period === 'custom' && !custom && <div className={`${surface} p-8 text-sm ${muted}`}>Select a date range to load a report.</div>}
    {loading && <div className={`${surface} flex items-center gap-3 p-8 text-sm ${muted}`} role="status"><RefreshCw className="animate-spin" size={18} /> Loading authorized reporting data…</div>}
    {error && <div className={`${surface} flex flex-wrap items-center gap-3 border-[#d8a2a7] p-5 text-sm`} role="alert"><span>{error}</span><button className="rounded border border-[#751631] px-3 py-1.5 font-semibold text-[#751631]" type="button" onClick={() => setRevision(value => value + 1)}>Retry</button></div>}

    {report && selected && <>
      <section className={`grid gap-3 sm:grid-cols-2 xl:grid-cols-4${dashboard ? ' admin-dashboard__metrics' : ''}`} aria-label="Operational metrics">
        <Metric icon={ShoppingBag} title="Total orders" value={integer(report.totals.totalOrders)} detail="All recorded orders" />
        <Metric icon={TrendingUp} title="Order value" value={money(selected.orderValue)} detail="Selected period · excludes cancellations and returns" />
        <Metric icon={Clock3} title="Pending orders" value={integer(report.totals.pendingOrders)} detail="Current backlog · all time" />
        <Metric icon={Box} title="Low-stock variants" value={report.inventory ? integer(report.inventory.count) : '—'} detail={report.inventory ? 'Active physical variants with 5 or fewer units' : report.inventoryError ? 'Inventory snapshot unavailable' : 'Product permission required'} />
      </section>

      <section className={`grid gap-3 lg:grid-cols-3${dashboard ? ' admin-dashboard__calendar' : ''}`} aria-label="Calendar summaries">
        {(['weekly', 'monthly', 'yearly'] as const).map(kind => { const value = report.summaries[kind]; return <div key={kind} className={`${surface} p-4`}><p className="text-xs font-bold uppercase tracking-widest text-[#8b7561]">{kind} order value</p>{value ? <><p className="mt-2 text-2xl font-semibold tabular-nums text-[#751631]">{money(value.orderValue)}</p><p className={`mt-1 text-xs ${muted}`}>{integer(value.orders)} {orderLabel(value.orders)} · current calendar {kind === 'weekly' ? 'week' : kind === 'monthly' ? 'month' : 'year'}</p></> : <p className="mt-2 text-xs" role="status">{kind} summary unavailable: {report.summaryErrors[kind] === 'REPORT_LIMIT_EXCEEDED' ? '10,000-record safety limit exceeded.' : 'Retry reporting.'}</p>}</div> })}
      </section>

      <ReportingCardsLayout dashboard={dashboard} salesTrend={
        <Section title="Sales trend" detail="Order value by calendar period · PKR">
          {dashboard ? <AdminDashboardTrend rows={selected.trend} /> : selected.orders === 0 ? <Empty text="No orders in this period." /> : <Trend rows={selected.trend} />}
        </Section>
      } paymentMethods={
        <Section title="Payment methods" detail="Order share; paid status shown separately">
          {selected.paymentMethods.length === 0 ? <Empty text="No payment methods in this period." /> : dashboard ? <div className="admin-dashboard__payments">{selected.paymentMethods.map(item => <div className="admin-dashboard__payment" key={item.method}>
            <div className="admin-dashboard__payment-heading"><strong>{item.method}</strong><span>{integer(item.orders)} {orderLabel(item.orders)}</span></div>
            <div className="admin-dashboard__payment-share" aria-hidden="true"><span style={{ width: `${selected.orders ? item.orders / selected.orders * 100 : 0}%` }} /></div>
            <dl><div><dt>Order value</dt><dd>{money(item.orderValue)}</dd></div><div><dt>Amount marked paid</dt><dd>{money(item.paidOrderValue)}</dd></div></dl>
            <p className="admin-dashboard__payment-note">{integer(item.paidOrders)} {orderLabel(item.paidOrders)} marked paid. Payment status is not reconciled cash receipts.</p>
          </div>)}</div> : <div className="space-y-4">{selected.paymentMethods.map(item => <div key={item.method}>
            <div className="flex justify-between gap-3 text-sm"><strong>{item.method}</strong><span className="tabular-nums">{item.orders} {orderLabel(item.orders)}</span></div>
            <div className="mt-1 h-1.5 rounded-full bg-[#eee7de]"><div className="h-full rounded-full bg-[#751631]" style={{ width: `${selected.orders ? item.orders / selected.orders * 100 : 0}%` }} /></div>
            <p className={`mt-1 text-xs ${muted}`}>{money(item.orderValue)} order value · {money(item.paidOrderValue)} marked paid</p>
          </div>)}</div>}
        </Section>
      } recentOrders={
        <Section title="Recent orders" detail="From the selected period" action={<Link className="text-xs font-bold text-[#751631] hover:underline" to="/admin/orders">All orders</Link>}>
          {report.recentOrders.length === 0 ? <Empty text="No orders in this period." /> : dashboard ? <div className="admin-dashboard__table-scroll" role="region" aria-label="Recent orders" tabIndex={0}><table className="admin-dashboard__orders-table"><thead><tr><th scope="col">Order / Customer</th><th scope="col">Date</th><th scope="col">Status</th><th scope="col" className="admin-dashboard__numeric">Amount</th></tr></thead><tbody>{report.recentOrders.map(order => <tr key={order.id}>
            <td><Link className="font-semibold text-[#751631] hover:underline" to={`/admin/orders/${order.id}`}>{order.orderNumber}</Link><p className="mt-1 text-xs text-[#746b64]">{order.customer}</p></td>
            <td className="admin-dashboard__order-date">{dateTime(order.createdAt)}</td><td><div className="admin-dashboard__order-status"><AdminStatusBadge value={order.status} /><AdminStatusBadge value={order.paymentStatus} /></div></td><td className="admin-dashboard__numeric">{money(order.total)}</td>
          </tr>)}</tbody></table></div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="border-b border-[#e7dfd4] text-xs uppercase tracking-wider text-[#746b64]"><tr><th className="pb-3">Order</th><th className="pb-3">Customer</th><th className="pb-3">Date</th><th className="pb-3">Status</th><th className="pb-3 text-right">Amount</th></tr></thead><tbody>{report.recentOrders.map(order => <tr key={order.id} className="border-b border-[#f0eae2] last:border-0"><td className="py-3 pr-3"><Link className="font-semibold text-[#751631] hover:underline" to={`/admin/orders/${order.id}`}>{order.orderNumber}</Link></td><td className="py-3 pr-3">{order.customer}</td><td className="py-3 pr-3 whitespace-nowrap text-[#746b64]">{dateTime(order.createdAt)}</td><td className="py-3 pr-3"><span className="font-semibold">{order.status}</span><span className="block text-xs text-[#746b64]">{order.paymentStatus}</span></td><td className="py-3 text-right tabular-nums">{money(order.total)}</td></tr>)}</tbody></table></div>}
        </Section>
      } lowStock={
        <Section title="Low-stock alerts" detail="Canonical physical variants · 5 or fewer units" action={report.inventory && <Link className="text-xs font-bold text-[#751631] hover:underline" to="/admin/products">Manage products</Link>}>
          {!report.inventory ? <Empty text={report.inventoryError ? "Inventory snapshot unavailable; no partial inventory is shown." : "Product permission required for inventory alerts."} /> : report.inventory.items.length === 0 ? <Empty text="No low-stock variants." /> : <div className="divide-y divide-[#f0eae2]">{(dashboard ? [...report.inventory.items].sort((a, b) => a.stock - b.stock) : report.inventory.items).slice(0, 8).map(item => <div key={item.id} className={dashboard ? 'admin-dashboard__stock-item' : 'flex items-center justify-between gap-3 py-2 text-sm'}><div className="min-w-0"><Link className="font-semibold text-[#751631] hover:underline" to="/admin/products">{item.product}</Link><small className={dashboard ? undefined : `block truncate text-xs ${muted}`}>{item.variant} · {item.sku}</small></div><span className={`shrink-0 tabular-nums font-bold ${item.stock === 0 ? 'text-[#a73142]' : 'text-[#9d7937]'}`}>{dashboard && item.stock === 0 ? 'Out of stock' : `${integer(item.stock)} left`}</span></div>)}</div>}
        </Section>
      } topProducts={
      <Section title="Top performing products" detail="Purchased line snapshots; tester-pack components are not counted again">
        {report.topProductsError ? <Empty text="Product performance unavailable; no partial totals are shown." /> : report.topProducts.length === 0 ? <Empty text="No product sales in this period." /> : <div className={dashboard ? 'admin-dashboard__table-scroll' : 'overflow-x-auto'}><table className="w-full min-w-[520px] text-left text-sm"><thead className="border-b border-[#e7dfd4] text-xs uppercase tracking-wider text-[#746b64]"><tr><th scope="col" className="pb-3">Product or pack</th><th scope="col" className="pb-3">Type</th><th scope="col" className="pb-3 text-right">Units ordered</th><th scope="col" className="pb-3 text-right">Order value</th></tr></thead><tbody>{report.topProducts.map(item => <tr className="border-b border-[#f0eae2] last:border-0" key={item.key}><td className="py-3 font-semibold">{item.name}</td><td className="py-3 text-[#746b64]">{dashboard ? productTypeLabel(item.kind) : item.kind.replaceAll('_', ' ')}</td><td className="py-3 text-right tabular-nums">{integer(item.units)}</td><td className="py-3 text-right tabular-nums">{money(item.orderValue)}</td></tr>)}</tbody></table></div>}
      </Section>
      } />

      {mode === 'reports' && <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Order & customer activity" detail="Selected calendar period"><dl className="grid grid-cols-2 gap-3 text-sm"><Figure term="Recorded orders" value={integer(selected.orders)} /><Figure term="Active orders" value={integer(selected.activeOrders)} /><Figure term="Registered customers" value={integer(selected.registeredCustomers)} /><Figure term="Guest orders" value={integer(selected.guestOrders)} /><Figure term="Cancelled" value={integer(selected.cancelled)} /><Figure term="Returned / refunded" value={integer(selected.returned)} /><Figure term="Paid order value" value={money(selected.paidOrderValue)} /><Figure term="Discounts" value={money(selected.discounts)} /></dl></Section>
        <Section title="Coupon performance" detail="Discounts recorded on eligible orders">{selected.coupons.length === 0 ? <Empty text="No coupon use in this period." /> : <div className="divide-y divide-[#f0eae2]">{selected.coupons.map(coupon => <div className="flex justify-between gap-3 py-2 text-sm" key={coupon.code}><strong>{coupon.code}</strong><span>{coupon.orders} {orderLabel(coupon.orders)} · {money(coupon.discount)} discount</span></div>)}</div>}</Section>
      </div>}
      <p className={`pb-3 text-xs leading-relaxed text-[#746b64]${dashboard ? ' admin-dashboard__methodology' : ''}`}>{report.basis} Calendar boundaries use {report.period.timeZone}. Growth comparisons are unavailable without a matching prior-period dataset.</p>
    </>}
  </div>
}

function ReportingCardsLayout({ dashboard, salesTrend, paymentMethods, recentOrders, lowStock, topProducts }: {
  dashboard: boolean; salesTrend: ReactNode; paymentMethods: ReactNode; recentOrders: ReactNode; lowStock: ReactNode; topProducts: ReactNode
}) {
  if (dashboard) return <div className="admin-dashboard__columns">
    <div className="admin-dashboard__column">{salesTrend}{recentOrders}{topProducts}</div>
    <div className="admin-dashboard__column">{paymentMethods}{lowStock}</div>
  </div>
  return <>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">{salesTrend}{paymentMethods}</div>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">{recentOrders}{lowStock}</div>
    {topProducts}
  </>
}

function Metric({ icon: Icon, title, value, detail }: { icon: typeof ShoppingBag; title: string; value: string; detail: string }) {
  return <div className={`${surface} report-metric p-4`}><div className="flex items-start justify-between gap-2"><p className="text-xs font-bold uppercase tracking-[0.12em] text-[#746b64]">{title}</p><Icon className="text-[#b28a42]" size={18} aria-hidden="true" /></div><p className="mt-3 text-[clamp(1.4rem,2vw,2rem)] font-semibold leading-none tabular-nums tracking-tight text-[#751631]">{value}</p><p className={`mt-2 text-xs ${muted}`}>{detail}</p></div>
}
function Section({ title, detail, action, children }: { title: string; detail: string; action?: ReactNode; children: ReactNode }) {
  return <section className={`${surface} report-section min-w-0 p-4 md:p-5`}><div className="report-section__header mb-5 flex items-start justify-between gap-3"><div><h3 className="font-serif text-2xl font-semibold leading-tight text-[#751631]">{title}</h3><p className={`text-xs ${muted}`}>{detail}</p></div>{action}</div>{children}</section>
}
function Empty({ text }: { text: string }) { return <p className="report-empty rounded-md bg-[#faf8f4] px-4 py-8 text-center text-sm text-[#746b64]">{text}</p> }
function Figure({ term, value }: { term: string; value: string }) { return <div className="border-b border-[#f0eae2] py-2"><dt className="text-xs text-[#746b64]">{term}</dt><dd className="mt-1 font-semibold tabular-nums text-[#751631]">{value}</dd></div> }
function Trend({ rows }: { rows: AdminReport['selected']['trend'] }) {
  const max = Math.max(1, ...rows.map(row => row.orderValue))
  return <><div className="overflow-x-auto pb-2"><div className="flex h-52 min-w-max items-end gap-1 border-b border-[#d7c8b7] pt-5" role="img" aria-label={`Order value trend for ${rows.length} calendar periods`}>
    {rows.map(row => <div key={row.from} className="flex w-8 flex-col items-center gap-1"><div title={`${row.from}: ${money(row.orderValue)}, ${row.orders} ${orderLabel(row.orders)}`} className="w-5 rounded-t-sm bg-[#751631] hover:bg-[#C39B4B]" style={{ height: `${Math.max(2, row.orderValue / max * 160)}px` }} /><span className="text-[9px] tabular-nums text-[#746b64]">{row.label}</span></div>)}
  </div></div><table className="sr-only"><caption>Sales trend data</caption><thead><tr><th>Period</th><th>Orders</th><th>Order value</th></tr></thead><tbody>{rows.map(row => <tr key={row.from}><td>{row.from}</td><td>{row.orders}</td><td>{money(row.orderValue)}</td></tr>)}</tbody></table></>
}
