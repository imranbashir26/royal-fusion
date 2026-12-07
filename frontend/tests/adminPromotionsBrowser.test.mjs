import assert from 'node:assert/strict'
import test from 'node:test'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const productId = 'eebd4733-cb2a-450d-a599-0884701f24cb', campaignId = '9e520da0-fd22-4c9e-89c8-5f7755880d0b'
async function setup(t, seeded = null, clock = false) {
  const admin = { paths: [], session: { authenticated: true, csrfToken: 'fixture-csrf', identity: { id: 'fixture-admin', email: 'admin@example.invalid' }, administrator: { userId: 'fixture-admin', name: 'Fixture Admin', role: 'Admin', roleKey: 'admin', permissions: ['*'] } } }
  const { page } = await pageFixture(t, { admin }), writes = [], requests = []
  if (clock) await page.clock.install()
  let saved = null
  const rows = () => seeded ?? (saved ? [saved] : [])
  page.setDefaultTimeout(12000)
  await page.route('**/api/v1/admin/**', async route => {
    const req = route.request(), url = new URL(req.url()); requests.push({ path: url.pathname, method: req.method() })
    if (url.pathname === '/api/v1/admin/categories') return route.fulfill({ json: { data: [] } })
    if (url.pathname === '/api/v1/admin/products') return route.fulfill({ json: { data: { items: [{ id: productId, name: 'Fixture perfume', slug: 'fixture-perfume', sku: 'RF-FIX-001', bottleSize: '50 ml', active: true, status: 'Published', image: '' }], total: 1, page: 1, pageSize: 25, totalPages: 1 } } })
    if (!url.pathname.startsWith('/api/v1/admin/promotions')) return route.fulfill({ status: 503, json: { error: { message: 'Unrelated fixture endpoint unavailable.' } } })
    if (url.pathname.endsWith('/summary')) return route.fulfill({ json: { data: { total: rows().length, live: 0, scheduled: 0, inactive: rows().length, expired: 0, asOf: '2026-12-01T00:00:00Z' } } })
    if (url.pathname.endsWith('/image-options')) return route.fulfill({ json: { data: [{ mediaId: 'media', publicId: 'royal-fusion/products/fixture/hover', secureUrl: 'https://res.cloudinary.com/fixture/image/upload/hover.webp', ownerProductId: productId, sourceProductId: productId, sourceProductName: 'Fixture perfume', altText: 'Fixture perfume lifestyle photograph', slots: ['Hover / lifestyle image'] }] } })
    if (req.method() === 'GET') return route.fulfill({ json: { data: url.pathname.endsWith('/promotions') ? { items: rows(), total: rows().length, page: Number(url.searchParams.get('page') || 1), pageSize: Number(url.searchParams.get('pageSize') || 20) } : rows().find(row => url.pathname.endsWith(`/${row.id}`)) ?? saved } })
    const body = req.postDataJSON(); writes.push(body)
    saved = { ...body, id: campaignId, updatedAt: '2026-12-01T00:00:00.123456Z', createdAt: '2026-12-01T00:00:00Z', status: 'Inactive', validity: 'Current' }
    return route.fulfill({ status: req.method() === 'POST' ? 201 : 200, json: { data: saved } })
  })
  await page.goto(`${origin}/admin/banners`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.getByRole('heading', { name: 'Banners & Campaigns', exact: true }).waitFor()
  return { page, writes, requests, admin }
}

test('campaign modal retains dates across five tabs, validates hidden fields and saves inactive fixture only', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t)
  await page.getByRole('button', { name: 'Add Campaign', exact: true }).click()
  const dialog = page.getByRole('dialog')
  assert.equal(await dialog.getByText('Unsaved', { exact: true }).count(), 1)
  assert.equal(await dialog.getByRole('tab').count(), 5)
  await dialog.locator('input[name="name"]').fill('Fixture campaign')
  await dialog.locator('input[name="slug"]').fill('fixture-campaign')
  await dialog.locator('select[name="placement"]').selectOption('announcement_bar')
  await dialog.getByRole('tab', { name: 'Content & CTA', exact: true }).click()
  await dialog.locator('input[name="title"]').fill('Fixture announcement')
  await dialog.getByRole('tab', { name: 'Scheduling & Visibility', exact: true }).click()
  assert.equal(await dialog.getByRole('switch').getAttribute('aria-checked'), 'false')
  await dialog.locator('input[name="startsAt"]').fill('2027-01-01T00:00')
  await dialog.locator('input[name="endsAt"]').fill('2027-01-31T23:59')
  for (const name of ['Preview & Summary', 'Media & Appearance', 'Basic Information', 'Scheduling & Visibility']) await dialog.getByRole('tab', { name, exact: true }).click()
  assert.equal(await dialog.locator('input[name="startsAt"]').inputValue(), '2027-01-01T00:00')
  assert.equal(await dialog.locator('input[name="endsAt"]').inputValue(), '2027-01-31T23:59')
  await dialog.locator('input[name="endsAt"]').fill('2026-01-01T00:00')
  await dialog.getByRole('tab', { name: 'Preview & Summary', exact: true }).click()
  await dialog.getByRole('button', { name: 'Create Campaign', exact: true }).click()
  await dialog.getByRole('alert').filter({ hasText: 'End must be on or after start' }).waitFor()
  assert.equal(await dialog.getByRole('tab', { name: /Scheduling & Visibility/ }).getAttribute('aria-selected'), 'true')
  assert.equal(writes.length, 0)
  await dialog.locator('input[name="endsAt"]').fill('2027-01-31T23:59')
  await dialog.getByRole('button', { name: 'Create Campaign', exact: true }).click()
  await page.getByRole('status').filter({ hasText: 'Campaign created.' }).waitFor()
  assert.equal(writes.length, 1); assert.equal(writes[0].active, false)
  assert.equal(writes[0].startsAt, '2026-12-31T19:00:00.000Z'); assert.equal(writes[0].endsAt, '2027-01-31T18:59:00.000Z')
  await page.getByRole('button', { name: 'View campaign Fixture campaign', exact: true }).click()
  const view = page.getByRole('dialog')
  assert.equal(await view.locator('input[name="name"]').isDisabled(), true)
  assert.equal(await view.getByRole('button', { name: 'Save Changes', exact: true }).count(), 0)
  await view.getByRole('tab', { name: 'Scheduling & Visibility', exact: true }).click()
  assert.equal(await view.getByRole('switch').isDisabled(), true)
  await view.getByRole('button', { name: 'Close', exact: true }).click()
  assert.equal(writes.length, 1)
  await page.getByRole('button', { name: 'Edit campaign Fixture campaign', exact: true }).click()
  await page.getByRole('dialog').getByRole('tab', { name: 'Scheduling & Visibility', exact: true }).click()
  await page.getByRole('dialog').locator('input[name="displayOrder"]').fill('3')
  await page.getByRole('dialog').getByRole('button', { name: 'Save Changes', exact: true }).click()
  await page.getByRole('status').filter({ hasText: 'Campaign changes saved.' }).waitFor()
  assert.equal(writes[1].expectedUpdatedAt, '2026-12-01T00:00:00.123456Z')
  assert.equal(writes[1].startsAt, writes[0].startsAt); assert.equal(writes[1].endsAt, writes[0].endsAt)
  assert.equal(writes[1].active, false)
})

