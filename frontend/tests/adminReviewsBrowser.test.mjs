import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const productId = 'eebd4733-cb2a-450d-a599-0884701f24cb'
const rows = () => Array.from({ length: 12 }, (_, i) => ({
  id: `90000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, productId,
  name: `Fixture Reviewer ${i + 1}`, city: i % 2 ? 'Karachi' : '', product: 'Fixture perfume', productImage: '/fixture.webp', productStatus: 'Published', productActive: true,
  rating: i % 5 + 1, text: `Original customer review ${i + 1}. This exact feedback must never be rewritten.`, status: ['Pending', 'Approved', 'Rejected'][i % 3], featured: false,
  createdAt: `2026-11-${String(i + 1).padStart(2, '0')}T10:00:00Z`, updatedAt: '2026-12-01T00:00:00.123456Z',
}))
function counts(reviews) {
  const approved = reviews.filter(row => row.status === 'Approved')
  return { total: reviews.length, pending: reviews.filter(row => row.status === 'Pending').length, approved: approved.length, rejected: reviews.filter(row => row.status === 'Rejected').length, averageRating: approved.length ? approved.reduce((sum, row) => sum + row.rating, 0) / approved.length : null }
}
const deferred = () => { let release; const promise = new Promise(resolve => { release = resolve }); return { promise, release } }
async function capture(page, name) {
  if (process.env.RF_REVIEWS_SCREENSHOT_DIR) await page.screenshot({ path: path.join(process.env.RF_REVIEWS_SCREENSHOT_DIR, `${name}.png`), fullPage: name === 'listing-desktop' })
}
async function setup(t, { empty = false, clock = false, permissions = ['reviews.manage'] } = {}) {
  const admin = { paths: [], session: { authenticated: true, csrfToken: 'fixture-csrf', identity: { id: 'fixture-admin', email: 'admin@example.invalid' }, administrator: { userId: 'fixture-admin', name: 'Fixture Admin', role: 'Admin', roleKey: 'admin', permissions } } }
  const { page } = await pageFixture(t, { admin })
  const reviews = empty ? [] : rows(), calls = [], writes = []
  if (clock) await page.clock.install()
  page.setDefaultTimeout(12000)
  await page.route('**/api/v1/admin/**', async route => {
    const req = route.request(), url = new URL(req.url()), body = req.method() === 'GET' ? undefined : req.postDataJSON()
    calls.push({ path: url.pathname, query: url.searchParams.toString(), method: req.method(), body })
    const reply = data => route.fulfill({ json: { data } })
    if (!url.pathname.startsWith('/api/v1/admin/reviews')) return route.fulfill({ status: 503, json: { error: { message: 'Unrelated fixture endpoint unavailable.' } } })
    if (url.pathname.endsWith('/summary')) return reply(counts(reviews))
    if (url.pathname.endsWith('/products')) {
      const items = 'Fixture perfume'.toLowerCase().includes((url.searchParams.get('search') || '').toLowerCase()) ? [{ id: productId, name: 'Fixture perfume' }] : []
      return reply({ items, total: items.length, page: 1, pageSize: 10 })
    }
    if (url.pathname.endsWith('/reviews')) {
      let items = reviews.filter(row => (!url.searchParams.get('status') || row.status === url.searchParams.get('status')) && (!url.searchParams.get('rating') || row.rating === Number(url.searchParams.get('rating'))) && (!url.searchParams.get('productId') || row.productId === url.searchParams.get('productId')) && (!url.searchParams.get('search') || `${row.name} ${row.text}`.toLowerCase().includes(url.searchParams.get('search').toLowerCase())))
      const sort = url.searchParams.get('sort')
      items = [...items].sort((a, b) => sort === 'rating_high' ? b.rating - a.rating : sort === 'rating_low' ? a.rating - b.rating : a.createdAt.localeCompare(b.createdAt) * (sort === 'oldest' ? 1 : -1))
      const pageNumber = Number(url.searchParams.get('page')), pageSize = Number(url.searchParams.get('pageSize')), total = items.length
      return reply({ items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), total, page: pageNumber, pageSize })
    }
    const review = reviews.find(row => url.pathname.endsWith(row.id))
    if (!review) return route.fulfill({ status: 404, json: { error: { message: 'Review not found.' } } })
    if (req.method() === 'GET') return reply({ ...review, moderationHistoryAvailable: true, moderationHistory: review.status === 'Pending' ? [] : [{ action: review.status === 'Approved' ? 'review.approve' : 'review.reject', createdAt: '2026-12-01T01:00:00Z' }] })
    writes.push({ body, method: req.method() })
    if (req.method() === 'PUT') { Object.assign(review, { status: body.status, updatedAt: '2026-12-01T02:00:00.123456Z' }); return reply(review) }
    if (req.method() === 'DELETE') { reviews.splice(reviews.indexOf(review), 1); return reply({ id: review.id, removed: true }) }
    return route.abort()
  })
  await page.goto(`${origin}/admin/reviews`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('heading', { name: 'Customer Reviews', exact: true, level: 1 }).waitFor()
  return { page, reviews, calls, writes, admin }
}

test('populated listing, approved-only statistics, search, product selection, rating, sorting and reset', { timeout: 60000 }, async t => {
  const { page, reviews, calls, writes } = await setup(t)
  await page.getByRole('table').waitFor()
  await page.setViewportSize({ width: 1720, height: 1000 })
  assert.equal(await page.getByRole('searchbox', { name: 'Search reviewer or review text' }).evaluate(node => getComputedStyle(node).borderWidth), '0px')
  await capture(page, 'listing-desktop')
  assert.equal(await page.locator('tbody tr').count(), 12)
  assert.equal(await page.locator('.review-summary strong').first().innerText(), '12')
  assert.equal(await page.locator('.review-summary strong').last().innerText(), `${counts(reviews).averageRating.toFixed(2)} / 5`)
  await page.getByRole('combobox', { name: 'Moderation status' }).selectOption('Pending')
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 4)
  assert.equal(await page.locator('.review-summary strong').first().innerText(), '12')
  await page.getByRole('button', { name: 'Reset Filters' }).click()
  await page.getByRole('searchbox', { name: 'Search reviewer or review text' }).fill('Reviewer 11')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1)
  await page.getByRole('button', { name: 'Reset Filters' }).click()
  await page.getByRole('searchbox', { name: 'Filter by product' }).fill('Fixture')
  await page.getByRole('button', { name: 'Fixture perfume', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: 'Clear product filter' }).count(), 1)
  await page.getByRole('radio', { name: /5 stars$/ }).check()
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 2)
  await page.getByRole('combobox', { name: 'Sort reviews' }).selectOption('rating_low')
  await page.locator('.review-list[aria-busy="false"]').waitFor()
  await page.getByRole('button', { name: 'Reset Filters' }).click()
  await page.getByRole('combobox', { name: 'Reviews per page' }).selectOption('10')
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 10)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 2)
  await page.getByRole('button', { name: 'Reset Filters' }).click()
  assert.equal(await page.getByRole('searchbox', { name: 'Filter by product' }).inputValue(), '')
  assert.equal(await page.getByRole('combobox', { name: 'Sort reviews' }).inputValue(), 'newest')
  assert.equal(await page.getByRole('radio', { name: 'All ratings' }).isChecked(), true)
  assert(calls.some(call => call.query.includes('productId='))); assert.equal(writes.length, 0)
})

test('read-only detail, audit activity and explicit confirmed moderation preserve original feedback', { timeout: 60000 }, async t => {
  const { page, reviews, writes } = await setup(t)
  await page.getByRole('button', { name: 'View review by Fixture Reviewer 1', exact: true }).click()
  const dialog = page.getByRole('dialog')
  assert.equal(await dialog.locator('input,textarea').count(), 0)
  assert.equal(await dialog.locator('.review-original').innerText(), reviews[0].text)
  await dialog.getByText('No recorded moderation activity.', { exact: true }).waitFor()
  await dialog.getByText('Purchase verification and moderation reasons are not recorded', { exact: false }).waitFor()
  page.once('dialog', confirmation => confirmation.dismiss())
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click()
  assert.equal(writes.length, 0)
  const original = { name: reviews[0].name, rating: reviews[0].rating, text: reviews[0].text }
  page.once('dialog', confirmation => confirmation.accept())
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click()
  await dialog.getByText('Review approved', { exact: true }).waitFor()
  await capture(page, 'review-details')
  assert.deepEqual(writes[0].body, { status: 'Approved', expectedUpdatedAt: '2026-12-01T00:00:00.123456Z' })
  assert.deepEqual({ name: reviews[0].name, rating: reviews[0].rating, text: reviews[0].text }, original)
  assert.equal(reviews[0].rating, 1, 'low rating was approved only after explicit moderation')
  assert.equal(await dialog.getByRole('switch', { name: 'Featured review' }).count(), 0)
  await dialog.getByText('Manage homepage curation in Testimonials', { exact: false }).waitFor()
  page.once('dialog', confirmation => confirmation.accept())
  await dialog.getByRole('button', { name: 'Reject', exact: true }).click()
  await dialog.getByText('Review rejected', { exact: true }).waitFor()
  assert.equal(writes[1].body.status, 'Rejected')
  page.once('dialog', confirmation => confirmation.accept())
  await dialog.getByRole('button', { name: 'Remove Review', exact: true }).click()
  await page.getByText('Review removed.', { exact: true }).waitFor()
  assert.equal(writes[2].method, 'DELETE')
  assert.equal(await page.getByRole('dialog').count(), 0)
})

test('initial empty database differs from filtered no-match results', { timeout: 60000 }, async t => {
  const { page } = await setup(t, { empty: true })
  await page.getByText('No reviews yet', { exact: true }).waitFor()
  assert.equal(await page.locator('.review-summary strong').last().innerText(), 'No ratings')
  const populated = await setup(t)
  await populated.page.getByRole('searchbox', { name: 'Search reviewer or review text' }).fill('Nobody')
  await populated.page.getByRole('button', { name: 'Search', exact: true }).click()
  await populated.page.getByText('No reviews match these filters', { exact: true }).waitFor()
  assert.equal(await populated.page.locator('.review-summary strong').first().innerText(), '12')
})

test('three browser-tab returns retain table, counts, filters, scroll and open detail without duplicate reads', { timeout: 90000 }, async t => {
  const { page, reviews, writes } = await setup(t, { clock: true })
  await page.setViewportSize({ width: 1600, height: 700 })
  await page.locator('.review-list[aria-busy="false"]').waitFor()
  const table = await page.getByRole('table').elementHandle()
  await page.getByRole('searchbox', { name: 'Search reviewer or review text' }).fill('Unsaved search')
  await page.evaluate(() => {
    scrollTo(0, 280); window.__reviewFlicker = []
    const table = document.querySelector('.review-table')
    new MutationObserver(() => { if (!table.isConnected) window.__reviewFlicker.push('table removed'); if ([...document.querySelectorAll('.review-summary strong')].some(node => node.textContent === '—')) window.__reviewFlicker.push('counts cleared') }).observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true })
  })
  const scroll = await page.evaluate(() => scrollY)
  const companion = await page.context().newPage(); await companion.goto('about:blank')
  let gate = null, reads = 0
  await page.route('**/api/v1/admin/reviews**', async route => {
    const url = new URL(route.request().url()), held = gate
    if (!held || (!url.pathname.endsWith('/reviews') && !url.pathname.endsWith('/summary'))) return route.fallback()
    reads++; await held.promise
    return route.fulfill({ json: { data: url.pathname.endsWith('/summary') ? counts(reviews) : { items: reviews, total: reviews.length, page: 1, pageSize: 20 } } }).catch(() => {})
  })
  for (let i = 0; i < 3; i++) {
    await page.clock.fastForward(1100); gate = deferred(); const before = reads
    await companion.bringToFront(); await page.bringToFront()
    // Headless tabs can stay visible; also reproduce the headed focus/visibility burst.
    await page.evaluate(() => { dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    await page.locator('.review-list[aria-busy="true"]').waitFor()
    await page.evaluate(() => { dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    assert.equal(await table.evaluate(node => node.isConnected), true)
    assert.equal(await page.evaluate(() => scrollY), scroll)
    assert.equal(await page.getByRole('searchbox', { name: 'Search reviewer or review text' }).inputValue(), 'Unsaved search')
    assert.equal(reads - before, 2)
    const pending = gate; gate = null; pending.release(); await page.locator('.review-list[aria-busy="false"]').waitFor()
  }
  assert.deepEqual(await page.evaluate(() => window.__reviewFlicker), [])
  await page.getByRole('button', { name: 'View review by Fixture Reviewer 2', exact: true }).click()
  await page.getByRole('dialog').locator('.collection-modal-content').evaluate(node => { node.scrollTop = 140 })
  const detailScroll = await page.getByRole('dialog').locator('.collection-modal-content').evaluate(node => node.scrollTop)
  await page.clock.fastForward(61000)
  await page.locator('.review-list[aria-busy="false"]').waitFor()
  assert.equal(await page.getByRole('dialog').count(), 1)
  assert.equal(await page.getByRole('dialog').locator('.collection-modal-content').evaluate(node => node.scrollTop), detailScroll)
  assert.equal(writes.length, 0)
})

test('mobile layout fits viewport and modal keyboard focus remains contained', { timeout: 60000 }, async t => {
  const { page } = await setup(t)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('table').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await capture(page, 'listing-mobile')
  await page.getByRole('button', { name: 'View review by Fixture Reviewer 1', exact: true }).click()
  const dialog = page.getByRole('dialog')
  const box = await dialog.boundingBox(); assert(box.width <= 390); assert(box.height <= 844)
  await capture(page, 'review-details-mobile')
  await dialog.getByRole('button', { name: 'Approve', exact: true }).focus(); await page.keyboard.press('Tab')
  assert.equal(await dialog.getByRole('button', { name: 'Close review', exact: true }).evaluate(node => node === document.activeElement), true)
  await page.keyboard.press('Escape'); assert.equal(await page.getByRole('dialog').count(), 0)
})

test('expired authorization clears cached protected review content', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t, { clock: true })
  await page.locator('.review-list[aria-busy="false"]').waitFor()
  await page.route('**/api/v1/admin/reviews**', route => route.fulfill({ status: 403, json: { error: { code: 'PERMISSION_DENIED', message: 'No permission.' } } }))
  await page.clock.fastForward(1100); await page.evaluate(() => dispatchEvent(new Event('focus')))
  await page.getByRole('alert').filter({ hasText: 'permission' }).waitFor()
  assert.equal(await page.getByRole('table').count(), 0); assert.equal(await page.locator('.review-summary').count(), 0); assert.equal(writes.length, 0)
})

test('obsolete background response and temporary errors do not replace the accepted filtered snapshot', { timeout: 60000 }, async t => {
  const { page, reviews, writes } = await setup(t, { clock: true })
  await page.locator('.review-list[aria-busy="false"]').waitFor()
  const held = deferred(), started = deferred(), completed = deferred()
  await page.route('**/api/v1/admin/reviews?**', async route => {
    const url = new URL(route.request().url())
    if (url.searchParams.get('status') === 'Approved') return route.fallback()
    started.release(); await held.promise
    await route.fulfill({ json: { data: { items: [{ ...reviews[0], name: 'Obsolete reviewer' }], total: 1, page: 1, pageSize: 20 } } }).catch(() => {})
    completed.release()
  })
  await page.clock.fastForward(1100); await page.evaluate(() => dispatchEvent(new Event('focus')))
  await started.promise
  await page.getByRole('combobox', { name: 'Moderation status' }).selectOption('Approved')
  await page.locator('.review-list[aria-busy="false"]').waitFor()
  assert.equal(await page.locator('tbody tr').count(), 4)
  held.release(); await completed.promise
  assert.equal(await page.getByText('Obsolete reviewer', { exact: true }).count(), 0)
  const table = await page.getByRole('table').elementHandle()
  await page.route('**/api/v1/admin/reviews**', route => route.fulfill({ status: 503, json: { error: { message: 'Fixture service temporarily unavailable.' } } }))
  await page.clock.fastForward(1100); await page.evaluate(() => dispatchEvent(new Event('focus')))
  await page.getByRole('alert').filter({ hasText: 'temporarily unavailable' }).waitFor()
  assert.equal(await table.evaluate(node => node.isConnected), true)
  assert.equal(await page.locator('tbody tr').count(), 4)
  assert.equal((await page.locator('.review-summary').innerText()).includes('—'), false)
  assert.equal(writes.length, 0)
})

test('moderation conflicts show a specific error and restore controls without changing customer feedback', { timeout: 60000 }, async t => {
  const { page, writes } = await setup(t)
  await page.getByRole('button', { name: 'View review by Fixture Reviewer 1', exact: true }).click()
  const dialog = page.getByRole('dialog'), original = await dialog.locator('.review-original').innerText()
  await page.route('**/api/v1/admin/reviews/*', route => route.request().method() === 'PUT' ? route.fulfill({ status: 409, json: { error: { code: 'REVIEW_CHANGED', message: 'This review changed. Reopen it before moderating again.' } } }) : route.fallback())
  page.once('dialog', confirmation => confirmation.accept())
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click()
  await dialog.getByRole('alert').filter({ hasText: 'Reopen it' }).waitFor()
  assert.equal(await dialog.getByRole('button', { name: 'Approve', exact: true }).isEnabled(), true)
  assert.equal(await dialog.getByRole('button', { name: 'Close', exact: true }).isEnabled(), true)
  assert.equal(await dialog.locator('.review-original').innerText(), original)
  assert.equal(writes.length, 0)
})
