import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'
import { policyPages } from '../../shared/policyPages.js'
import { productId, variantId } from './variantFixtures.mjs'
import { acceptanceDate, policyAcceptanceFixture, installPolicyCutover } from './support/policyAcceptanceFixtures.mjs'

// Explicitly test the previous static release without changing the cutover artifact.
async function holdPolicyDelivery(page) {
  await page.route('**/shared/policyPages.js', async route => {
    const response = await route.fetch()
    const code = await response.text()
    assert.equal((code.match(/publicDeliveryEnabled:\s*true/g) || []).length, 1)
    return route.fulfill({ response, body: code.replace(/publicDeliveryEnabled:\s*true/, 'publicDeliveryEnabled: false') })
  })
}

const body = [{ _type: 'block', _key: 'one', style: 'normal', children: [{ _type: 'span', _key: 'text', text: 'PRIVATE FIXTURE POLICY <script>window.unsafe=true</script>', marks: [] }], markDefs: [] }]
const document = { id: policyPages[0].id, key: policyPages[0].key, path: policyPages[0].path, title: policyPages[0].title, effectiveDate: '2026-12-01', updatedAt: '2026-12-03T01:00:00Z', revision: 'fixture-one', body }
const listing = { items: policyPages.map((page, index) => ({ ...page, cmsStatus: index === 0 ? 'changes' : 'missing', effectiveDate: index === 0 ? '2026-12-01' : null, updatedAt: null, revision: index === 0 ? 'fixture-one' : null, previewAvailable: index === 0, publishedEffectiveDate: index === 0 ? '2026-12-01' : null, editUrl: null, source: 'Static Content' })), summary: { total: 4, published: 1, publishedOnly: 0, draftOnly: 0, unpublishedChanges: 1, missing: 3, drafts: 1, static: 4, cmsSelected: 0, unavailable: 0 }, delivery: { enabled: false, scope: 'server-configuration' }, studio: { baseUrl: 'http://127.0.0.1:3333', editingEnabled: false }, connection: { checkedAt: '2026-12-03T01:00:00Z' } }

test('fixed dashboard, secure text preview and retained background data; unrelated editorial permissions are denied', async t => {
  const admin = { session: { authenticated: true, csrfToken: 'fixture', identity: { id: 'owner', email: 'owner@example.invalid' }, administrator: { userId: 'owner', name: 'Fixture Owner', role: 'Owner', permissions: ['*'] } } }
  const { page } = await pageFixture(t, { admin }); await page.clock.install()
  let reads = 0, failed = false
  await page.route('**/api/v1/admin/policies', route => { reads++; return failed ? route.fulfill({ status: 503, json: { error: { code: 'POLICY_UNAVAILABLE', message: 'Fixture CMS outage' } } }) : route.fulfill({ json: { data: listing } }) })
  await page.route('**/api/v1/admin/policies/*/preview', route => route.fulfill({ json: { data: document } }))
  await page.goto(origin + '/admin/editable-pages')
  await page.locator('.policies-summary').getByText('Published', { exact: true }).waitFor(); await page.getByRole('button', { name: 'Preview Draft', exact: true }).first().click()
  await page.getByRole('heading', { name: 'Preview Draft' }).waitFor()
  await page.getByText(body[0].children[0].text, { exact: true }).waitFor(); assert.equal(await page.evaluate(() => window.unsafe), undefined)
  assert.equal(await page.getByRole('link', { name: 'Edit Policy', exact: true }).count(), 0)
  for (let index = 0; index < 3; index++) {
    await page.clock.runFor(16000); await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })
    await page.waitForFunction(expected => window.document.querySelectorAll('.policies-list tbody tr').length === expected, 4)
    assert.equal(await page.getByRole('dialog').isVisible(), true); assert.equal(await page.getByText('Loading policy details…').count(), 0)
  }
  assert.ok(reads >= 2)
  await page.getByRole('button', { name: 'Close', exact: true }).click(); failed = true
  await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await page.getByText('Fixture CMS outage', { exact: true }).waitFor()
  assert.equal(await page.locator('.policies-list tbody tr').count(), 4)
  admin.session.administrator.permissions = ['seo.manage', 'blogs.manage', 'homepage.manage']
  await page.reload(); await page.getByRole('alert').filter({ hasText: 'Policy access is limited' }).waitFor()
})