const sixCampaigns = () => Array.from({ length: 6 }, (_, index) => ({
  id: `9e520da0-fd22-4c9e-89c8-5f7755880d0${index}`, name: `TEST fixture campaign ${index + 1}`, slug: `test-fixture-${index + 1}`,
  type: 'campaign', title: `Fixture title ${index + 1}`, subtitle: 'Retained hero subtitle', body: 'TEST ONLY — isolated browser fixture.',
  ctaText: 'Explore', ctaUrl: '/shop', placement: index % 2 ? 'announcement_bar' : 'homepage_hero',
  imageUrl: index ? '' : 'https://res.cloudinary.com/fixture/image/upload/hover.webp', imagePublicId: index ? '' : 'royal-fusion/products/fixture/hover', imageAlt: index ? '' : 'Retained hero photograph',
  active: false, startsAt: null, endsAt: null, displayOrder: index, status: 'Inactive', validity: 'Current',
  createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00.123456Z',
}))
const deferredRead = () => { let release; const promise = new Promise(resolve => { release = resolve }); return { promise, release } }

test('background revalidation survives three real tab returns and keeps unsaved editor state and scroll', { timeout: 90000 }, async t => {
  const seeded = sixCampaigns(), { page, writes, admin } = await setup(t, seeded, true)
  await page.setViewportSize({ width: 1600, height: 700 })
  await page.getByRole('table').waitFor()
  await page.getByRole('combobox', { name: 'Activation', exact: true }).selectOption('Inactive')
  await page.getByRole('combobox', { name: 'Records per page', exact: true }).selectOption('10')
  await page.locator('.promotion-list-panel[aria-busy="false"]').waitFor()
  const table = await page.getByRole('table').elementHandle()
  await page.evaluate(() => {
    window.scrollTo(0, 240)
    window.__campaignFlicker = []
    const original = document.querySelector('.promotion-table')
    new MutationObserver(() => {
      if (!original.isConnected) window.__campaignFlicker.push('table removed')
      if ([...document.querySelectorAll('[aria-label="Complete campaign counts"] strong')].some(node => node.textContent === '—')) window.__campaignFlicker.push('count reset')
    }).observe(document.querySelector('main'), { childList: true, characterData: true, subtree: true })
  })
  const beforeScroll = await page.evaluate(() => scrollY)
  assert(beforeScroll > 0)
  const companion = await page.context().newPage(); await companion.goto('about:blank')
  let gate = null, reads = 0
  await page.route('**/api/v1/admin/promotions**', async route => {
    const url = new URL(route.request().url())
    if (!url.pathname.endsWith('/promotions') && !url.pathname.endsWith('/summary')) return route.fallback()
    const held = gate
    if (!held) return route.fallback()
    reads++
    await held.promise
    const data = url.pathname.endsWith('/summary') ? { total: 6, live: 0, scheduled: 0, inactive: 6, expired: 0, asOf: new Date().toISOString() } : { items: seeded, total: 6, page: 1, pageSize: 10 }
    await route.fulfill({ json: { data } }).catch(() => {})
  })
  for (let turn = 0; turn < 3; turn++) {
    await page.clock.fastForward(1100)
    gate = deferredRead(); const beforeReads = reads
    await companion.bringToFront(); await page.bringToFront()
    // Chromium headless can keep visibility visible; focus/visibility events also
    // exercise the same browser-return burst as a headed window.
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    await page.locator('.promotion-list-panel[aria-busy="true"]').waitFor()
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    assert.equal(await page.getByRole('table').isVisible(), true)
    assert.equal(await table.evaluate(node => node.isConnected), true)
    assert.equal(await page.evaluate(() => scrollY), beforeScroll)
    assert.equal((await page.getByRole('region', { name: 'Complete campaign counts' }).innerText()).includes('—'), false)
    await page.waitForFunction(() => document.querySelector('.promotion-revalidation')?.textContent.includes('Updating'))
    assert.equal(reads - beforeReads, 2, 'one list and one summary request per return, including event bursts')
    const pending = gate; gate = null; pending.release()
    await page.locator('.promotion-list-panel[aria-busy="false"]').waitFor()
    assert.equal(await page.getByRole('combobox', { name: 'Activation', exact: true }).inputValue(), 'Inactive')
    assert.equal(await page.getByRole('combobox', { name: 'Records per page', exact: true }).inputValue(), '10')
    assert.equal(await page.evaluate(() => scrollY), beforeScroll)
  }
  assert.deepEqual(await page.evaluate(() => window.__campaignFlicker), [])
  await page.getByRole('button', { name: 'Edit campaign TEST fixture campaign 1', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Content & CTA', exact: true }).click()
  await dialog.locator('input[name="title"]').fill('Unsaved title retained across browser tabs')
  await dialog.locator('textarea[name="body"]').fill('Unsaved additional copy')
  await dialog.locator('.collection-modal-content').evaluate(node => { node.scrollTop = 100 })
  const modalScroll = await dialog.locator('.collection-modal-content').evaluate(node => node.scrollTop)
  for (let turn = 0; turn < 3; turn++) {
    await page.clock.fastForward(1100); gate = deferredRead()
    await companion.bringToFront(); await page.bringToFront()
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    await page.locator('.promotion-list-panel[aria-busy="true"]').waitFor()
    assert.equal(await dialog.getByRole('tab', { name: 'Content & CTA', exact: true }).getAttribute('aria-selected'), 'true')
    assert.equal(await dialog.locator('input[name="title"]').inputValue(), 'Unsaved title retained across browser tabs')
    assert.equal(await dialog.locator('textarea[name="body"]').inputValue(), 'Unsaved additional copy')
    assert.equal(await dialog.locator('.collection-modal-content').evaluate(node => node.scrollTop), modalScroll)
    const pending = gate; gate = null; pending.release(); await page.locator('.promotion-list-panel[aria-busy="false"]').waitFor()
  }
  const sessions = admin.paths.filter(path => path.endsWith('/v1/auth/session')).length
  await page.clock.fastForward(61000)
  await page.waitForFunction(() => document.querySelector('.promotion-list-panel')?.getAttribute('aria-busy') === 'false')
  assert(admin.paths.filter(path => path.endsWith('/v1/auth/session')).length > sessions, 'existing auth polling remains active')
  assert.equal(await dialog.locator('input[name="title"]').inputValue(), 'Unsaved title retained across browser tabs')
  assert.equal(writes.length, 0)
})

test('placement-aware controls preserve stored hero fields and align controls and Order values', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t, sixCampaigns())
  await page.setViewportSize({ width: 1700, height: 900 })
  await page.getByRole('button', { name: 'Edit campaign TEST fixture campaign 1', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const aligned = async (a, b) => {
    const first = await dialog.locator(a).boundingBox(), second = await dialog.locator(b).boundingBox()
    assert(Math.abs(first.y - second.y) <= 1, `${a} and ${b} share a control baseline`)
    assert.equal(first.height, second.height)
  }
  await aligned('input[name="name"]', 'input[name="slug"]')
  await aligned('select[name="type"]', 'select[name="placement"]')
  await dialog.getByRole('tab', { name: 'Content & CTA', exact: true }).click()
  await aligned('input[name="ctaText"]', 'input[name="ctaUrl"]')
  await dialog.getByRole('tab', { name: 'Media & Appearance', exact: true }).click()
  assert((await dialog.locator('.collection-banner-preview').boundingBox()).height <= 300)
  await dialog.locator('summary').click()
  for (const label of ['Saved image URL (read-only)', 'Cloudinary public ID (read-only)']) assert.equal(await dialog.getByLabel(label, { exact: true }).getAttribute('readonly'), '')
  await dialog.getByRole('tab', { name: 'Basic Information', exact: true }).click()
  await dialog.locator('select[name="placement"]').selectOption('announcement_bar')
  await dialog.getByRole('tab', { name: 'Content & CTA', exact: true }).click()
  assert.equal(await dialog.locator('textarea[name="subtitle"]').isVisible(), false)
  await dialog.getByRole('tab', { name: 'Media & Appearance', exact: true }).click()
  assert.equal(await dialog.getByRole('button', { name: 'View Images', exact: true }).count(), 0)
  assert.equal(await dialog.locator('.collection-banner-preview').isVisible(), false)
  await dialog.getByRole('tab', { name: 'Preview & Summary', exact: true }).click()
  assert.equal(await dialog.locator('.promotion-preview img').count(), 0)
  await dialog.getByRole('tab', { name: 'Basic Information', exact: true }).click()
  await dialog.locator('select[name="placement"]').selectOption('homepage_hero')
  await dialog.getByRole('tab', { name: 'Content & CTA', exact: true }).click()
  assert.equal(await dialog.locator('textarea[name="subtitle"]').inputValue(), 'Retained hero subtitle')
  await dialog.getByRole('tab', { name: 'Media & Appearance', exact: true }).click()
  assert.equal(await dialog.locator('input[name="imageAlt"]').inputValue(), 'Retained hero photograph')
  await dialog.locator('summary').click()
  assert.equal(await dialog.getByLabel('Cloudinary public ID (read-only)', { exact: true }).inputValue(), 'royal-fusion/products/fixture/hover')
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  const numeric = await page.locator('.promotion-table').evaluate(table => {
    const center = node => { const range = document.createRange(); range.selectNodeContents(node); const rect = range.getBoundingClientRect(); return rect.left + rect.width / 2 }
    return { heading: center(table.querySelector('th.promotion-numeric')), value: center(table.querySelector('td.promotion-numeric')) }
  })
  assert(Math.abs(numeric.heading - numeric.value) <= 1)
  assert.equal(writes.length, 0)
})

test('background authorization failure removes cached campaign data without weakening session checks', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t, sixCampaigns(), true)
  await page.getByRole('table').waitFor()
  await page.route('**/api/v1/admin/promotions**', route => route.fulfill({ status: 403, json: { error: { code: 'PERMISSION_DENIED', message: 'Fixture permission revoked.' } } }))
  await page.clock.fastForward(1100)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('alert').filter({ hasText: 'permission' }).waitFor()
  assert.equal(await page.getByRole('table').count(), 0)
  assert.equal(await page.getByRole('region', { name: 'Complete campaign counts' }).count(), 0)
  assert.equal(writes.length, 0)
})

