import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import cookieParser from 'cookie-parser'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames } from '../auth/cookies.js'
import { requestContext, authErrorHandler } from '../middleware/authSecurity.js'
import { createAdminProductsV1Router } from '../routes/adminProductsV1.js'

const ids = ['10000000', '20000000', '30000000', '40000000'].map(prefix => `${prefix}-0000-4000-8000-000000000001`)
const source = { id: ids[0], name: 'Baraan', slug: 'baraan', sku: 'BAR-50', commerce_kind: 'standard',
  price: 2900, scent_family: 'Woody', gender: 'Unisex', top_notes: ['Bergamot'], middle_notes: ['Rose'], base_notes: ['Musk'],
  occasion: ['Daily / Office'], inspired_by: 'Impression', short_description: 'Short', description: 'Full', longevity: 'Review', concentration: 'EDP',
  main_image_url: '/fixture.webp', gallery_urls: [], bottle_size: '50 ml', status: 'Published', catalog_revision: '1' }
const rows = [source, { ...source, id: ids[1], name: 'Baraan Tester', sku: 'BAR-5', commerce_kind: 'tester', bottle_size: '5 ml' },
  { ...source, id: ids[2], name: 'Baraan Attar', sku: 'BAR-OIL', is_attar: true, category_name: 'Attars' },
  { ...source, id: ids[3], name: 'Pack', commerce_kind: 'tester_pack' }]

// This client has no connection, SQL executor or write implementation.
function mockReadClient() {
  const calls = []
  return {
    calls,
    from(table) {
      let data = table === 'products' ? rows : table === 'product_variants' ? rows.slice(0, 3).map(row => ({
        id: row.id.replace(/1$/, '2'), product_id: row.id, regular_price: 2900, sale_price: null,
        option_name: 'Size', option_value: row.bottle_size, sku: row.sku, stock_quantity: 7,
        active: true, available: true, display_order: 0,
      })) : table === 'tester_variants' ? [{ tester_product_id: ids[1], source_product_id: ids[0], manual_available: true }] : []
      calls.push(['from', table])
      const query = {
        select() { return query },
        in(key, values) { calls.push(['in', key, values]); data = data.filter(row => values.includes(row[key])); return query },
        eq(key, value) { data = data.filter(row => row[key] === value); return query },
        or(filter) { calls.push(['search', filter]); const search = filter.split('%')[1].toLowerCase(); data = data.filter(row => [row.name, row.slug, row.sku].some(value => value?.toLowerCase().includes(search))); return query },
        order() { return query },
        range(start, end) { return Promise.resolve({ data: data.slice(start, end + 1), count: data.length, error: null }) },
        maybeSingle() { return Promise.resolve({ data: data[0] ?? null, error: null }) },
        then(resolve, reject) { return Promise.resolve({ data, error: null }).then(resolve, reject) },
      }
      return query
    },
    async rpc(name, args) {
      assert.equal(name, 'catalog_sale_prices_009', 'only the existing read-only pricing projection may run')
      calls.push(['rpc', name])
      return { data: { pricingAt: '2026-11-26T00:00:00Z', packs: [], variants: args.p_variant_ids.map(variantId => ({
        variantId, regularPrice: 2900, effectivePrice: 2900, salePrice: null, saleActive: false, validUntil: null,
      })) }, error: null }
    },
  }
}

test('authorized existing product search/details provide all copy fields, isolate packs and preserve tester source IDs without writes', async t => {
  const client = mockReadClient()
  const config = createAuthConfig({ NODE_ENV: 'test', CLIENT_ORIGIN: 'https://shop.example.invalid',
    AUTH_CSRF_SECRET: 'public-copy-test-secret-at-least-32-characters', ADMIN_AUTH_PROVIDER: 'prototype',
    CUSTOMER_AUTH_PROVIDER: 'prototype', ENABLE_ADMIN_MFA: 'false' })
  const runtime = { config, repository: { client }, sessionService: { restore: async ({ accessToken }) => {
    if (!accessToken) throw Object.assign(new Error('Authentication required'), { code: 'AUTH_REQUIRED' })
    return { record: { sessionClass: accessToken === 'customer' ? 'customer' : 'administrator', mfaAssurance: 'aal2' }, identity: { id: accessToken, assuranceLevel: 'aal2' } }
  } }, adminAuthorization: { resolve: async userId => ({ userId, permissions: userId === 'reader' ? ['products.read'] : [] }) } }
  const app = express()
  app.use(requestContext, cookieParser())
  app.use('/products', createAdminProductsV1Router(runtime, { client, saleScheduling: { available: async () => false } }))
  app.use(authErrorHandler(config))
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const names = getAuthCookieNames(config)
  const get = async (path = '', actor = 'reader') => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/products${path}`, {
      headers: actor ? { Cookie: `${names.access}=${actor}; ${names.refresh}=fixture; ${names.session}=fixture` } : {},
    })
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() }
  }
  for (const actor of [null, 'customer', 'unauthorized']) assert.ok([401, 403].includes((await get('', actor)).status))
  const listing = await get('?search=BAR-50&pageSize=25&page=1')
  assert.equal(listing.status, 200)
  assert.equal(listing.cache, 'no-store')
  assert.deepEqual(listing.body.data.items.map(row => row.id), [ids[0]])
  assert.match(client.calls.find(call => call[0] === 'search')[1], /sku.ilike/)
  const all = await get()
  assert.deepEqual(all.body.data.items.map(row => row.commerceKind), ['standard', 'tester', 'standard'])
  for (const id of ids.slice(0, 3)) {
    const detail = await get(`/${id}`)
    assert.equal(detail.status, 200)
    for (const field of ['scentFamily', 'notes', 'occasion', 'gender', 'inspiredBy', 'shortDescription', 'description', 'longevity', 'concentration']) assert.ok(Object.hasOwn(detail.body.data, field), field)
    assert.deepEqual(detail.body.data.notes, { top: ['Bergamot'], middle: ['Rose'], base: ['Musk'] })
    if (id === ids[1]) assert.equal(detail.body.data.sourceProductId, ids[0])
    if (id === ids[2]) assert.equal(detail.body.data.isAttar, true)
  }
  assert.equal((await get(`/${ids[3]}`)).status, 404)
})