test('all existing routes/aliases retain static policies and make no CMS public requests; review snapshots are byte-identical', async t => {
  const { page } = await pageFixture(t); await holdPolicyDelivery(page); const cms = []
  page.on('request', request => { if (request.url().includes('/public/policies/')) cms.push(request.url()) })
  for (const pageDefinition of policyPages) {
    await page.goto(origin + pageDefinition.path); await page.getByRole('heading', { name: pageDefinition.title, exact: true }).waitFor()
    assert.ok(await page.locator('article section').count() > 0)
  }
  for (const [alias, target] of [['/terms','/terms-and-conditions'],['/terms-of-service','/terms-and-conditions'],['/return-policy','/returns-refunds']]) {
    await page.goto(origin + alias); await page.waitForURL(origin + target)
  }
  assert.deepEqual(cms, [])
  const manifest = JSON.parse(await readFile(new URL('../../docs/policy-content-review/manifest.json', import.meta.url), 'utf8'))
  for (const entry of manifest) {
    const raw = (await readFile(new URL('../../'+entry.source, import.meta.url),'utf8')).replaceAll('\r\n','\n'), copy = (await readFile(new URL('../../docs/policy-content-review/'+entry.sourceCopy, import.meta.url),'utf8')).replaceAll('\r\n','\n')
    assert.deepEqual(raw, copy); assert.equal(createHash('sha256').update(raw).digest('hex'), entry.sha256); assert.equal(entry.effectiveDate, null)
  }
})

test('future enabled delivery preserves last successful CMS text with an outage warning, expires its cache, and never restores obsolete static text', async t => {
  const { page } = await pageFixture(t); await page.clock.install()
  let failed = false
  await page.route('**/__policy-fixture', async route => {
    const response = await route.fetch({ url: origin + '/' })
    const html = (await response.text()).replace('/src/main.tsx', '/tests/support/policyDeliveryFixture.tsx')
    return route.fulfill({ contentType: 'text/html', body: html })
  })
  await page.route('**/api/v1/public/policies/privacy-policy', route => failed ? route.fulfill({ status: 503, json: { error: { code: 'POLICY_UNAVAILABLE' } } }) : route.fulfill({ json: { data: document } }))
  await page.goto(origin + '/__policy-fixture', { waitUntil: 'domcontentloaded' }); await page.getByText(body[0].children[0].text, { exact: true }).waitFor()
  assert.equal(await page.evaluate(() => window.unsafe), undefined); failed = true
  await page.clock.runFor(60000); await page.getByRole('alert').filter({ hasText: 'CMS refresh failed' }).waitFor()
  assert.equal(await page.getByText(body[0].children[0].text, { exact: true }).isVisible(), true)
  await page.clock.runFor(250000); await page.getByRole('alert').filter({ hasText: 'Policy content is temporarily unavailable' }).waitFor()
  assert.equal(await page.getByText(body[0].children[0].text, { exact: true }).count(), 0)
  assert.equal(await page.getByText('OBSOLETE STATIC FIXTURE MUST NEVER REPLACE CMS').count(), 0)
})


test('a confirmed missing CMS policy immediately retires previously accepted content without static fallback', async t => {
  const { page } = await pageFixture(t); await page.clock.install()
  let missing = false
  await page.route('**/__policy-fixture', async route => {
    const response = await route.fetch({ url: origin + '/' })
    return route.fulfill({ contentType: 'text/html', body: (await response.text()).replace('/src/main.tsx', '/tests/support/policyDeliveryFixture.tsx') })
  })
  await page.route('**/api/v1/public/policies/privacy-policy', route => missing ? route.fulfill({ status: 404, json: { error: { code: 'POLICY_NOT_FOUND' } } }) : route.fulfill({ json: { data: document } }))
  await page.goto(origin + '/__policy-fixture', { waitUntil: 'domcontentloaded' }); await page.getByText(body[0].children[0].text, { exact: true }).waitFor(); missing = true
  await page.clock.runFor(60000); await page.getByRole('alert').filter({ hasText: 'Policy content is temporarily unavailable' }).waitFor()
  assert.equal(await page.getByText(body[0].children[0].text, { exact: true }).count(), 0)
  assert.equal(await page.getByText('OBSOLETE STATIC FIXTURE MUST NEVER REPLACE CMS').count(), 0)
})


