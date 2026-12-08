import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import express from 'express'
import cookieParser from 'cookie-parser'
import { createAdminPromotionsV1Router, createPublicPromotionsV1Router } from '../routes/promotionsV1.js'
import { PromotionsService } from '../services/promotionsService.js'
import { ProductMediaAdminService } from '../services/productMediaAdminService.js'
import { createPromotionSchema, compareInstants } from '../schemas/promotions.js'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../auth/cookies.js'
import { authErrorHandler, requestContext } from '../middleware/authSecurity.js'

const at = '2026-12-01T10:00:00.000Z', origin = 'https://shop.example.invalid'
const config = createAuthConfig({ NODE_ENV: 'test', CLIENT_ORIGIN: origin, AUTH_CSRF_SECRET: 'isolated-promotions-fixture-secret-123456789', ADMIN_AUTH_PROVIDER: 'prototype', CUSTOMER_AUTH_PROVIDER: 'prototype', ENABLE_ADMIN_MFA: 'false' })
const cookies = getAuthCookieNames(config)
const input = extra => ({ name: 'Fixture campaign', slug: 'fixture-campaign', type: 'campaign', title: 'Fixture announcement', subtitle: '', body: '', ctaText: 'Shop', ctaUrl: '/shop',
  placement: 'announcement_bar', imageUrl: '', imagePublicId: '', imageAlt: '', active: false, startsAt: null, endsAt: null, displayOrder: 0, ...extra })

