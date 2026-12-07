import assert from 'node:assert/strict'
import test, { before, after } from 'node:test'
import { createClient } from '@sanity/client'
import { parse, evaluate } from 'groq-js'
import { createSanityEditorialReadService, SanityEditorialReadError } from '../services/sanityEditorialSource.js'
import { createSanityBlogV1Service } from '../services/sanityBlogSource.js'
import { blockExternalBlogTestNetwork, createSanityBlogClientFixture } from './support/sanityBlogFixtures.js'

const secret = 'PRIVATE_FIXTURE_VIEWER_TOKEN'
const environment = { SANITY_API_TOKEN: secret }
let network
before(() => { network = blockExternalBlogTestNetwork() })
after(() => { network.restore(); assert.deepEqual(network.attempts, []) })

const records = [
  { _id: 'one', _type: 'blogPost', title: 'Published one', slug: { current: 'one' } },
  { _id: 'drafts.one', _type: 'blogPost', title: 'Unpublished revision', slug: { current: 'one' }, author: { _ref: 'author' }, category: { _ref: 'category' } },
  { _id: 'two', _type: 'blogPost', title: 'Published two', author: { _ref: 'author' }, category: { _ref: 'category' } },
  { _id: 'drafts.three', _type: 'blogPost', title: 'Draft only' },
  { _id: 'versions.release.four', _type: 'blogPost', title: 'Release only' },
  { _id: 'author', _type: 'author', name: 'Editorial' },
  { _id: 'drafts.author', _type: 'author', name: 'Draft editorial' },
  { _id: 'category', _type: 'blogCategory', title: 'Education' },
  { _id: 'drafts.other-category', _type: 'blogCategory', title: 'Other' },
  { _id: 'versions.release.author', _type: 'author' },
]

function fixture({ env = environment, request, fetch } = {}) {
  const calls = [], configurations = []
  const service = createSanityEditorialReadService({ environment: env, clientFactory(options) {
    configurations.push(createClient(options).config())
    return {
      async request(options) {
        calls.push({ kind: 'identity', options })
        return request ? request(options) : { id: 'fixture-viewer', email: 'not-returned@example.invalid' }
      },
      async fetch(query, params, options) {
        calls.push({ kind: 'query', query, params, options })
        if (fetch) return fetch(query, params, options)
        return (await evaluate(parse(query, { params }), { dataset: records, params })).get()
      },
    }
  } })
  return { service, calls, configurations }
}

function safeFailure(code) {
  return error => {
    assert.ok(error instanceof SanityEditorialReadError)
    assert.equal(error.code, code)
    assert.equal('cause' in error, false)
    assert.equal(`${error.stack} ${JSON.stringify(error)}`.includes(secret), false)
    return true
  }
}

test('editorial SDK is authenticated, pinned and never uses the CDN; public SDK remains token-free/published', async () => {
  const state = fixture(), config = state.configurations[0]
  assert.equal(config.projectId, '6n1y88j4')
  assert.equal(config.dataset, 'production')
  assert.equal(config.apiVersion, '2025-01-01')
  assert.equal(config.token, secret)
  assert.equal(config.perspective, 'raw')
  assert.equal(config.useCdn, false)
  assert.equal(config.maxRetries, 0)
  assert.equal(state.calls.length, 0, 'Import/construction does not initiate a read')
  assert.deepEqual(Object.keys(state.service), ['policySnapshot', 'inspect', 'list'], 'Only fixed editorial reads escape; no SDK, generic request or mutation capability')
  let publicConfig
  const publishedFixture = createSanityBlogClientFixture()
  const publicService = createSanityBlogV1Service({ environment: { ...environment, CLIENT_ORIGIN: 'https://shop.example.invalid' },
    clientFactory(options) { publicConfig = createClient(options).config(); return publishedFixture.client },
  })
  await publicService.list()
  assert.equal(publicConfig.token, undefined)
  assert.equal(publicConfig.perspective, 'published')
  assert.ok(publishedFixture.calls.every(call => call.options.perspective === 'published'))
})

