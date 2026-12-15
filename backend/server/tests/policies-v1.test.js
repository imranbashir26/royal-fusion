import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import cookieParser from 'cookie-parser'
import { parse, evaluate } from 'groq-js'
import { policyPages, policyRelease } from '../../../shared/policyPages.js'
import { createPolicyEditorialService, createPolicyPublicService, policySnapshot, policyDocument } from '../services/policySource.js'
import { createSanityEditorialReadService } from '../services/sanityEditorialSource.js'
import { createAdminPoliciesV1Router, createPublicPoliciesV1Router } from '../routes/policiesV1.js'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../auth/cookies.js'
import { authErrorHandler, requestContext } from '../middleware/authSecurity.js'

const environment = { CLIENT_ORIGIN: 'https://royalfusion.vercel.app,http://localhost:5173', SANITY_STUDIO_URL: 'http://127.0.0.1:3333', SANITY_API_TOKEN: 'fixture-viewer-only' }
const block = { _type: 'block', _key: 'one', style: 'normal', children: [{ _type: 'span', _key: 'text', text: 'Fixture policy only', marks: [] }], markDefs: [] }
const document = (page = policyPages[0], draft = false) => ({ _type: 'policyPage', _id: `${draft ? 'drafts.' : ''}${page.id}`, _rev: 'fixture-revision', _updatedAt: '2026-12-03T01:00:00Z', route: page.path, title: page.title, effectiveDate: '2026-12-01', body: [structuredClone(block)] })
const snapshot = documents => ({ total: documents.length, documents })

test('four exact identities reject duplicates, alternate routes, release versions and malformed content', () => {
  assert.equal(policyPages.length, 4); assert.equal(policyRelease.studioEditingEnabled, true); assert.equal(policyRelease.publicDeliveryEnabled, true)
  for (const invalid of [[document(), document()], [{ ...document(), _id: 'arbitrary-policy' }], [{ ...document(), route: '/terms' }], [{ ...document(), _id: 'versions.release.policy.privacy-policy' }]]) assert.throws(() => policySnapshot(snapshot(invalid)))
  assert.throws(() => policySnapshot(snapshot([document(undefined, true)]), { publishedOnly: true }))
  for (const href of ['javascript:alert(1)', 'data:text/html,unsafe', '//evil.invalid', '/\\evil.invalid']) {
    const value = document(); value.body[0].markDefs = [{ _type: 'link', _key: 'link', href }]; value.body[0].children[0].marks = ['link']
    assert.throws(() => policyDocument(value, policyPages[0].key))
  }
  for (const invalid of [undefined, '2026-02-30']) assert.throws(() => policyDocument({ ...document(), effectiveDate: invalid }, policyPages[0].key))
  assert.throws(() => policyDocument({ ...document(), body: [{ _type: 'html', html: '<script>unsafe()</script>' }] }, policyPages[0].key))
})

test('editorial metadata deduplicates native versions; private previews validate full bodies and do not invent dates', async () => {
  let documents = [document(), document(undefined, true), { ...document(policyPages[1], true), effectiveDate: null }]
  const service = createPolicyEditorialService({ environment, release: { studioEditingEnabled: true, publicDeliveryEnabled: false }, readerFactory: () => ({ policySnapshot: async () => snapshot(documents) }) })
  const list = await service.list()
  assert.deepEqual(list.summary, { total: 4, published: 1, publishedOnly: 0, draftOnly: 1, unpublishedChanges: 1, missing: 2, drafts: 2, static: 4, cmsSelected: 0, unavailable: 0 })
  assert.equal(list.items[0].cmsStatus, 'changes'); assert.equal(list.items[0].editUrl, 'http://127.0.0.1:3333/intent/edit/id=policy.privacy-policy;type=policyPage')
  assert.equal(list.studio.editingEnabled, true); assert.equal(list.delivery.enabled, false)
  assert.equal(list.items[1].previewAvailable, false); assert.equal(list.items[1].effectiveDate, null)
  assert.equal((await service.preview(policyPages[0].key)).revision, 'fixture-revision')
  await assert.rejects(service.preview('arbitrary-route'))
  await assert.rejects(service.preview(policyPages[3].key), error => error.status === 404)
  documents = []; assert.deepEqual((await service.list()).summary, { total: 4, published: 0, publishedOnly: 0, draftOnly: 0, unpublishedChanges: 0, missing: 4, drafts: 0, static: 4, cmsSelected: 0, unavailable: 0 })
})

