import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const keys = ['fresh', 'sweet', 'woody', 'oud', 'spicy', 'floral']
const names = ['Baraan', 'Heer', 'Ameeriat', 'Oud ul Abyaz', 'Royal Spice', 'Floral Fusion']
const product = (name, index, type = 'perfume') => ({
  id: `80000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, name, sku: `RF-FIX-${index + 1}`, size: type === 'tester' ? '5 ml' : type === 'attar' ? '12 ml' : '50 ml',
  scentFamily: name === 'Heer' ? 'Floral' : 'Woody', type, image: '/fixture.webp', status: 'Published', active: true, assignmentEligible: true,
  effectivePrice: type === 'tester' ? 300 : 2600, pricingAt: '2026-12-01T00:00:00Z', validUntil: null, availability: 'available',
})
const products = () => [...names.map((name, index) => product(name, index)), product('Extra Perfume', 6), product('Fixture Attar', 7, 'attar'), product('Fixture Tester', 8, 'tester')]
const deferred = () => { let release; const promise = new Promise(resolve => { release = resolve }); return { promise, release } }
async function capture(page, name) {
  if (process.env.RF_FINDER_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.RF_FINDER_SCREENSHOT_DIR, `${name}.png`), fullPage: false })
}
async function setup(t, { clock = false, variant = null } = {}) {
  const admin = { paths: [], session: { authenticated: true, csrfToken: 'fixture-csrf', identity: { id: 'fixture-admin', email: 'admin@example.invalid' }, administrator: { userId: 'fixture-admin', name: 'Fixture Admin', role: 'Admin', roleKey: 'admin', permissions: ['homepage.manage'] } } }
  const { page } = await pageFixture(t, { admin }), catalogue = products(), writes = [], calls = []
  const preferences = keys.map((key, index) => ({ id: `70000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, key, label: `${key[0].toUpperCase()}${key.slice(1)}`, descriptors: `${key} · Existing descriptors`, copy: 'Existing fixed preference copy', iconKey: ['sparkles', 'candy', 'tree-pine', 'droplets', 'flame', 'flower-2'][index], productId: catalogue[index].id, assignedProduct: catalogue[index], active: true, displayOrder: index + 1, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00.123456Z' }))
  if (variant) variant({ preferences, catalogue })
  if (clock) await page.clock.install()
  page.setDefaultTimeout(12000)
  await page.route('**/api/v1/admin/**', async route => {
    const request = route.request(), url = new URL(request.url()), reply = data => route.fulfill({ json: { data } })
    calls.push({ path: url.pathname, query: url.searchParams.toString(), method: request.method() })
    if (!url.pathname.startsWith('/api/v1/admin/fragrance-finder')) return route.fulfill({ status: 503, json: { error: { message: 'Unrelated fixture endpoint unavailable.' } } })
    if (url.pathname.endsWith('/products')) {
      const term = (url.searchParams.get('search') || '').toLowerCase(), type = url.searchParams.get('type') || 'perfume'
      const items = catalogue.filter(row => row.assignmentEligible && (type === 'all' || row.type === type) && `${row.name} ${row.sku}`.toLowerCase().includes(term))
      const pageNumber = Number(url.searchParams.get('page')), pageSize = Number(url.searchParams.get('pageSize'))
      return reply({ items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), total: items.length, page: pageNumber, pageSize })
    }
    if (request.method() === 'GET') return reply(preferences)
    const body = request.postDataJSON(), key = url.pathname.split('/').at(-1), saved = preferences.find(item => item.key === key)
    writes.push({ key, body, headers: request.headers() })
    Object.assign(saved, { productId: body.productId, active: body.active, assignedProduct: catalogue.find(row => row.id === body.productId) ?? null, updatedAt: '2026-12-01T02:00:00.123456Z' })
    const { assignedProduct, ...response } = saved
    return reply(response)
  })
  await page.goto(`${origin}/admin/fragrance-finder`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { name: 'Fragrance Finder', exact: true, level: 1 }).waitFor()
  await page.locator('.finder-admin-grid[aria-busy="false"]').waitFor()
  return { page, preferences, catalogue, writes, calls, admin }
}
const card = (page, label) => page.getByRole('article', { name: label, exact: true })