test('dashboard distinguishes native states and warns about a CMS backend paired with a static frontend', async t => {
  const admin = { session: { authenticated: true, csrfToken: 'fixture', identity: { id: 'owner', email: 'owner@example.invalid' }, administrator: { userId: 'owner', name: 'Fixture Owner', role: 'Owner', permissions: ['*'] } } }
  const { page } = await pageFixture(t, { admin }); await holdPolicyDelivery(page)
  const result = structuredClone(listing)
  result.delivery.enabled = true
  result.items[0].source = 'CMS Published'
  result.items[1].cmsStatus = 'published'; result.items[1].source = 'CMS Published'
  result.items[2].cmsStatus = 'draft'; result.items[2].source = 'CMS Unavailable'
  result.items[3].source = 'CMS Unavailable'
  Object.assign(result.summary, { published: 2, publishedOnly: 1, draftOnly: 1, unpublishedChanges: 1, missing: 1, drafts: 2, static: 0, cmsSelected: 2, unavailable: 2 })
  await page.route('**/api/v1/admin/policies', route => route.fulfill({ json: { data: result } }))
  await page.goto(origin + '/admin/editable-pages')
  await page.getByRole('alert').filter({ hasText: 'The website and server use different policy settings' }).waitFor()
  for (const label of ['Published', 'Drafts', 'Unpublished Changes', 'Static Content']) assert.equal(await page.locator('.policies-summary').getByText(label, { exact: true }).count(), 1)
  assert.equal(await page.locator('.policies-list td').getByText('Static Content', { exact: true }).count(), 4)
  assert.equal(await page.locator('.policies-summary').locator('div').filter({ hasText: 'Static Content' }).locator('strong').innerText(), '4')
})

test('local acceptance: complete dated CMS bodies, coordinated copy, aliases and footer/registration/checkout links', { timeout: 120000 }, async t => {
  const fixture = await policyAcceptanceFixture()
  const lineId = JSON.stringify([productId, variantId])
  const saved = { version: 2, state: { items: [{ lineId, productId, variantId, identity: 'canonical', size: '50 ml', quantity: 1 }], selectedLineIds: [lineId] } }
  const { page, orders } = await pageFixture(t, { legacy: saved })
  const transformed = await installPolicyCutover(page, origin, fixture)
  const normalized = text => text.replace(/\s+/g, ' ').trim()
  for (const definition of policyPages) {
    await page.goto(origin + definition.path)
    await page.getByRole('heading', { name: definition.title, exact: true }).waitFor()
    await page.getByText(`Effective date: ${acceptanceDate}`, { exact: true }).waitFor()
    const content = normalized(await page.locator('article').innerText())
    const source = fixture.published.find(d => d._id === definition.id)
    for (const block of source.body) assert(content.includes(normalized(block.children.map(c => c.text).join(''))), definition.key)
    assert.equal(await page.locator('article h2').count(), source.body.filter(b => b.style === 'h2').length)
    assert(!content.includes('PRIVATE DATED PREVIEW:')); assert(!content.includes('97–98%'))
    for (const link of source.body.flatMap(b => b.markDefs).filter(mark => mark._type === 'link')) assert(await page.locator('article a').evaluateAll((links, href) => links.some(a => a.getAttribute('href') === href), link.href))
    const description = await page.locator('meta[name="description"]').getAttribute('content')
    const correction = fixture.corrections.corrections.find(c => c.selector === `policyMetadata[${definition.path}].description`)
    if (correction) assert.equal(description, correction.proposedText)
  }
  for (const [alias, target] of [['/terms','/terms-and-conditions'],['/terms-of-service','/terms-and-conditions'],['/return-policy','/returns-refunds']]) {
    await page.goto(origin + alias); await page.waitForURL(origin + target)
    await page.getByText(`Effective date: ${acceptanceDate}`, { exact: true }).waitFor()
  }
  for (const [label, path] of [['Shipping Policy','/shipping-policy'],['Returns & Exchanges','/returns-refunds'],['Privacy Policy','/privacy-policy'],['Terms & Conditions','/terms-and-conditions']]) {
    const link = page.getByRole('contentinfo').getByRole('link', { name: label, exact: true })
    assert.equal(await link.getAttribute('href'), path); await link.click(); await page.waitForURL(origin + path)
    await page.getByText(`Effective date: ${acceptanceDate}`, { exact: true }).waitFor()
  }
  for (const [label, path] of [['Terms and Conditions','/terms-and-conditions'],['Privacy Policy','/privacy-policy']]) {
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.getByRole('button', { name: 'Sign Up', exact: true }).click()
    const modal = page.getByLabel('Customer account')
    assert.equal(await modal.getByRole('link', { name: label, exact: true }).getAttribute('href'), path)
    await modal.getByRole('link', { name: label, exact: true }).click(); await page.waitForURL(origin + path)
    await page.getByText(`Effective date: ${acceptanceDate}`, { exact: true }).waitFor()
    await modal.waitFor({ state: 'detached' })
  }
  await page.goto(origin + '/checkout'); await page.getByRole('button', { name: 'Place Order', exact: true }).waitFor()
  for (const [label, path] of [['Terms and Conditions','/terms-and-conditions'],['Privacy Policy','/privacy-policy'],['Shipping','/shipping-policy'],['Returns & Exchanges','/returns-refunds']]) {
    const link = page.locator('main form').getByRole('link', { name: label, exact: true })
    assert.equal(await link.getAttribute('href'), path); assert.equal(await link.getAttribute('target'), '_blank')
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
  }
  assert.equal(await page.getByRole('button', { name: 'Place Order', exact: true }).isDisabled(), true); assert.deepEqual(orders, [])
  await page.goto(origin + '/about'); await page.getByText('Do you offer returns and exchanges?', { exact: true }).click()
  await page.getByText(fixture.corrections.corrections[0].proposedText, { exact: true }).waitFor()
  await page.goto(origin + '/product/baraan')
  await page.getByText(fixture.corrections.corrections.find(c => c.source.endsWith('ProductDetailsPage.tsx')).proposedText, { exact: true }).waitFor()
  assert.equal(await page.getByText('7-day return policy on eligible items.', { exact: true }).count(), 0)
  const mapper = await page.evaluate(async () => {
    const { mapPublicSettingsRows } = await import('/src/services/publicSettingsMapper.ts')
    const rows = [{ key: 'shipping', value: { defaultShippingFee: 200, freeShippingAbove: 5000, returnPolicyText: '7-day return policy on eligible unused products.' } }]
    return { result: mapPublicSettingsRows(rows).shipping, original: rows[0].value.returnPolicyText }
  })
  assert.equal(mapper.result.returnPolicyText, ''); assert.equal(mapper.result.defaultShippingFee, 200); assert.equal(mapper.result.freeShippingAbove, 5000)
  assert.equal(mapper.original, fixture.corrections.legacyRetirement.expectedCurrentText)
  assert.deepEqual([...transformed].sort(), ['fixture-policy-delivery','shared/metadataPolicy.js','frontend/src/data/faqs.ts','frontend/src/pages/ProductDetailsPage.tsx','frontend/src/services/publicSettingsMapper.ts'].sort())
})