test('editorial reads authenticate with token, bypass CDN and use only the fixed raw policy query', async () => {
  const calls = []
  const service = createSanityEditorialReadService({ environment, clientFactory: config => {
    assert.equal(config.token, environment.SANITY_API_TOKEN); assert.equal(config.useCdn, false); assert.equal(config.perspective, 'raw')
    return { request: async input => { calls.push(input); return { id: 'fixture-user' } }, fetch: async (query, params, options) => { calls.push({ query, params, options }); return snapshot([]) } }
  } })
  assert.deepEqual(await service.policySnapshot(), snapshot([]))
  assert.equal(calls[0].uri, '/users/me'); assert.equal(calls[1].options.perspective, 'raw'); assert.deepEqual(calls[1].params, {})
  assert.match(calls[1].query, /0\.\.\.9/)
})

test('public delivery authenticates server-side and stays published-only; malformed, missing and failed reads cannot restore static or legacy data', async () => {
  let documents = [document()], failure = false
  const service = createPolicyPublicService({ environment, clientFactory: config => {
    assert.equal(config.token, environment.SANITY_API_TOKEN); assert.equal(config.perspective, 'published')
    return { fetch: async (_query, _params, options) => {
      assert.equal(options.perspective, 'published'); assert.equal(options.useCdn, false)
      if (failure) throw Error('PRIVATE_FIXTURE_SECRET'); return snapshot(documents)
    } }
  } })
  const result = await service.get(policyPages[0].key)
  assert.equal(result.canonicalUrl, 'https://royalfusion.vercel.app/privacy-policy')
  assert(!JSON.stringify(result).includes(environment.SANITY_API_TOKEN))
  documents = [document(undefined, true)]; await assert.rejects(service.get(policyPages[0].key))
  documents = []; await assert.rejects(service.get(policyPages[0].key), error => error.status === 404)
  failure = true; await assert.rejects(service.get(policyPages[0].key), error => error.status === 503 && !error.message.includes('PRIVATE_FIXTURE_SECRET'))
})

test('missing or malformed policy tokens fail closed before client construction', () => {
  for (const token of [undefined, '', 'bad token', 'x'.repeat(4097)]) {
    assert.throws(() => createPolicyPublicService({ environment: { ...environment, SANITY_API_TOKEN: token },
      clientFactory: () => assert.fail('Invalid credentials must not construct an anonymous fallback'),
    }), error => error.status === 503 && error.code === 'POLICY_UNAVAILABLE')
  }
})

test('policy authentication and permission failures are sanitized without public retries or credential disclosure', async () => {
  for (const statusCode of [401, 403]) {
    let calls = 0
    const service = createPolicyPublicService({ environment, clientFactory: config => {
      assert.equal(config.token, environment.SANITY_API_TOKEN)
      assert.equal(config.perspective, 'published'); assert.equal(config.useCdn, false); assert.equal(config.maxRetries, 0)
      return { fetch: async () => { calls++; throw Object.assign(new Error(environment.SANITY_API_TOKEN), { statusCode }) } }
    } })
    await assert.rejects(service.get(policyPages[0].key), error => error.status === 503 && !error.message.includes(environment.SANITY_API_TOKEN))
    assert.equal(calls, 1)
  }
})

test('actual policy GROQ excludes native drafts/releases publicly while editorial reads retain native version pairs', async () => {
  const records = [document(), document(undefined, true), document(policyPages[1], true), { ...document(policyPages[2]), _id: 'versions.release.policy.shipping-policy' }]
  const fetch = async (query, params) => (await evaluate(parse(query, { params }), { dataset: records, params })).get()
  const editor = createSanityEditorialReadService({ environment, clientFactory: () => ({ request: async () => ({ id: 'fixture-user' }), fetch }) })
  const snapshot = await editor.policySnapshot()
  assert.equal(snapshot.total, 3)
  const publicService = createPolicyPublicService({ environment, clientFactory: () => ({ fetch }) })
  assert.equal((await publicService.get(policyPages[0].key)).title, policyPages[0].title)
  await assert.rejects(publicService.get(policyPages[1].key), error => error.status === 404)
  await assert.rejects(publicService.get(policyPages[2].key), error => error.status === 404)
})

