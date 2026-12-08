import assert from 'node:assert/strict'
import test from 'node:test'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const articles = Array.from({ length: 12 }, (_, index) => ({
  id: `article-${index}`, title: `Fixture fragrance story ${index + 1}`, slug: `story-${index}`,
  author: 'Fixture Editorial', authorId: 'author-1', category: 'Education', categoryId: 'category-1',
  imageUrl: null, imageAlt: 'Fixture photography', status: ['published', 'draft', 'changes'][index % 3],
  publishedAt: index % 3 === 1 ? null : '2026-10-11T14:55:22.683Z', updatedAt: '2026-12-01T15:00:00Z',
  viewPath: index % 3 === 1 ? null : `/blogs/story-${index}`,
  editUrl: `http://127.0.0.1:3333/intent/edit/id=article-${index};type=blogPost`,
}))

async function setup(t, { empty = false, clock = false, permissions = ['blogs.manage'] } = {}) {
  const admin = { paths: [], session: { authenticated: true, csrfToken: 'fixture-csrf', identity: { id: 'fixture-editor', email: 'editor@example.invalid' }, administrator: { userId: 'fixture-editor', name: 'Fixture Editor', role: 'Admin', roleKey: 'admin', permissions } } }
  const { page } = await pageFixture(t, { admin })
  if (clock) await page.clock.install()
  const state = { calls: [], gates: [], denied: false, fail: false }
  t.after(() => { for (const release of state.gates) release() })
  let gate
  state.hold = () => { gate = new Promise(resolve => { state.gates.push(resolve) }) }
  state.release = () => { for (const release of state.gates.splice(0)) release(); gate = undefined }
  await page.route('**/api/v1/admin/blogs?**', async route => {
    const query = new URL(route.request().url()).searchParams
    state.calls.push({ method: route.request().method(), query: query.toString() })
    if (gate) await gate
    if (state.denied) return route.fulfill({ status: 403, json: { error: { code: 'PERMISSION_DENIED', message: 'Permission denied.' } } })
    if (state.fail) return route.fulfill({ status: 503, json: { error: { code: 'SANITY_READ_UNAVAILABLE', message: 'Sanity editorial reads are temporarily unavailable.' } } })
    const rows = empty ? [] : articles
    let items = rows.filter(row => (!query.get('search') || row.title.toLowerCase().includes(query.get('search').toLowerCase())) && (query.get('status') === 'all' || row.status === query.get('status')) && (!query.get('author') || row.authorId === query.get('author')) && (!query.get('category') || row.categoryId === query.get('category')))
    if (query.get('sort')?.startsWith('title_')) items = [...items].sort((a, b) => a.title.localeCompare(b.title) * (query.get('sort') === 'title_desc' ? -1 : 1))
    const total = items.length, pageNumber = Number(query.get('page')), pageSize = Number(query.get('pageSize'))
    return route.fulfill({ json: { data: { items: items.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), summary: empty ? { total: 0, published: 0, drafts: 0, unpublishedChanges: 0 } : { total: 12, published: 8, drafts: 4, unpublishedChanges: 4 },
      facets: { authors: [{ id: 'author-1', name: 'Fixture Editorial' }], categories: [{ id: 'category-1', name: 'Education' }] },
      pagination: { page: pageNumber, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      connection: { status: 'connected', projectId: '6n1y88j4', dataset: 'production', checkedAt: '2026-12-03T00:00:00Z' }, studio: { baseUrl: 'http://127.0.0.1:3333', createUrl: 'http://127.0.0.1:3333/intent/create/type=blogPost' },
    } } })
  })
  await page.goto(`${origin}/admin/blogs`)
  await page.getByRole('heading', { name: 'Blogs & Scent Journal', exact: true, level: 1 }).waitFor()
  return { page, state }
}

test('editorial dashboard displays native states, authoritative statistics, filters, pagination and safe Studio links', async t => {
  const { page, state } = await setup(t)
  await page.getByRole('table').waitFor()
  assert.deepEqual(await page.locator('.blogs-summary strong').allTextContents(), ['12', '8', '4', '4'])
  assert.equal(await page.getByRole('link', { name: 'Create Blog', exact: true }).getAttribute('href'), 'http://127.0.0.1:3333/intent/create/type=blogPost')
  assert.equal(await page.getByRole('link', { name: 'Edit in Sanity', exact: true }).first().getAttribute('rel'), 'noopener noreferrer')
  assert.equal(await page.getByRole('link', { name: 'View Article', exact: true }).count(), 8)
  assert.equal(await page.getByText('Published version remains public', { exact: true }).count(), 4)
  await page.getByRole('combobox', { name: 'Publication status', exact: true }).selectOption('draft')
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 4)
  assert.equal(await page.getByRole('link', { name: 'View Article', exact: true }).count(), 0)
  assert.equal(await page.locator('.blogs-summary strong').first().innerText(), '12')
  await page.getByRole('button', { name: 'Reset Filters', exact: true }).click()
  await page.getByRole('searchbox', { name: 'Search article title', exact: true }).fill('story 12')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1)
  await page.getByRole('combobox', { name: 'Author', exact: true }).selectOption('author-1')
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('category-1')
  await page.getByRole('button', { name: 'Reset Filters', exact: true }).click()
  await page.getByRole('combobox', { name: 'Articles per page', exact: true }).selectOption('10')
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 10)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 2)
  assert.ok(state.calls.every(call => call.method === 'GET'))
})

test('three focus revalidations preserve the table, statistics, scroll, filters and unsubmitted search; errors retain data', async t => {
  const { page, state } = await setup(t, { clock: true })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('table').waitFor()
  await page.getByRole('searchbox', { name: 'Search article title', exact: true }).fill('unsaved search text')
  await page.evaluate(() => window.scrollTo(0, 350))
  const scroll = await page.evaluate(() => window.scrollY)
  for (let index = 0; index < 3; index++) {
    await page.clock.runFor(16000)
    state.hold()
    const count = state.calls.length
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    await page.waitForFunction(() => document.querySelector('.blogs-refresh')?.textContent.includes('Updating'))
    assert.equal(state.calls.length, count + 1)
    assert.equal(await page.locator('tbody tr').count(), 12)
    assert.deepEqual(await page.locator('.blogs-summary strong').allTextContents(), ['12', '8', '4', '4'])
    assert.equal(await page.getByText('Loading articles…', { exact: true }).count(), 0)
    assert.equal(await page.getByRole('searchbox').inputValue(), 'unsaved search text')
    assert.equal(await page.evaluate(() => window.scrollY), scroll)
    state.release()
    await page.waitForFunction(() => !document.querySelector('.blogs-refresh')?.textContent.includes('Updating'))
  }
  state.fail = true
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
  await page.getByRole('alert').waitFor()
  assert.equal(await page.locator('tbody tr').count(), 12)
  state.fail = false; state.denied = true
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await page.waitForFunction(() => !document.querySelector('.blogs-list'))
  assert.equal(await page.getByRole('table').count(), 0, 'Authorization loss clears private records')
})

test('responsive cards/rows have no page overflow; empty data differs from no matches', async t => {
  const { page } = await setup(t)
  await page.getByRole('table').waitFor()
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    const thumbnail = await page.locator('.blogs-thumbnail').first().boundingBox()
    assert.equal(thumbnail.width, 64); assert.equal(thumbnail.height, 64)
  }
  await page.getByRole('searchbox').fill('No possible match')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByText('No articles match these filters', { exact: true }).waitFor()
  const empty = await setup(t, { empty: true })
  await empty.page.getByText('No articles in Sanity yet', { exact: true }).waitFor()
})
