import type { AdminReport, InventoryFilters, InventoryPage } from './adminReportsApi'

export type ReportExport = 'overview' | 'orders' | 'products' | 'customers'
type Cell = string | number
export function csvCell(value: Cell) {
  const raw = String(value), safe = /^\s*[=+@-]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replaceAll('"', '""')}"`
}
const serialize = (rows: Cell[][]) => rows.map(row => row.map(csvCell).join(',')).join('\r\n')
export function reportCsv(report: AdminReport, scope: ReportExport) {
  if (scope === 'products' && report.topProductsError) throw new Error('Product performance is incomplete; export is unavailable.')
  const s = report.selected
  const rows: Cell[][] = [
    ['Royal Fusion', scope, report.period.from, report.period.to, report.period.timeZone],
    ['Basis', report.basis], ['Scope', 'Selected-period snapshot; no comparison or reconciled cash receipts'],
  ]
  if (scope === 'overview' || scope === 'orders') rows.push(
    ['Metric', 'Value'], ['Recorded orders', s.orders], ['Eligible orders', s.activeOrders],
    ['All recorded order value (PKR)', s.recordedOrderValue], ['Eligible merchandise subtotal (PKR)', s.merchandiseSubtotal],
    ['Eligible recorded discounts (PKR)', s.discounts], ['Eligible shipping (PKR)', s.shipping],
    ['Eligible final order value (PKR)', s.orderValue], ['Eligible paid order value (PKR)', s.paidOrderValue],
    ['Average eligible order value (PKR)', s.averageOrderValue ?? 'N/A'],
    ['Paid attribution', 'Order creation date, not payment date'],
  )
  if (scope === 'overview') {
    rows.push([], ['Live snapshots at report retrieval'], ['All-time recorded orders', report.totals.totalOrders], ['All-time pending backlog', report.totals.pendingOrders],
      ['Inventory alerts', report.inventory ? report.inventory.count : report.inventoryError || 'Permission required'],
      [], ['Current calendar periods; independent of selected period'], ['Period', 'Recorded orders', 'Eligible order value (PKR)', 'Eligible paid value (PKR)', 'Availability'])
    for (const kind of ['weekly', 'monthly', 'yearly'] as const) { const value = report.summaries[kind]; rows.push(value ? [kind, value.orders, value.orderValue, value.paidOrderValue, 'Complete'] : [kind, 'Unavailable', 'Unavailable', 'Unavailable', report.summaryErrors[kind] || 'Unavailable']) }
  }
  if (scope === 'orders' || scope === 'overview') rows.push([], ['Eligible order-value trend'], ['From inclusive', 'To exclusive', 'Eligible orders', 'Eligible order value (PKR)'], ...s.trend.map(row => [row.from, row.to, row.orders, row.orderValue]))
  if (scope === 'orders') rows.push([], ['Payment methods'], ['Method', 'All recorded orders', 'Eligible orders', 'Eligible order value (PKR)', 'Eligible paid orders', 'Eligible paid order value (PKR)'], ...s.paymentMethods.map(row => [row.method, row.orders, row.eligibleOrders, row.orderValue, row.paidOrders, row.paidOrderValue]),
    [], ['Supported order statuses · all recorded orders'], ['Status', 'Orders'], ...s.statusBreakdown.map(row => [row.status, row.orders]))
  if (scope === 'products') rows.push(['Scope', `Top ${report.topProducts.length} rows; maximum 10. This is not a complete product export.`],
    ['Basis', 'Eligible purchased line snapshots before order-level discount allocation; excludes shipping. Pack parents counted once; component values excluded.'],
    ['Product or pack', 'Type', 'Units ordered', 'Recorded line value (PKR)'], ...report.topProducts.map(row => [row.name, row.kind, row.units, row.orderValue]))
  if (scope === 'customers') rows.push(['Unique registered customers ordering · all recorded orders', s.registeredCustomers], ['Guest orders · not unique people', s.guestOrders],
    [], ['Recorded coupon-associated order discounts · eligible orders only; not redemption-ledger activity'], ['Code', 'Eligible orders', 'Recorded discount (PKR)'], ...s.coupons.map(row => [row.code, row.orders, row.discount]))
  return serialize(rows)
}
export function inventoryCsv(data: InventoryPage, filters: InventoryFilters) {
  if (!data.exported || data.items.length !== data.total) throw new Error('Inventory export is incomplete; no file was created.')
  return serialize([['Royal Fusion', 'Complete filtered inventory alerts', 'Live snapshot', data.asOf, 'Asia/Karachi'],
    ['Scope', 'Active canonical physical variants at 0–5 units; parent publication/activity is informational. No pack parents.'],
    ['Filters', filters.search || '', filters.stock || 'all', filters.type || 'all'], ['Matching records', data.total],
    ['Product', 'SKU', 'Type', 'Size', 'Stock', 'Product publication', 'Product active', 'Variant active'],
    ...data.items.map(row => [row.product, row.sku, row.type, row.variant, row.stock, row.productStatus, String(row.productActive), String(row.variantActive)])])
}
export function downloadReportCsv(contents: string, name: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a'); link.href = url; link.download = name; link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