test('Owner-only routes protect preview, reject writes/query overrides and keep public delivery disabled without constructing clients', async t => {
  const config = createAuthConfig({ NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', AUTH_CSRF_SECRET: 'fixture-policy-csrf-at-least-32-characters' })
  const names = getAuthCookieNames(config), calls = []
  const runtime = { config, adminAuthorization: { resolve: async id => ({ userId: id, permissions: id === 'owner' ? ['*'] : ['seo.manage', 'blogs.manage', 'homepage.manage'] }) }, sessionService: { restore: async cookies => ({ identity: { id: cookies.sessionHandle }, record: { sessionClass: cookies.sessionHandle === 'customer' ? 'customer' : 'administrator' } }) } }
  const app = express(); app.use(requestContext, cookieParser())
  app.use('/admin/policies', createAdminPoliciesV1Router(runtime, { sourceFactory: () => ({ list: async () => { calls.push('list'); return {} }, preview: async key => { calls.push(key); return document() } }) }))
  app.use('/public/policies', createPublicPoliciesV1Router({ enabled: false, sourceFactory: () => assert.fail('Disabled public reader must not initialize') }))
  app.use(authErrorHandler(config))
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve)); t.after(() => new Promise(resolve => server.close(resolve)))
  async function request(actor, path = '/admin/policies', method = 'GET') {
    const headers = {}
    if (actor) { const jwt = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.sig`; headers.Cookie = `${names.access}=${jwt}; ${names.refresh}=fixture; ${names.session}=${actor}; ${names.csrf}=${getSessionCsrfToken(actor, config)}` }
    return fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers })
  }
  assert.notEqual((await request(null)).status, 200)
  assert.equal((await request('customer')).status, 403); assert.equal((await request('editor')).status, 403); assert.equal(calls.length, 0)
  assert.equal((await request('owner')).headers.get('cache-control'), 'private, no-store')
  assert.equal((await request('owner', '/admin/policies/privacy-policy/preview')).status, 200)
  for (const query of ['?perspective=raw', '?token=secret', '?page=/arbitrary']) assert.equal((await request('owner', '/admin/policies'+query)).status, 400)
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await request('owner', '/admin/policies', method)).status, 405)
  assert.equal((await request(null, '/public/policies/privacy-policy')).status, 404)
})


test('delivery reporting separates published-only, private drafts, changes and unavailable CMS without enabling release controls', async () => {
  const documents = [document(), { ...document(undefined, true), effectiveDate: '2026-12-02' }, document(policyPages[1]), document(policyPages[2], true)]
  const options = { environment, readerFactory: () => ({ policySnapshot: async () => snapshot(documents) }) }
  const held = await createPolicyEditorialService({ ...options, release: { studioEditingEnabled: true, publicDeliveryEnabled: false } }).list()
  assert.deepEqual(held.summary, { total: 4, published: 2, publishedOnly: 1, draftOnly: 1, unpublishedChanges: 1, missing: 1, drafts: 2, static: 4, cmsSelected: 0, unavailable: 0 })
  assert.ok(held.items.every(item => item.source === 'Static Content'))
  const enabled = await createPolicyEditorialService({ ...options, release: { studioEditingEnabled: false, publicDeliveryEnabled: true } }).list()
  assert.equal(enabled.delivery.enabled, true); assert.equal(enabled.summary.static, 0); assert.equal(enabled.summary.cmsSelected, 2); assert.equal(enabled.summary.unavailable, 2)
  assert.deepEqual(enabled.items.map(item => item.source), ['CMS Published','CMS Published','CMS Unavailable','CMS Unavailable'])
  assert.equal(enabled.items[0].effectiveDate, '2026-12-02'); assert.equal(enabled.items[0].publishedEffectiveDate, '2026-12-01')
  documents[2].body = [{ _type: 'html', html: 'invalid fixture' }]
  const invalid = await createPolicyEditorialService({ ...options, release: { studioEditingEnabled: false, publicDeliveryEnabled: true } }).list()
  assert.equal(invalid.summary.cmsSelected, 1); assert.equal(invalid.summary.unavailable, 3); assert.equal(invalid.items[1].source, 'CMS Unavailable')
  assert.equal(policyRelease.publicDeliveryEnabled, true); assert.equal(policyRelease.studioEditingEnabled, true)
})