test('six saved preferences, database-backed counts, actual product profiles and responsive cards', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t)
  await page.setViewportSize({ width: 1700, height: 1100 })
  assert.equal(await page.getByRole('article').count(), 6)
  assert.deepEqual(await page.locator('.finder-admin-summary strong').allTextContents(), ['6', '6', '6', '0'])
  for (const [index, key] of keys.entries()) {
    const entry = card(page, `${key[0].toUpperCase()}${key.slice(1)}`)
    await entry.getByText(names[index], { exact: true }).waitFor()
    assert.equal(await entry.getByRole('button', { name: 'Save Changes' }).isDisabled(), true)
    assert.equal(await entry.getByRole('switch').getAttribute('aria-checked'), 'true')
  }
  await card(page, 'Sweet').getByText('Floral', { exact: true }).waitFor()
  const cards = await page.getByRole('article').all(), first = await cards[0].boundingBox(), second = await cards[1].boundingBox()
  assert.equal(first.y, second.y); assert(second.x > first.x)
  await capture(page, 'dashboard-desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal(await cards[1].evaluate((node, firstY) => node.getBoundingClientRect().y > firstY, (await cards[0].boundingBox()).y), true)
  await capture(page, 'dashboard-mobile'); assert.equal(writes.length, 0)
})

test('searchable assignment preview defaults to perfumes, preserves supported types and saves one preference only', { timeout: 60000 }, async t => {
  const { page, preferences, catalogue, writes, calls } = await setup(t)
  const before = structuredClone(preferences), fresh = card(page, 'Fresh')
  await fresh.getByRole('button', { name: 'Change Assignment' }).click()
  const dialog = page.getByRole('dialog')
  assert.equal(await dialog.getByRole('combobox', { name: 'Product type' }).inputValue(), 'perfume')
  await dialog.getByRole('button', { name: 'Select Baraan', exact: true }).waitFor()
  await dialog.getByRole('button', { name: 'Next', exact: true }).click()
  await dialog.getByRole('button', { name: 'Select Extra Perfume', exact: true }).waitFor()
  await dialog.getByRole('combobox', { name: 'Product type' }).selectOption('attar')
  await dialog.getByRole('button', { name: 'Select Fixture Attar', exact: true }).click()
  await dialog.locator('.finder-selection-preview').getByText('Fixture Attar', { exact: true }).waitFor()
  await dialog.getByRole('combobox', { name: 'Product type' }).selectOption('tester')
  await dialog.getByRole('searchbox', { name: 'Search products' }).fill('RF-FIX-9')
  await dialog.getByRole('button', { name: 'Select Fixture Tester', exact: true }).click()
  await capture(page, 'assignment-modal')
  await dialog.getByRole('button', { name: 'Use Assignment', exact: true }).click()
  await fresh.getByText('Fixture Tester', { exact: true }).waitFor()
  assert.equal(writes.length, 0); assert.deepEqual(await page.locator('.finder-admin-summary strong').allTextContents(), ['6', '6', '6', '0'])
  assert.equal(await fresh.getByRole('button', { name: 'Save Changes' }).isEnabled(), true)
  await fresh.getByRole('button', { name: 'Save Changes' }).click()
  await fresh.getByText('Fresh preference saved.', { exact: true }).waitFor()
  assert.equal(writes.length, 1); assert.equal(writes[0].key, 'fresh')
  assert.deepEqual(writes[0].body, { productId: catalogue[8].id, active: true, expectedUpdatedAt: before[0].updatedAt })
  assert.equal(writes[0].headers['x-rf-csrf'], 'fixture-csrf')
  assert.deepEqual(preferences.slice(1), before.slice(1)); assert.equal(await fresh.getByRole('button', { name: 'Save Changes' }).isDisabled(), true)
  assert(calls.some(call => call.query.includes('type=attar')))
})