test('real GROQ reconciles native versions, draft-only articles and release exclusions without double counting', async () => {
  const { service, calls } = fixture()
  const result = await service.inspect({ offset: 1, limit: 2 })
  assert.deepEqual(result.articles, { published: 2, drafts: 2, unique: 3 })
  assert.deepEqual(result.authors, { published: 1, drafts: 1, unique: 1 })
  assert.deepEqual(result.categories, { published: 1, drafts: 1, unique: 2 })
  assert.deepEqual(result.metadata.map(row => row._id), ['drafts.three', 'one'])
  assert.equal(result.metadata[0].isDraft, true)
  assert.equal(result.metadata[1].isDraft, false)
  assert.deepEqual(result.pagination, { offset: 1, limit: 2, totalVersions: 4 })
  assert.equal(calls[0].options.uri, '/users/me')
  assert.equal(calls[0].options.method, 'GET')
  assert.equal(calls[1].options.perspective, 'raw')
  assert.equal(calls[1].options.useCdn, false)
  assert.equal(calls[1].options.stega, false)
  assert.equal(calls[1].options.resultSourceMap, false)
  assert.ok(calls.every(call => call.options.signal instanceof AbortSignal))
  assert.equal(JSON.stringify(result).includes(secret), false)
  assert.equal(JSON.stringify(result).includes('not-returned@example.invalid'), false)
})

test('missing/blank/malformed credentials fail closed before SDK construction', () => {
  for (const token of [undefined, '', '   ', 'invalid token']) {
    assert.throws(() => createSanityEditorialReadService({ environment: { SANITY_API_TOKEN: token },
      clientFactory() { assert.fail('Must not construct SDK') },
    }), safeFailure(token?.trim() ? 'SANITY_AUTHENTICATION_FAILED' : 'SANITY_TOKEN_MISSING'))
  }
})

test('invalid config and constructor errors cannot leak secrets and require no canonical-origin change', () => {
  assert.throws(() => fixture({ env: { ...environment, SANITY_PROJECT_ID: 'foreign' } }), safeFailure('SANITY_CONFIGURATION_INVALID'))
  assert.throws(() => createSanityEditorialReadService({ environment, clientFactory() { throw new Error(secret) } }), safeFailure('SANITY_CONFIGURATION_INVALID'))
  assert.ok(fixture({ env: { ...environment, CLIENT_ORIGIN: 'http://localhost:5173' } }).service)
})

test('invalid/revoked tokens and insufficient privileges never fall back to anonymous public reads', async () => {
  for (const [statusCode, code] of [[401, 'SANITY_AUTHENTICATION_FAILED'], [403, 'SANITY_READ_FORBIDDEN'], [500, 'SANITY_READ_UNAVAILABLE']]) {
    const { service, calls } = fixture({ request() { throw Object.assign(new Error(secret), { statusCode, request: { headers: { authorization: secret } } }) } })
    await assert.rejects(service.inspect(), safeFailure(code))
    assert.equal(calls.length, 1, 'No dataset query after failed authentication')
  }
  const missingIdentity = fixture({ request: async () => ({}) })
  await assert.rejects(missingIdentity.service.inspect(), safeFailure('SANITY_AUTHENTICATION_FAILED'))
})

test('dataset permission denial, unavailable reads and unexpected responses are sanitized', async () => {
  for (const statusCode of [401, 403, 500]) {
    const { service } = fixture({ fetch() { throw Object.assign(new Error(secret), { statusCode }) } })
    await assert.rejects(service.inspect(), safeFailure(statusCode === 401 ? 'SANITY_AUTHENTICATION_FAILED' : statusCode === 403 ? 'SANITY_READ_FORBIDDEN' : 'SANITY_READ_UNAVAILABLE'))
  }
  await assert.rejects(fixture({ fetch: async () => ({ token: secret }) }).service.inspect(), safeFailure('SANITY_READ_UNAVAILABLE'))
})

