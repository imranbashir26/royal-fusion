import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const actor = permissions => ({ session: {
  authenticated: true, csrfToken: 'fixture-csrf',
  identity: { id: 'admin-fixture', email: 'admin@example.invalid', emailVerified: true },
  administrator: { userId: 'admin-fixture', name: 'Admin Fixture', role: 'Admin', roleKey: 'admin', permissions },
} })
const labels = { weekly: 'Wk 47', monthly: 'Nov 16', yearly: '2026', custom: 'Range day' }
function reportFor(kind, offset = 0) {
  const value = ({ weekly: 3100, monthly: 8100, yearly: 12000, custom: 5000 })[kind] + offset * 100
  const paidValue = 1000
  const selected = {
    orders: 2, activeOrders: 2, recordedOrderValue: value, orderValue: value, paidOrderValue: paidValue, discounts: 200, merchandiseSubtotal: value, shipping: 200, averageOrderValue: value / 2,
    statusBreakdown: [{ status: 'Pending', orders: 1 }, { status: 'Delivered', orders: 1 }],
    cancelled: 0, returned: 0, registeredCustomers: 1, guestOrders: 1,
    trend: [{ label: labels[kind], from: '2026-11-16', to: '2026-11-17', orderValue: value, orders: 2 }],
    paymentMethods: [
      { method: 'Cash on Delivery', orders: 1, eligibleOrders: 1, orderValue: value - paidValue, paidOrders: 0, paidOrderValue: 0 },
      { method: 'Bank Transfer', orders: 1, eligibleOrders: 1, orderValue: paidValue, paidOrders: 1, paidOrderValue: paidValue },
    ],
    coupons: [{ code: 'ROYAL10', orders: 1, discount: 200 }],
  }
  return {
    period: { kind, offset, from: '2026-11-01', to: '2026-11-30', start: '2026-10-31T19:00:00.000Z', end: '2026-11-30T19:00:00.000Z', timeZone: 'Asia/Karachi' },
    totals: { totalOrders: 14, pendingOrders: 2 }, selected, summaryErrors: {}, inventoryError: null, topProductsError: null,
    summaries: { weekly: { orders: 1, orderValue: 3100, paidOrderValue: 0 }, monthly: { orders: 2, orderValue: 8100, paidOrderValue: 5000 }, yearly: { orders: 3, orderValue: 12000, paidOrderValue: 5000 } },
    recentOrders: [{ id: 'order-fixture', orderNumber: 'RF-FIXTURE', customer: 'Fixture Customer', total: value, status: 'Pending', paymentStatus: 'Unpaid', createdAt: '2026-11-16T07:00:00.000Z' }],
    inventory: { count: 1, lowStock: 1, outOfStock: 0, asOf: '2026-12-02T00:00:00Z', items: [{ id: 'variant-fixture', productId: 'product-fixture', product: 'Baraan', variant: '50 ml', sku: 'RF-BAR-50', stock: 3, type: 'Perfume', productStatus: 'Published', productActive: true, variantActive: true }] },
    topProducts: [{ key: 'product:product-fixture', name: 'Baraan', kind: 'normal_variant', units: 2, orderValue: value }],
    basis: 'Order value excludes cancelled, returned and refunded orders. Paid order value uses the order payment status; it is not reconciled cash receipts.',
  }
}