test('local acceptance: all four dated Owner previews render complete drafts without public draft leakage', { timeout: 90000 }, async t => {
  const fixture = await policyAcceptanceFixture()
  const admin = { session: { authenticated: true, csrfToken: 'fixture', identity: { id: 'owner', email: 'owner@example.invalid' }, administrator: { userId: 'owner', name: 'Fixture Owner', role: 'Owner', permissions: ['*'] } } }
  const { page } = await pageFixture(t, { admin }); await installPolicyCutover(page, origin, fixture)
  await page.route('**/api/v1/admin/policies', async route => route.fulfill({ json: { data: await fixture.editorial.list() } }))
  await page.route('**/api/v1/admin/policies/*/preview', async route => {
    const key = new URL(route.request().url()).pathname.split('/').at(-2)
    return route.fulfill({ json: { data: await fixture.editorial.preview(key) } })
  })
  await page.goto(origin + '/admin/editable-pages')
  await page.locator('.policies-list button:not([disabled])').filter({ hasText: 'Preview Draft' }).first().waitFor()
  assert.equal(await page.locator('.policies-list tbody tr').count(), 4)
  assert.equal(await page.getByRole('alert').count(), 0)
  for (let index = 0; index < policyPages.length; index++) {
    const row = page.locator('.policies-list tbody tr').nth(index)
    const sourceCell = row.locator('td').nth(4)
    assert.match(await sourceCell.innerText(), /^Published/)
    assert.equal(await sourceCell.locator('small').innerText(), `Published effective date: ${acceptanceDate}`)
    await row.getByRole('button', { name: 'Preview Draft', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByText(`PRIVATE DATED PREVIEW: ${policyPages[index].key}`, { exact: true }).waitFor()
    const text = (await dialog.innerText()).replace(/\s+/g, ' ')
    assert(text.includes(acceptanceDate))
    for (const block of fixture.drafts[index].body) assert(text.includes(block.children.map(c => c.text).join('').replace(/\s+/g, ' ')))
    await page.getByRole('button', { name: 'Close', exact: true }).click()
  }
})