test('a superseded background response cannot overwrite newer placement results', { timeout: 60000 }, async t => {
  const seeded = sixCampaigns(), { page, writes } = await setup(t, seeded, true)
  await page.locator('.promotion-list-panel[aria-busy="false"]').waitFor()
  const held = deferredRead(), started = deferredRead(), completed = deferredRead()
  let intercepted = false
  await page.route('**/api/v1/admin/promotions**', async route => {
    const url = new URL(route.request().url())
    if (!url.pathname.endsWith('/promotions')) return route.fallback()
    if (url.searchParams.get('placement') === 'All' && !intercepted) {
      intercepted = true; started.release(); await held.promise
      await route.fulfill({ json: { data: { items: [{ ...seeded[0], name: 'Obsolete response' }], total: 1, page: 1, pageSize: 20 } } }).catch(() => {})
      completed.release(); return
    }
    const items = seeded.filter(row => row.placement === url.searchParams.get('placement'))
    return route.fulfill({ json: { data: { items, total: items.length, page: 1, pageSize: 20 } } })
  })
  await page.clock.fastForward(1100)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await started.promise
  await page.getByRole('combobox', { name: 'Placement', exact: true }).selectOption('announcement_bar')
  await page.locator('.promotion-list-panel[aria-busy="false"]').waitFor()
  assert.equal(await page.getByRole('table').locator('tbody tr').count(), 3)
  held.release(); await completed.promise
  assert.equal(await page.getByRole('table').locator('tbody tr').count(), 3)
  assert.equal(await page.getByText('Obsolete response', { exact: true }).count(), 0)
  assert.equal(await page.getByRole('combobox', { name: 'Placement', exact: true }).inputValue(), 'announcement_bar')
  assert.equal(writes.length, 0)
})