async function setup(t, permissions = ['*']) {
  const { page } = await pageFixture(t, { admin: actor(permissions) })
  const requests = []
  await page.route('**/api/v1/admin/reports?**', route => {
    const url = new URL(route.request().url())
    requests.push(url)
    const period = url.searchParams.get('period') || 'monthly'
    const data = reportFor(period, Number(url.searchParams.get('offset') || 0))
    if (period === 'custom') {
      data.period.from = url.searchParams.get('from'); data.period.to = url.searchParams.get('to')
      data.period.start = new Date(`${data.period.from}T00:00:00+05:00`).toISOString()
      data.period.end = new Date(Date.parse(`${data.period.to}T00:00:00+05:00`) + 86400000).toISOString()
      data.selected.trend[0].from = data.period.from
      data.selected.trend[0].to = new Date(Date.parse(`${data.period.from}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
    }
    return route.fulfill({ json: { data } })
  })
  return { page, requests }
}

test('dashboard uses authorized report fixtures, switches real period data and fits desktop through mobile', { timeout: 90000 }, async t => {
  const { page, requests } = await setup(t)
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(`${origin}/admin/dashboard`)
  await page.getByRole('heading', { name: 'Dashboard', level: 2 }).waitFor()
  await page.getByText('RF-FIXTURE').waitFor()
  assert.equal(requests.at(-1).searchParams.get('period'), 'monthly')
  await page.getByText('Nov 16', { exact: true }).waitFor()
  await page.getByRole('button', { name: /^weekly$/i }).click()
  await page.getByText('Wk 47', { exact: true }).waitFor()
  assert.equal(requests.at(-1).searchParams.get('period'), 'weekly')
  await page.getByRole('button', { name: /^yearly$/i }).click()
  await page.getByText('2026', { exact: true }).waitFor()
  assert.equal(requests.at(-1).searchParams.get('period'), 'yearly')
  await page.getByRole('button', { name: 'Previous period' }).click()
  assert.equal(requests.at(-1).searchParams.get('offset'), '-1')
  const screenshots = process.env.RF_REPORT_SCREENSHOT_DIR
  for (const width of [1440, 1280, 768, 375]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `horizontal page overflow at ${width}px`)
    if (screenshots && [1440, 375].includes(width)) {
      await mkdir(screenshots, { recursive: true })
      await page.screenshot({ path: path.join(screenshots, `admin-dashboard-${width}.png`), fullPage: true })
    }
  }
  await page.getByRole('button', { name: 'Open admin menu' }).click()
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Reports & Analytics' }).click()
  await page.getByRole('heading', { name: 'Reports & Analytics', level: 1 }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/admin/reports')
})

test('reports custom range and export are scoped; denied permissions make no report request', { timeout: 90000 }, async t => {
  const { page, requests } = await setup(t)
  await page.goto(`${origin}/admin/reports`)
  await page.getByRole('button', { name: 'Export Overview CSV' }).waitFor()
  await page.getByRole('button', { name: /^custom$/i }).click()
  await page.getByLabel('From',{exact:true}).fill('2026-11-01')
  await page.getByLabel('To',{exact:true}).fill('2026-11-15')
  await page.getByRole('button', { name: 'Apply range' }).click()
  await page.getByText('Range day', { exact: true }).waitFor()
  assert.equal(requests.at(-1).searchParams.get('from'), '2026-11-01')
  assert.equal(requests.at(-1).searchParams.get('to'), '2026-11-15')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export Overview CSV' }).click()
  assert.match((await download).suggestedFilename(), /^royal-fusion-overview-/)

  const denied = await setup(t, ['dashboard.read'])
  await denied.page.goto(`${origin}/admin/dashboard`)
  await denied.page.getByRole('alert').getByText(/requires permission to read orders/).waitFor()
  assert.equal(denied.requests.length, 0)
})

test('generic fixture response is rejected without a dashboard crash or invented zero figures', { timeout: 60000 }, async t => {
  const { page } = await pageFixture(t, { admin: actor(['*']) })
  let valid = false
  await page.route('**/api/v1/admin/reports?**', route => route.fulfill({ json: { data: valid ? reportFor('monthly') : [] } }))
  await page.goto(`${origin}/admin/dashboard`)
  await page.getByRole('alert').getByText('Reporting data is unavailable. Please retry.').waitFor()
  assert.equal(await page.getByRole('region', { name: 'Operational metrics' }).count(), 0)
  assert.equal(await page.getByText('Rs 0', { exact: true }).count(), 0)
  valid = true
  await page.getByRole('button', { name: 'Retry' }).click()
  await page.getByText('RF-FIXTURE').waitFor()
  assert.equal(await page.getByRole('region', { name: 'Operational metrics' }).count(), 1)
})
