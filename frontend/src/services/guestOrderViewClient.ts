// This module is the first entry import. Scrub capability URLs before auth,
// metadata or storefront providers initialize. Proof stays in module/React memory.
let bootstrapToken = ''
export function captureViewFragment() {
if (typeof window !== 'undefined' && window.location.pathname === '/orders/view' && (window.location.hash || window.location.search)) {
  const params = new URLSearchParams(window.location.hash.slice(1))
  const value = params.get('token')
  if (params.size === 1 && value && /^[0-9a-f]{64}$/.test(value)) bootstrapToken = value
  window.history.replaceState(window.history.state, '', '/orders/view')
}
}
captureViewFragment()
export const peekViewToken = () => bootstrapToken
export const clearViewToken = () => { bootstrapToken = '' }

export interface GuestViewedOrder {
  orderNumber: string; createdAt: string; status: string; paymentStatus: string; paymentMethod: string
  subtotal: number; discount: number; shippingFee: number; total: number; currency: 'PKR'
  courier: string | null; trackingNumber: string | null
  items: { name: string; size: string | null; quantity: number; unitPrice: number; lineTotal: number
    components: { name: string; size: string | null; quantityPerPack: number; totalPhysicalQuantity: number }[] }[]
}
const base = '/api/v1/public/order-view'
const unavailable = 'This private link is unavailable. Request a fresh link or contact order support.'
async function request(path: string, body?: unknown) {
  const response = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', credentials: 'include', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
    ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) })
  const value = await response.json().catch(() => null)
  if (!response.ok) throw new Error(unavailable)
  return value
}
function order(value: unknown): GuestViewedOrder {
  const row = value as GuestViewedOrder | null
  const keys = ['orderNumber','createdAt','status','paymentStatus','paymentMethod','subtotal','discount','shippingFee','total','currency','courier','trackingNumber','items']
  if (!row || typeof row !== 'object' || Object.keys(row).length !== keys.length || !keys.every(key => Object.hasOwn(row,key))
    || typeof row.orderNumber !== 'string' || !Number.isFinite(Date.parse(row.createdAt)) || row.currency !== 'PKR'
    || !['subtotal','discount','shippingFee','total'].every(key => Number.isFinite(row[key as keyof GuestViewedOrder]))
    || !Array.isArray(row.items) || row.items.length > 100) throw new Error(unavailable)
  return row
}
export const guestOrderViewClient = {
  async capabilities(): Promise<{enabled:boolean;recoveryEnabled:boolean}> {
    const value = await request('/capabilities')
    return {enabled:value?.data?.enabled === true,recoveryEnabled:value?.data?.recoveryEnabled === true}
  },
  async recover(input: {id:string;orderNumber:string;email:string}) { await request('/link-requests',input) },
  async exchange(token: string) { return order((await request('/session',{token}))?.data?.order) },
  async detail() { return order((await request('/order'))?.data) },
}