test('temporary background failure retains accepted rows and counts', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t, sixCampaigns(), true)
  await page.locator('.promotion-list-panel[aria-busy="false"]').waitFor()
  const table = await page.getByRole('table').elementHandle()
  await page.route('**/api/v1/admin/promotions**', route => route.fulfill({ status: 503, json: { error: { code: 'SERVICE_UNAVAILABLE', message: 'Fixture campaign service is temporarily unavailable.' } } }))
  await page.clock.fastForward(1100)
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.getByRole('alert').filter({ hasText: 'temporarily unavailable' }).waitFor()
  assert.equal(await table.evaluate(node => node.isConnected), true)
  assert.equal(await page.getByRole('table').locator('tbody tr').count(), 6)
  assert.equal((await page.getByRole('region', { name: 'Complete campaign counts' }).innerText()).includes('—'), false)
  assert.equal(writes.length, 0)
})

test('recorded photography selection, preview and reference removal do not call upload/delete routes', { timeout: 60000 }, async t => {
  const { page, requests, writes } = await setup(t)
  await page.getByRole('button', { name: 'Add Campaign', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Media & Appearance', exact: true }).click()
  await dialog.getByRole('button', { name: 'View Images', exact: true }).click()
  await dialog.getByRole('button', { name: /Hover \/ lifestyle image/ }).click()
  assert.equal(await dialog.getByLabel('Image alt text', { exact: true }).inputValue(), 'Fixture perfume lifestyle photograph')
  await dialog.getByRole('tab', { name: 'Preview & Summary', exact: true }).click()
  assert.equal(await dialog.getByRole('tabpanel').locator('img').getAttribute('src'), 'https://res.cloudinary.com/fixture/image/upload/hover.webp')
  await dialog.getByRole('tab', { name: 'Media & Appearance', exact: true }).click()
  await dialog.getByRole('button', { name: 'Remove Image Reference', exact: true }).click()
  assert.equal(await dialog.getByLabel('Image alt text', { exact: true }).inputValue(), '')
  assert.equal(writes.length, 0)
  assert(requests.every(request => request.method === 'GET'))
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
})