test('independent activation drafts, cancellation, unassignment and unsaved navigation protection', { timeout: 60000 }, async t => {
  const { page, preferences, writes } = await setup(t)
  const fresh = card(page, 'Fresh'), sweet = card(page, 'Sweet')
  await fresh.getByRole('switch').click(); await sweet.getByRole('switch').click()
  assert.deepEqual(await page.locator('.finder-admin-summary strong').allTextContents(), ['6', '6', '6', '0'])
  page.once('dialog', dialog => dialog.dismiss())
  await page.getByRole('link', { name: 'Banners & Campaigns', exact: true }).click()
  assert.equal(new URL(page.url()).pathname, '/admin/fragrance-finder')
  page.once('dialog', dialog => dialog.accept()); await fresh.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await fresh.getByRole('switch').getAttribute('aria-checked'), 'true')
  assert.equal(await sweet.getByRole('switch').getAttribute('aria-checked'), 'false')
  await sweet.getByRole('button', { name: 'Save Changes' }).click()
  await sweet.getByText('Sweet preference saved.', { exact: true }).waitFor()
  assert.equal(writes.length, 1); assert.equal(writes[0].key, 'sweet'); assert.equal(preferences[1].active, false)
  await fresh.getByRole('button', { name: 'Change Assignment' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Clear Assignment', exact: true }).click()
  page.once('dialog', prompt => prompt.dismiss()); await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await dialog.count(), 1)
  await dialog.getByRole('button', { name: 'Use Assignment', exact: true }).click()
  await fresh.getByText('No product assigned.', { exact: true }).waitFor()
  await fresh.getByRole('button', { name: 'Save Changes' }).click()
  await fresh.getByText('Fresh preference saved.', { exact: true }).waitFor()
  assert.equal(preferences[0].productId, null)
  await page.waitForFunction(() => [...document.querySelectorAll('.finder-admin-summary strong')].map(node => node.textContent).join(',') === '6,5,5,1')
})

