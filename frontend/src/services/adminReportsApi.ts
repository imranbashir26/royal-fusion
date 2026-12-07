import { adminAuthClient } from './adminAuthClient'

export type ReportPeriod = 'weekly' | 'monthly' | 'yearly' | 'custom'
export interface ReportSummary {
  orders: number; activeOrders: number; recordedOrderValue: number; orderValue: number; paidOrderValue: number
  merchandiseSubtotal: number; shipping: number; discounts: number; averageOrderValue: number | null
  cancelled: number; returned: number; registeredCustomers: number; guestOrders: number
  statusBreakdown: { status: string; orders: number }[]
  trend: { label: string; from: string; to: string; orderValue: number; orders: number }[]
  paymentMethods: { method: string; orders: number; eligibleOrders: number; orderValue: number; paidOrders: number; paidOrderValue: number }[]
  coupons: { code: string; orders: number; discount: number }[]
}
export interface InventoryAlert { id: string; productId: string; product: string; variant: string; sku: string; stock: number; type: 'Perfume' | 'Attar' | 'Tester'; productStatus: string; productActive: boolean; variantActive: boolean }
export interface InventoryPage { items: InventoryAlert[]; total: number; page: number; pageSize: number; count: number; lowStock: number; outOfStock: number; asOf: string; exported: boolean }
export interface InventoryFilters { page: number; pageSize: number; search?: string; stock?: 'all' | 'low' | 'out'; type?: 'all' | InventoryAlert['type'] }
export interface AdminReport {
  period: { kind: ReportPeriod; offset: number; from: string; to: string; start: string; end: string; timeZone: string }
  totals: { totalOrders: number; pendingOrders: number }
  selected: ReportSummary
  summaries: Record<'weekly' | 'monthly' | 'yearly', Pick<ReportSummary, 'orders' | 'orderValue' | 'paidOrderValue'> | null>
  summaryErrors: Partial<Record<'weekly' | 'monthly' | 'yearly', string>>
  recentOrders: { id: string; orderNumber: string; customer: string; total: number; status: string; paymentStatus: string; createdAt: string }[]
  inventory: { count: number; lowStock: number; outOfStock: number; asOf: string; items: InventoryAlert[] } | null
  inventoryError: string | null
  topProducts: { key: string; name: string; kind: string; units: number; orderValue: number }[]
  topProductsError: string | null
  basis: string
}
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string'
const amount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const count = (value: unknown): value is number => amount(value) && Number.isSafeInteger(value)
const instant = (value: unknown) => text(value) && Number.isFinite(Date.parse(value))
const arrayOf = (value: unknown, check: (item: unknown) => boolean) => Array.isArray(value) && value.every(check)
const statusRow = (v: unknown) => object(v) && text(v.status) && count(v.orders)
const trendRow = (v: unknown) => object(v) && text(v.label) && text(v.from) && text(v.to) && amount(v.orderValue) && count(v.orders)
const paymentRow = (v: unknown) => object(v) && text(v.method) && count(v.orders) && count(v.eligibleOrders) && amount(v.orderValue) && count(v.paidOrders) && amount(v.paidOrderValue)
const couponRow = (v: unknown) => object(v) && text(v.code) && count(v.orders) && amount(v.discount)
const summary = (v: unknown) => object(v) && ['orders','activeOrders','cancelled','returned','registeredCustomers','guestOrders'].every(k=>count(v[k]))
  && ['recordedOrderValue','orderValue','paidOrderValue','merchandiseSubtotal','shipping','discounts'].every(k=>amount(v[k]))
  && (v.averageOrderValue === null || amount(v.averageOrderValue)) && arrayOf(v.statusBreakdown,statusRow) && arrayOf(v.trend,trendRow) && arrayOf(v.paymentMethods,paymentRow) && arrayOf(v.coupons,couponRow)
const calendar = (v: unknown) => object(v) && count(v.orders) && amount(v.orderValue) && amount(v.paidOrderValue)
const recent = (v: unknown) => object(v) && text(v.id) && text(v.orderNumber) && text(v.customer) && amount(v.total) && text(v.status) && text(v.paymentStatus) && instant(v.createdAt)
const stockItem = (v: unknown) => object(v) && text(v.id) && text(v.productId) && text(v.product) && text(v.variant) && text(v.sku) && count(v.stock) && ['Perfume','Attar','Tester'].includes(String(v.type)) && text(v.productStatus) && typeof v.productActive==='boolean' && typeof v.variantActive==='boolean'
const product = (v: unknown) => object(v) && text(v.key) && text(v.name) && text(v.kind) && count(v.units) && amount(v.orderValue)
const errorCode = (v: unknown) => v === null || ['REPORT_LIMIT_EXCEEDED','REPORT_UNAVAILABLE'].includes(String(v))
export function validateAdminReport(v: unknown): AdminReport {
  const valid = object(v) && object(v.period) && ['weekly','monthly','yearly','custom'].includes(String(v.period.kind)) && Number.isInteger(v.period.offset) && text(v.period.from) && text(v.period.to) && instant(v.period.start) && instant(v.period.end) && v.period.timeZone==='Asia/Karachi'
    && object(v.totals) && count(v.totals.totalOrders) && count(v.totals.pendingOrders) && summary(v.selected)
    && object(v.summaries) && object(v.summaryErrors) && ['weekly','monthly','yearly'].every(k=>calendar((v.summaries as Record<string,unknown>)[k]) || (v.summaries as Record<string,unknown>)[k]===null && ['REPORT_LIMIT_EXCEEDED','REPORT_UNAVAILABLE'].includes(String((v.summaryErrors as Record<string,unknown>)[k])))
    && arrayOf(v.recentOrders,recent) && (v.inventory===null || object(v.inventory) && count(v.inventory.count) && count(v.inventory.lowStock) && count(v.inventory.outOfStock) && instant(v.inventory.asOf) && arrayOf(v.inventory.items,stockItem)) && errorCode(v.inventoryError)
    && arrayOf(v.topProducts,product) && errorCode(v.topProductsError) && text(v.basis)
  if(!valid)throw new Error('Reporting data is unavailable. Please retry.')
  return v as unknown as AdminReport
}
export function validateInventory(v: unknown): InventoryPage {
  if(!object(v)||!arrayOf(v.items,stockItem)||!['total','page','pageSize','count','lowStock','outOfStock'].every(k=>count(v[k]))||!instant(v.asOf)||typeof v.exported!=='boolean'||v.exported && (v.items as unknown[]).length!==v.total)throw new Error('Inventory reporting data is incomplete. Please retry.')
  return v as unknown as InventoryPage
}
export const adminReportsApi = {
  async get(input: { period: ReportPeriod; offset?: number; from?: string; to?: string }, signal?: AbortSignal) {
    const params=new URLSearchParams({period:input.period,offset:String(input.offset??0)})
    if(input.period==='custom'&&input.from&&input.to){params.set('from',input.from);params.set('to',input.to)}
    return validateAdminReport(await adminAuthClient.protectedRequest<unknown>(`/v1/admin/reports?${params}`,{signal}))
  },
  async inventory(filters: InventoryFilters, signal?: AbortSignal, full=false) {
    const params=new URLSearchParams({page:String(filters.page),pageSize:String(filters.pageSize),export:String(full)})
    for(const key of ['search','stock','type'] as const)if(filters[key])params.set(key,filters[key])
    return validateInventory(await adminAuthClient.protectedRequest<unknown>(`/v1/admin/reports/inventory?${params}`,{signal}))
  },
}