test('invalid pagination never reaches the provider and independent deadlines abort both identity and query reads', { timeout: 3000 }, async () => {
  const { service, calls } = fixture()
  for (const options of [{ limit: 101 }, { offset: -1 }, { limit: 0 }, { offset: 1.5 }]) {
    await assert.rejects(service.inspect(options), safeFailure('SANITY_READ_INVALID'))
  }
  assert.equal(calls.length, 0)
  for (const stage of ['request', 'fetch']) {
    let signal
    const state = fixture({ env: { ...environment, SANITY_BLOG_TIMEOUT_MS: '50' },
      [stage]: (...args) => { signal = args.at(-1).signal; return new Promise(() => {}) },
    })
    await assert.rejects(state.service.inspect(), safeFailure('SANITY_READ_UNAVAILABLE'))
    assert.equal(signal.aborted, true)
  }
})

test('editorial listing groups native versions before filters/pagination and retains complete statistics', async () => {
  const { service } = fixture()
  const output = await service.list({ pageSize: 10 })
  assert.deepEqual(output.summary, { total: 3, published: 2, drafts: 1, unpublishedChanges: 1 })
  assert.equal(output.items.length, 3)
  const changed = output.items.find(row => row.id === 'one')
  assert.equal(changed.status, 'changes')
  assert.equal(changed.title, 'Unpublished revision')
  assert.equal(changed.viewPath, '/blogs/one')
  assert.equal(changed.editUrl, 'http://127.0.0.1:3333/intent/edit/id=one;type=blogPost')
  assert.equal(output.studio.createUrl, 'http://127.0.0.1:3333/intent/create/type=blogPost')
  assert.equal(output.items.find(row => row.id === 'three').viewPath, null)
  assert.equal(JSON.stringify(output).includes(secret), false)
  assert.equal('seoDescription' in changed, false, 'Only listing metadata is returned')
  const filtered = await service.list({ search: 'unpublished', status: 'changes', pageSize: 10 })
  assert.equal(filtered.items.length, 1)
  assert.deepEqual(filtered.summary, output.summary)
  const empty = await service.list({ search: '*', pageSize: 10 })
  assert.equal(empty.items.length, 0, 'Title search treats wildcard characters literally')
  assert.deepEqual(empty.summary, output.summary)
  assert.equal((await service.list({ status: 'draft', pageSize: 10 })).items[0].id, 'three')
  assert.equal((await service.list({ status: 'published', pageSize: 10 })).items[0].id, 'two')
  assert.equal((await service.list({ page: 2, pageSize: 10 })).items.length, 0)
  assert.deepEqual(output.facets.authors, [{ id: 'author', name: 'Editorial' }])
  assert.deepEqual(output.facets.categories, [{ id: 'category', name: 'Education' }])
  assert.equal((await service.list({ author: 'author', category: 'category' })).items.length, 2)
  assert.deepEqual((await service.list({ sort: 'title_asc' })).items.map(row => row.id), ['three', 'two', 'one'])
})

test('unsafe Studio origins, incomplete snapshots and oversized catalogues fail closed', async () => {
  for (const url of ['javascript:alert(1)', 'https://user:password@studio.invalid', 'http://studio.invalid', 'https://studio.invalid?secret=x']) {
    await assert.rejects(fixture({ env: { ...environment, SANITY_STUDIO_URL: url } }).service.list(), safeFailure('SANITY_CONFIGURATION_INVALID'))
  }
  const baseline = await fixture().service.inspect()
  await assert.rejects(fixture({ fetch: async () => ({ ...baseline, metadata: baseline.metadata.slice(1) }) }).service.list(), safeFailure('SANITY_READ_UNAVAILABLE'))
  await assert.rejects(fixture({ fetch: async () => ({ ...baseline, articles: { published: 1001, drafts: 0, unique: 1001 }, metadata: [] }) }).service.list(), safeFailure('SANITY_EDITORIAL_LIMIT'))
  const hosted = await fixture({ env: { ...environment, SANITY_STUDIO_URL: 'https://studio.example.invalid/cms/' } }).service.list()
  assert.equal(hosted.studio.baseUrl, 'https://studio.example.invalid/cms')
})
