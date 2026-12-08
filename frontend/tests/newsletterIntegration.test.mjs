// Regression coverage for feature retirement. Database fixtures are not changed.
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = file => readFileSync(path.join(root, 'src', file), 'utf8')

test('Newsletter application references are removed without changing remaining privacy protections or contact controls', () => {
  for (const file of ['components/layout/Footer.tsx', 'admin/AdminRoutes.tsx', 'admin/adminConfig.ts', 'admin/AdminSettingsPage.tsx', 'services/publicSettingsMapper.ts', 'services/sanityContentService.ts', 'types/admin.ts']) assert.doesNotMatch(source(file), /newsletter/i, file)
  for (const file of ['admin/AdminNewsletterPage.tsx', 'services/adminNewsletterApi.ts', 'services/newsletterService.ts', 'services/newsletterResponse.ts']) assert.equal(existsSync(path.join(root, 'src', file)), false)
  const privacy = source('pages/PrivacyPolicyPage.tsx')
  assert.doesNotMatch(privacy, /newsletter|unsubscribe/i)
  for (const label of ['Account Credentials and Profiles', 'Order and Delivery Information', 'Customer Concierge Inquiries', 'Data Retention and Customer Rights']) assert(privacy.includes(label))
})

test('Footer is balanced on desktop, tablet and mobile with retained links and no subscription UI or calls', { timeout: 60000 }, async t => {
  const { page } = await pageFixture(t), newsletterRequests = []
  page.context().on('request', request => { if (/newsletter/i.test(request.url())) newsletterRequests.push(request.url()) })
  await page.goto(`${origin}/shop`, { waitUntil: 'domcontentloaded' })
  const footer = page.locator('footer')
  await footer.getByRole('link', { name: 'Get in Touch', exact: true }).waitFor()
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    await footer.scrollIntoViewIfNeeded()
    assert.equal(await footer.locator('form,input').count(), 0)
    assert.equal(await page.getByText('Be the First to Discover', { exact: true }).count(), 0)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    for (const heading of ['Shop', 'Explore', 'Customer Care', 'Contact']) await footer.getByRole('heading', { name: heading, exact: true }).waitFor()
    const boxes = await footer.locator(':scope > div').first().locator(':scope > *').evaluateAll(nodes => nodes.map(node => { const rect = node.getBoundingClientRect(); return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom } }))
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert(boxes[i].right <= boxes[j].x + 1 || boxes[j].right <= boxes[i].x + 1 || boxes[i].bottom <= boxes[j].y + 1 || boxes[j].bottom <= boxes[i].y + 1, `footer columns do not overlap at ${width}px`)
    if (width === 1440) assert.equal(new Set(boxes.map(box => box.y)).size, 1)
    if (process.env.RF_NEWSLETTER_REMOVAL_SCREENSHOTS) await footer.screenshot({ path: path.join(process.env.RF_NEWSLETTER_REMOVAL_SCREENSHOTS, `footer-${width}.png`) })
  }
  assert.equal(await footer.getByRole('link', { name: 'Privacy Policy', exact: true }).getAttribute('href'), '/privacy-policy')
  assert.equal(await footer.getByRole('link', { name: 'Get in Touch', exact: true }).getAttribute('href'), '/contact')
  assert.deepEqual(newsletterRequests, [])
})

test('removed Admin location falls back safely; Contact Messages remains accessible', { timeout: 60000 }, async t => {
  const admin = { session: { authenticated: true, csrfToken: 'fixture-csrf', identity: { id: 'fixture-owner', email: 'owner@example.invalid' }, administrator: { userId: 'fixture-owner', name: 'Owner', role: 'Admin', roleKey: 'admin', permissions: ['*'] } } }
  const { page } = await pageFixture(t, { admin }), newsletterRequests = []
  page.context().on('request', request => { if (/\/api\/.*newsletter/i.test(request.url())) newsletterRequests.push(request.url()) })
  await page.route('**/api/v1/admin/contact-messages**', route => route.fulfill({ json: { data: { items: [], total: 0, page: 1, pageSize: 20 } } }))
  await page.goto(`${origin}/admin/newsletter`, { waitUntil: 'domcontentloaded' })
  await page.waitForURL('**/admin/dashboard')
  assert.equal(await page.getByRole('link', { name: 'Newsletter List', exact: true }).count(), 0)
  await page.getByRole('link', { name: 'Contact Messages', exact: true }).click()
  await page.getByRole('heading', { name: 'Contact Messages', exact: true, level: 1 }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/admin/contact-messages')
  assert.deepEqual(newsletterRequests, [])
})