// Query-evaluating isolated fixture. No application/database/provider credentials or network targets.
function fixture() {
  const db = { promotions: [], product_media: [], products: [], collections: [], categories: [], admin_audit_logs: [] }
  let revision = 0
  class Query {
    constructor(table) { this.table = table; this.predicates = []; this.orders = []; this.mode = 'select' }
    select(columns = '*', options = {}) { this.columns = columns; this.options = options; return this }
    eq(key, value) { this.predicates.push(row => row[key] === value); return this }
    in(key, values) { this.predicates.push(row => values.includes(row[key])); return this }
    is(key, value) { return this.eq(key, value) }
    gt(key, value) { this.predicates.push(row => row[key] != null && compare(row[key], value) > 0); return this }
    lt(key, value) { this.predicates.push(row => row[key] != null && compare(row[key], value) < 0); return this }
    contains(key, values) { this.predicates.push(row => values.every(value => row[key]?.includes(value))); return this }
    or(expression) {
      const parts = expression.split(/,(?=[a-z_]+\.)/)
      this.predicates.push(row => parts.some(part => {
        const [, key, op, value] = /^([a-z_]+)\.(is|lte|gte|ilike)\.(.*)$/.exec(part)
        if (op === 'is') return row[key] == null
        if (op === 'ilike') return String(row[key]).toLowerCase().includes(JSON.parse(value).slice(1, -1).replace(/\\([_%\\])/g, '$1').toLowerCase())
        return row[key] != null && (op === 'lte' ? compare(row[key], value) <= 0 : compare(row[key], value) >= 0)
      }))
      return this
    }
    order(key, { ascending }) { this.orders.push({ key, ascending }); return this }
    range(first, last) { this.first = first; this.last = last; return this }
    limit(count) { return this.range(0, count - 1) }
    insert(value) { this.mode = 'insert'; this.value = value; return this }
    update(value) { this.mode = 'update'; this.value = value; return this }
    delete() { this.mode = 'delete'; return this }
    maybeSingle() { this.single = true; return this }
    then(resolve, reject) { return Promise.resolve().then(() => this.execute()).then(resolve, reject) }
    execute() {
      if (db.failTable === this.table) return { error: { code: 'fixture_failure' } }
      let rows = (db[this.table] ?? []).filter(row => this.predicates.every(predicate => predicate(row)))
      const count = rows.length
      if (this.mode === 'insert') {
        if (this.table === 'promotions' && db.promotions.some(row => row.slug.toLowerCase() === this.value.slug.toLowerCase())) return { error: { code: '23505' } }
        const row = { id: randomUUID(), created_at: at, updated_at: `2026-12-01T10:00:${String(++revision).padStart(2, '0')}.123456Z`, ...this.value }
        db[this.table].push(row); rows = [row]
      }
      if (this.mode === 'update') rows.forEach(row => Object.assign(row, this.value))
      if (this.mode === 'delete') db[this.table] = db[this.table].filter(row => !rows.includes(row))
      for (const { key, ascending } of [...this.orders].reverse()) rows = [...rows].sort((a, b) => a[key] == null ? b[key] == null ? 0 : 1 : b[key] == null ? -1 : compare(a[key], b[key]) * (ascending ? 1 : -1))
      rows = rows.slice(this.first ?? 0, this.last == null ? undefined : this.last + 1)
      if (this.columns && this.columns !== '*') rows = rows.map(row => Object.fromEntries(this.columns.split(',').map(key => [key.trim(), row[key.trim()]])))
      return { data: this.options?.head ? null : this.single ? rows[0] ?? null : rows, count, error: null }
    }
  }
  return { db, client: { from: table => new Query(table) } }
}
function compare(a, b) { return /^\d{4}-\d\d-\d\dT/.test(String(a)) ? compareInstants(a, b) : a < b ? -1 : a > b ? 1 : 0 }
async function start(t) {
  const state = fixture(), runtime = { config, repository: { client: state.client }, sessionService: { restore: async ({ accessToken }) => {
    if (!accessToken) throw Object.assign(new Error('Authentication required'), { code: 'AUTH_REQUIRED' })
    return { record: { sessionClass: accessToken === 'customer' ? 'customer' : 'administrator', mfaAssurance: 'aal2' }, identity: { id: accessToken, assuranceLevel: 'aal2' } }
  } }, adminAuthorization: { resolve: async userId => ({ userId, permissions: userId === 'owner' ? ['*'] : userId === 'manager' ? ['homepage.manage'] : userId === 'reader' ? ['products.read'] : [] }) } }
  const app = express(); app.use(requestContext, cookieParser(), express.json())
  const options = { client: state.client, logger: { warn() {} }, now: () => at }
  app.use('/admin', createAdminPromotionsV1Router(runtime, options)); app.use('/public', createPublicPromotionsV1Router(runtime, options)); app.use(authErrorHandler(config))
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); t.after(() => new Promise(resolve => server.close(resolve)))
  return { ...state, base: `http://127.0.0.1:${server.address().port}`, service: new PromotionsService(state.client, { warn() {} }, () => at) }
}
async function request(api, path, { method = 'GET', actor = 'owner', body, csrf = true, requestOrigin = origin } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (actor) { const token = getSessionCsrfToken('fixture', config); headers.Cookie = `${cookies.access}=${actor}; ${cookies.refresh}=refresh; ${cookies.session}=fixture; ${cookies.csrf}=${token}`; if (csrf) headers['X-RF-CSRF'] = token }
  if (requestOrigin) headers.Origin = requestOrigin
  const result = await fetch(api.base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return { status: result.status, headers: result.headers, data: (await result.json()).data }
}

test('promotions enforce administrator permissions, CSRF, Origin and strict schemas', async t => {
  const api = await start(t)
  for (const path of ['/admin', '/admin/summary', `/admin/${randomUUID()}`, `/admin/image-options?productId=${randomUUID()}`]) {
    for (const [actor, status] of [[null, 401], ['customer', 403], ['reader', 403], ['denied', 403]]) assert.equal((await request(api, path, { actor })).status, status)
  }
  assert.equal((await request(api, '/admin', { actor: 'manager' })).status, 200)
  assert.equal((await request(api, `/admin/image-options?productId=${randomUUID()}`, { actor: 'manager' })).status, 403)
  assert.equal((await request(api, '/admin', { method: 'POST', body: input(), csrf: false })).status, 403)
  assert.equal((await request(api, '/admin', { method: 'POST', body: input(), requestOrigin: 'https://foreign.invalid' })).status, 403)
  for (const patch of [{ placement: 'checkout_banner' }, { type: 'discount' }, { displayOrder: -1 }, { ctaUrl: 'javascript:alert(1)' }, { ctaUrl: '//foreign.invalid' }, { ctaUrl: '/\\foreign.invalid' }, { ctaUrl: 'https://user:pass@foreign.invalid' }, { ctaText: '' }, { startsAt: '2027-01-01T00:00:00Z', endsAt: at }, { unexpected: true }]) {
    assert.equal((await request(api, '/admin', { method: 'POST', body: input(patch) })).status, 400, JSON.stringify(patch))
  }
  assert.equal(api.db.promotions.length, 0)
})

test('revisioned saves retain raw instants and create no duplicate slug or media ownership', async t => {
  const api = await start(t)
  const created = await request(api, '/admin', { method: 'POST', body: input({ startsAt: '2026-12-01T15:00:00.123456+05:00' }) })
  assert.equal(created.status, 201); assert.equal(created.data.active, false)
  assert.equal(created.data.startsAt, '2026-12-01T15:00:00.123456+05:00')
  assert.equal((await request(api, '/admin', { method: 'POST', body: input() })).status, 409)
  const changed = await request(api, `/admin/${created.data.id}`, { method: 'PUT', body: { ...input({ startsAt: created.data.startsAt, title: 'Revised title' }), expectedUpdatedAt: created.data.updatedAt } })
  assert.equal(changed.status, 200); assert.equal(changed.data.startsAt, created.data.startsAt)
  assert.equal((await request(api, `/admin/${created.data.id}`, { method: 'PUT', body: { ...input(), expectedUpdatedAt: created.data.updatedAt } })).status, 409)
  assert.equal(api.db.admin_audit_logs.length, 2); assert.equal(api.db.product_media.length, 0)
})

test('full dataset summaries and filters distinguish activation, inclusive scheduling and expiry', async t => {
  const api = await start(t)
  for (const [slug, patch] of [['live', { active: true, startsAt: at, endsAt: at }], ['future', { active: true, startsAt: '2027-01-01T00:00:00Z' }], ['expired', { active: true, endsAt: '2026-11-30T00:00:00Z' }], ['off', { active: false }]]) {
    assert.equal((await request(api, '/admin', { method: 'POST', body: input({ slug, ...patch }) })).status, 201)
  }
  const summary = (await request(api, '/admin/summary')).data
  assert.deepEqual(summary, { total: 4, live: 1, scheduled: 1, inactive: 1, expired: 1, asOf: at })
  for (const [query, total, slug] of [['activation=Active&validity=Current', 1, 'live'], ['validity=Scheduled', 1, 'future'], ['validity=Expired', 1, 'expired'], ['activation=Inactive', 1, 'off'], ['search=future', 1, 'future']]) {
    const result = (await request(api, `/admin?${query}&pageSize=1`)).data; assert.equal(result.total, total); assert.equal(result.items[0].slug, slug)
  }
  assert.equal((await request(api, '/admin?page=2&pageSize=1')).data.total, 4)
  assert.deepEqual((await request(api, '/admin/summary')).data, summary)
  assert.equal(compareInstants('2026-12-01T10:00:00.000001Z', at), 1)
})

test('public projection is live-only, deterministic, uncached and excludes administrative fields', async t => {
  const api = await start(t)
  for (const [slug, patch] of [['second', { active: true, displayOrder: 2 }], ['first', { active: true, displayOrder: 1, endsAt: at }], ['future', { active: true, startsAt: '2027-01-01T00:00:00Z' }], ['off', {}]]) await request(api, '/admin', { method: 'POST', body: input({ slug, ...patch }) })
  const response = await request(api, '/public', { actor: null })
  assert.equal(response.status, 200); assert.match(response.headers.get('cache-control'), /no-store/)
  assert.deepEqual(response.data.items.map(row => row.displayOrder), [1, 2])
  assert.equal(response.data.refreshAt, '2026-12-01T10:00:00.001Z')
  assert(response.data.items.every(row => !['name', 'slug', 'imagePublicId', 'updatedAt', 'active'].some(key => key in row)))
  api.db.promotions.push({ ...api.db.promotions[0], id: randomUUID(), placement: 'checkout_banner' }, { ...api.db.promotions[0], id: randomUUID(), cta_url: 'javascript:bad' })
  assert.equal((await request(api, '/public', { actor: null })).data.items.length, 2)
  api.db.failTable = 'promotions'
  assert.equal((await request(api, '/public', { actor: null })).status, 503)
})

test('campaign imagery requires a matching recorded identity and published reference', async t => {
  const api = await start(t), productId = randomUUID(), mediaId = randomUUID(), imageUrl = 'https://res.cloudinary.com/fixture/image/upload/v1/product.webp', imagePublicId = `royal-fusion/products/${productId}/card`
  api.db.products.push({ id: productId, name: 'Published fixture', status: 'Published', active: true, card_image_url: imageUrl, gallery_urls: [] })
  api.db.product_media.push({ id: mediaId, product_id: productId, media_type: 'image', cloudinary_public_id: imagePublicId, secure_url: imageUrl })
  const options = (await request(api, `/admin/image-options?productId=${productId}`)).data
  assert.equal(options[0].publicId, imagePublicId)
  assert.equal((await request(api, '/admin', { method: 'POST', body: input({ placement: 'homepage_hero', imageUrl, imagePublicId: 'fabricated', imageAlt: 'Fixture' }) })).status, 400)
  const saved = await request(api, '/admin', { method: 'POST', body: input({ placement: 'homepage_hero', imageUrl, imagePublicId, imageAlt: 'Fixture', active: true }) })
  assert.equal(saved.status, 201); assert.equal(api.db.product_media.length, 1)
  api.db.product_media = []; api.db.products[0].card_image_url = ''
  const update = await request(api, `/admin/${saved.data.id}`, { method: 'PUT', body: { ...input({ placement: 'homepage_hero', imageUrl, imagePublicId, imageAlt: 'Fixture', active: true }), expectedUpdatedAt: saved.data.updatedAt } })
  assert.equal(update.status, 200, 'existing campaign keeps its independent reference after product retirement')
})

test('active legacy media cleanup protects promotion identities, URLs and delayed attachment outcomes', async () => {
  const { db, client } = fixture(), warnings = [], destroyed = [], productId = randomUUID(), mediaId = randomUUID()
  const publicId = `royal-fusion/products/${productId}/hover`, url = 'https://res.cloudinary.com/fixture/image/upload/v1/hover.webp'
  const service = new ProductMediaAdminService(client, { deleteImage: async id => destroyed.push(id) }, { warn: event => warnings.push(event) }, 'fixture-token-secret')
  db.promotions.push({ id: randomUUID(), cloudinary_public_id: publicId, secure_image_url: 'different' })
  assert.equal(await service.hasSavedReference(client, publicId, url), true)
  db.promotions[0] = { id: randomUUID(), cloudinary_public_id: 'different', secure_image_url: url }
  assert.equal(await service.hasSavedReference(client, publicId, url), true)
  db.products.push({ id: productId, name: 'Fixture', commerce_kind: 'standard', main_image_url: 'https://example.invalid/main.webp', card_hover_image_url: url, gallery_urls: [] })
  db.product_media.push({ id: mediaId, product_id: productId, secure_url: url, cloudinary_public_id: publicId })
  await service.deleteProductMedia({ productId, mediaId, actor: { userId: randomUUID() } })
  assert.equal(db.product_media.length, 0); assert.equal(db.promotions[0].secure_image_url, url); assert.deepEqual(destroyed, [])
  db.promotions = []
  await service.deferLegacyProviderCleanup(client, publicId, url, 'delayed_attachment')
  db.promotions.push({ id: randomUUID(), secure_image_url: url, cloudinary_public_id: publicId })
  assert.deepEqual(destroyed, []); assert.equal(warnings.at(-1).referenceState, 'not_found')
  db.failTable = 'promotions'
  await assert.rejects(() => service.hasSavedReference(client, publicId, url))
  await service.deferLegacyProviderCleanup(client, publicId, url, 'unavailable_reference_state')
  assert.equal(warnings.at(-1).referenceState, 'unknown'); assert.deepEqual(destroyed, [])
})