test('three tab returns preserve cards, counts, scroll, assignment selector and unsaved selection', { timeout: 90000 }, async t => {
  const { page, preferences, writes } = await setup(t, { clock: true })
  await page.setViewportSize({ width: 1600, height: 700 })
  const fresh = card(page, 'Fresh'), original = await fresh.elementHandle()
  await fresh.getByRole('switch').click()
  await page.evaluate(() => {
    scrollTo(0, 260); window.__finderFlicker = []
    const first = document.querySelector('.finder-preference')
    new MutationObserver(() => { if (!first.isConnected) window.__finderFlicker.push('cards removed'); if ([...document.querySelectorAll('.finder-admin-summary strong')].some(node => node.textContent === '—')) window.__finderFlicker.push('counts reset') }).observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true })
  })
  const scroll = await page.evaluate(() => scrollY), companion = await page.context().newPage(); await companion.goto('about:blank')
  let gate = null, reads = 0
  await page.route('**/api/v1/admin/fragrance-finder', async route => {
    if (!gate) return route.fallback(); const held = gate; reads++; await held.promise
    await route.fulfill({ json: { data: preferences } }).catch(() => {})
  })
  for (let turn = 0; turn < 3; turn++) {
    await page.clock.fastForward(1100); gate = deferred(); const before = reads
    await companion.bringToFront(); await page.bringToFront()
    // Headless Chromium may keep tabs visible; include the headed event burst.
    await page.evaluate(() => { dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    await page.locator('.finder-admin-grid[aria-busy="true"]').waitFor()
    await page.evaluate(() => { dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    assert.equal(await original.evaluate(node => node.isConnected), true); assert.equal(await page.evaluate(() => scrollY), scroll)
    assert.equal(await fresh.getByRole('switch').getAttribute('aria-checked'), 'false'); assert.equal(reads - before, 1)
    const pending = gate; gate = null; pending.release(); await page.locator('.finder-admin-grid[aria-busy="false"]').waitFor()
  }
  assert.deepEqual(await page.evaluate(() => window.__finderFlicker), [])
  await fresh.getByRole('button', { name: 'Change Assignment' }).click()
  const dialog = page.getByRole('dialog')
  await page.clock.fastForward(300)
  await dialog.getByRole('button', { name: 'Select Heer', exact: true }).click()
  await dialog.getByRole('searchbox', { name: 'Search products' }).fill('Extra')
  await page.clock.fastForward(61000)
  await page.locator('.finder-admin-grid[aria-busy="false"]').waitFor()
  assert.equal(await dialog.getByRole('searchbox', { name: 'Search products' }).inputValue(), 'Extra')
  await dialog.locator('.finder-selection-preview').getByText('Heer', { exact: true }).waitFor()
  assert.equal(await fresh.getByRole('switch').getAttribute('aria-checked'), 'false'); assert.equal(writes.length, 0)
})

test('background saved changes mark a conflict without overwriting a local draft; cancel loads latest values', { timeout: 60000 }, async t => {
  const { page, preferences, writes } = await setup(t, { clock: true })
  const fresh = card(page, 'Fresh')
  await fresh.getByRole('switch').click()
  preferences[0].updatedAt = '2026-12-01T03:00:00.000000Z'; preferences[0].active = false
  await page.clock.fastForward(1100); await page.evaluate(() => dispatchEvent(new Event('focus')))
  await fresh.getByRole('alert').filter({ hasText: 'Saved configuration changed' }).waitFor()
  assert.equal(await fresh.getByRole('button', { name: 'Save Changes' }).isDisabled(), true)
  assert.equal(await fresh.getByRole('switch').getAttribute('aria-checked'), 'false')
  page.once('dialog', prompt => prompt.accept()); await fresh.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await fresh.getByRole('button', { name: 'Save Changes' }).isDisabled(), true)
  assert.equal(await fresh.getByRole('alert').count(), 0); assert.equal(writes.length, 0)
})

test('inactive, unavailable, unassigned and expired-price displays keep configuration separate from recommendation eligibility', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t, { clock: true, variant: ({ preferences }) => {
    preferences[0].assignedProduct.availability = 'out_of_stock'
    preferences[1].active = false
    preferences[2].productId = null; preferences[2].assignedProduct = null
    preferences[3].assignedProduct.assignmentEligible = false; preferences[3].assignedProduct.status = 'Archived'; preferences[3].assignedProduct.active = false
    preferences[4].assignedProduct.validUntil = new Date(Date.now() + 2000).toISOString()
  } })
  await card(page, 'Fresh').getByText('Out of stock', { exact: true }).waitFor()
  assert((await card(page, 'Fresh').locator('.finder-eligibility').innerText()).includes('Eligible for recommendation'))
  assert((await card(page, 'Sweet').locator('.finder-eligibility').innerText()).includes('Inactive preference'))
  await card(page, 'Woody').getByText('No product assigned.', { exact: true }).waitFor()
  assert((await card(page, 'Oud').locator('.finder-eligibility').innerText()).includes('not eligible'))
  await page.clock.fastForward(2200)
  await card(page, 'Spicy').getByText('Price unavailable', { exact: true }).waitFor()
  assert.deepEqual(await page.locator('.finder-admin-summary strong').allTextContents(), ['6', '5', '5', '1']); assert.equal(writes.length, 0)
})

test('assignment modal fits mobile, contains keyboard focus and failure restores independent controls', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t)
  await page.setViewportSize({ width: 390, height: 844 })
  const fresh = card(page, 'Fresh'), sweet = card(page, 'Sweet')
  await fresh.getByRole('button', { name: 'Change Assignment' }).click()
  const dialog = page.getByRole('dialog'); await dialog.getByRole('button', { name: 'Select Heer', exact: true }).click()
  await capture(page, 'assignment-mobile')
  const box = await dialog.boundingBox(); assert(box.width <= 390); assert(box.height <= 844)
  await dialog.getByRole('button', { name: 'Use Assignment', exact: true }).focus(); await page.keyboard.press('Tab')
  assert.equal(await dialog.getByRole('button', { name: 'Close assignment selector' }).evaluate(node => node === document.activeElement), true)
  await dialog.getByRole('button', { name: 'Use Assignment', exact: true }).click()
  await page.route('**/api/v1/admin/fragrance-finder/fresh', route => route.fulfill({ status: 409, json: { error: { code: 'FINDER_CHANGED', message: 'This preference changed. Cancel to reload its saved configuration before trying again.' } } }))
  await fresh.getByRole('button', { name: 'Save Changes' }).click()
  await fresh.getByRole('alert').filter({ hasText: 'Cancel to reload' }).waitFor()
  assert.equal(await fresh.getByRole('button', { name: 'Cancel', exact: true }).isEnabled(), true)
  assert.equal(await sweet.getByRole('switch').isEnabled(), true)
  assert.equal(writes.length, 0)
})

test('temporary background failure retains cards; permission failure removes protected data', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t, { clock: true })
  const original = await card(page, 'Fresh').elementHandle()
  await page.route('**/api/v1/admin/fragrance-finder', route => route.fulfill({ status: 503, json: { error: { message: 'Fixture service temporarily unavailable.' } } }))
  await page.clock.fastForward(1100); await page.evaluate(() => dispatchEvent(new Event('focus')))
  await page.getByRole('alert').filter({ hasText: 'temporarily unavailable' }).waitFor()
  assert.equal(await original.evaluate(node => node.isConnected), true)
  assert.equal((await page.locator('.finder-admin-summary').innerText()).includes('—'), false)
  await page.route('**/api/v1/admin/fragrance-finder', route => route.fulfill({ status: 403, json: { error: { code: 'PERMISSION_DENIED', message: 'Permission revoked.' } } }))
  await page.clock.fastForward(1100); await page.evaluate(() => dispatchEvent(new Event('focus')))
  await page.getByRole('alert').filter({ hasText: 'permission' }).waitFor()
  assert.equal(await page.getByRole('article').count(), 0); assert.equal(writes.length, 0)
})

test('a delayed background snapshot cannot overwrite a newly saved preference', { timeout: 60000 }, async t => {
  const { page, preferences, writes } = await setup(t, { clock: true })
  const fresh = card(page, 'Fresh'), old = structuredClone(preferences), held = deferred(), started = deferred(), completed = deferred()
  let intercepted = false
  await page.route('**/api/v1/admin/fragrance-finder', async route => {
    if (intercepted) return route.fallback()
    intercepted = true; started.release(); await held.promise
    await route.fulfill({ json: { data: old } }).catch(() => {}); completed.release()
  })
  await fresh.getByRole('switch').click()
  await page.clock.fastForward(1100); await page.evaluate(() => dispatchEvent(new Event('focus')))
  await started.promise
  await fresh.getByRole('button', { name: 'Save Changes' }).click()
  await fresh.getByText('Fresh preference saved.', { exact: true }).waitFor()
  await page.locator('.finder-admin-grid[aria-busy="false"]').waitFor()
  held.release(); await completed.promise
  assert.equal(await fresh.getByRole('switch').getAttribute('aria-checked'), 'false')
  assert.equal(await fresh.getByRole('button', { name: 'Save Changes' }).isDisabled(), true)
  assert.deepEqual(await page.locator('.finder-admin-summary strong').allTextContents(), ['6', '6', '5', '0'])
  assert.equal(writes.length, 1)
})
