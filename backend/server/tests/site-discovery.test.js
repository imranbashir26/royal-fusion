import assert from 'node:assert/strict'
import test, { before, after } from 'node:test'
import { once } from 'node:events'
import { SaxesParser } from 'saxes'
import express from 'express'
import { metadataCanonicalOrigin as origin, staticMetadata, policyMetadata } from '../../../shared/metadataPolicy.js'
import { seoDiscoveryRelease } from '../../../shared/seoDiscoveryRelease.js'
import { generateSiteSitemap as generateActualSiteSitemap, generateRobots, SITE_DISCOVERY_LIMITS } from '../services/siteDiscovery.js'
import { createSiteDiscoveryLoader, configuredSiteDiscoveryLoader } from '../services/siteDiscoverySource.js'
import { createSiteDiscoveryRouter } from '../routes/siteDiscovery.js'
import { createBlogSitemap, escapeSitemapXml } from '../services/blogSitemap.js'
import { createSanityBlogSource } from '../services/sanityBlogSource.js'
import { SANITY_BLOG_SUMMARY_SNAPSHOT_QUERY } from '../services/sanityBlogQueries.js'
import { BlogRepository } from '../services/blogRepository.js'
import { BlogV1Service } from '../services/blogV1Service.js'
import { blockExternalBlogTestNetwork, createSanityBlogClientFixture, makeSanityBlogDocuments } from './support/sanityBlogFixtures.js'

let network
before(() => { network = blockExternalBlogTestNetwork() })
after(() => { network.restore(); assert.deepEqual(network.attempts, []) })
import { policyPages } from '../../../shared/policyPages.js'
import { policyDocument } from '../services/policySource.js'
// Original static-source unit fixtures remain explicit; HTTP fixtures use real CMS delivery.
const generateSiteSitemap = (snapshot, options = {}) => generateActualSiteSitemap(snapshot, { policyCmsDelivery: false, ...options })
const cmsPolicies = () => policyPages.map(page => ({...policyDocument({_id:page.id,_type:'policyPage',_rev:'fixture',_updatedAt:stamp,effectiveDate:'2026-12-01',title:page.title,route:page.path,body:[{_type:'block',_key:'text',style:'normal',markDefs:[],children:[{_type:'span',_key:'span',marks:[],text:'Synthetic policy.'}]}]},page.key),canonicalUrl:origin+page.path}))
const error = /Site discovery is temporarily unavailable/
const stamp = '2026-12-01T10:00:00Z'
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const row = (n, commerceKind = 'standard') => ({ id: id(n), slug: `fragrance-${n}`, name: `Fragrance ${n}`, status: 'Published', active: true, commerceKind, updatedAt: stamp })
const fixture = () => ({ products: [row(1), row(2), row(3, 'tester')], packs: [{ ...row(4, 'tester_pack'), definitionUpdatedAt: '2026-12-02T10:00:00Z' }], seo: [], articles: [], policySource:'cms', policies:cmsPolicies() })
const locations = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }

test('valid namespaced XML contains canonical static, held policy, catalogue, tester and pack URLs', () => {
  const data = fixture(); data.products[0].stock = 0; data.packs[0].manualAvailable = false
  const xml = generateSiteSitemap(data), opened = []
  const parser = new SaxesParser({ xmlns: true }); parser.on('error', failure => { throw failure })
  parser.on('opentag', tag => opened.push([tag.local, tag.uri])); parser.write(xml).close()
  assert.equal(opened[0][0], 'urlset'); assert(opened.every(tag => tag[1] === 'http://www.sitemaps.org/schemas/sitemap/0.9'))
  assert.deepEqual(locations(xml).sort(), [...Object.keys(staticMetadata), ...Object.keys(policyMetadata), '/discovery-packs',
    '/product/fragrance-1', '/product/fragrance-2', '/product/fragrance-3', '/discovery-packs/fragrance-4'].map(path => origin + path).sort())
  assert.equal(generateSiteSitemap(data), xml)
  assert.doesNotMatch(xml, /localhost|cart|checkout|wishlist|admin|changefreq|priority|<title>|<description>/)
  assert(locations(xml).every(url => !url.includes('?') && !url.includes('#')))
  assert.equal((xml.match(/<lastmod>/g) || []).length, 4)
  assert.match(xml, /2026-12-02T10:00:00.000Z/)
})

test('withdrawal, inactive records, active noindex and ignored inactive SEO overrides follow shared policy', () => {
  const data = fixture()
  data.products[0].status = 'Draft'; data.products[1].active = false
  data.seo = [{ slug: '/about', active: true, robots: 'noindex,follow' }, { slug: '/contact', active: false, robots: 'noindex,follow' }]
  const urls = locations(generateSiteSitemap(data))
  for (const path of ['/product/fragrance-1', '/product/fragrance-2', '/about']) assert(!urls.includes(origin + path))
  assert(urls.includes(origin + '/contact')); assert(urls.includes(origin + '/product/fragrance-3'))
  data.products[2].status = 'Archived'
  assert(!locations(generateSiteSitemap(data)).includes(origin + '/product/fragrance-3'))
})

test('missing dates are omitted; invalid dates, duplicate identities, aliases and unsafe slugs fail closed', () => {
  const noDates = fixture(); delete noDates.products[0].updatedAt
  assert.equal((generateSiteSitemap(noDates).match(/<lastmod>/g) || []).length, 3)
  for (const mutate of [
    data => { data.products[0].updatedAt = 'not-a-date' },
    data => data.products.push({ ...data.products[0] }),
    data => { data.packs[0].slug = data.products[0].slug },
    data => { data.products[0].slug = 'x?filter=1' },
    data => { data.products[0].slug = '../admin' },
    data => { data.products[0].name = '' },
    data => { data.seo = [{ slug: '/terms', active: true, robots: 'index,follow' }] },
    data => { data.seo = [{ slug: '/about', active: true, robots: '' }, { slug: '/about', active: true, robots: '' }] },
  ]) { const data = fixture(); mutate(data); assert.throws(() => generateSiteSitemap(data), error) }
  assert.throws(() => generateSiteSitemap({...fixture(),policies:[]}, { policyCmsDelivery: true }), error)
  const saved = fixture(); saved.seo = [{ slug: '/about', active: true, robots: 'index,follow', updatedAt: stamp }]
  assert.match(generateSiteSitemap(saved), /\/about<\/loc><lastmod>2026-12-01T10:00:00.000Z<\/lastmod>/)
})

test('bounded complete enumeration rejects overflow and excessive input; XML escaping obeys XML 1.0', () => {
  const data = fixture(); data.products = Array.from({ length: SITE_DISCOVERY_LIMITS.products + 1 }, (_, i) => row(i + 10)); data.packs = []
  assert.throws(() => generateSiteSitemap(data), error)
  const large = fixture(); large.extra = 'x'.repeat(SITE_DISCOVERY_LIMITS.sourceBytes)
  assert.throws(() => generateSiteSitemap(large), error)
  assert.equal(escapeSitemapXml('&<>"\''), '&amp;&lt;&gt;&quot;&apos;')
  const xml = `<test>${escapeSitemapXml('&<>"\'🌹')}</test>`, parser = new SaxesParser()
  let value = ''; parser.on('text', text => { value += text }); parser.write(xml).close()
  assert.equal(value, '&<>"\'🌹'); assert.throws(() => escapeSitemapXml('\u0001'))
})

test('full supported catalogue boundary is emitted without truncation; excess XML fails rather than slicing', () => {
  const data = fixture(); data.products = Array.from({ length: 1000 }, (_, i) => row(i + 10)); data.packs = []
  assert.equal(locations(generateSiteSitemap(data)).length, 1011)
  for (const product of data.products) product.slug = product.slug + '-x'.repeat(90)
  assert.throws(() => generateSiteSitemap(data), error)
})

function sanityFixture(change = () => {}) {
  const documents = makeSanityBlogDocuments()
  for (const row of documents) {
    if (row._type === 'blogPost' && row.canonicalUrl) row.canonicalUrl = row.canonicalUrl.replace('https://shop.example.invalid', origin)
    if (row._type === 'sanity.imageAsset') row.url = row.url.replace('/fixture/', '/6n1y88j4/')
  }
  change(documents)
  const native = createSanityBlogClientFixture(documents, { honorPerspective: false })
  const service = new BlogV1Service(new BlogRepository({ source: createSanityBlogSource({ client: native.client }), canonicalOrigin: origin }))
  return { ...native, service }
}

test('body-free real GROQ preserves published/noindex semantics and existing blog sitemap URLs', async () => {
  const state = sanityFixture(rows => { rows.find(row => row._id === 'post-a').noIndex = true })
  const summaries = await state.service.snapshotSummaries(), data = fixture(); data.articles = summaries
  const xml = generateSiteSitemap(data), blogXml = await createBlogSitemap({ service: state.service, canonicalOrigin: origin }).generate()
  assert.equal(summaries.length, 4); assert.equal(state.calls[0].query, SANITY_BLOG_SUMMARY_SNAPSHOT_QUERY)
  assert.doesNotMatch(state.calls[0].query, /\bbody\b|token|internalNotes/)
  assert.equal(state.calls[0].options.perspective, 'published'); assert.equal(state.calls[0].options.useCdn, false)
  assert(summaries.every(article => !('body' in article)))
  assert.deepEqual(locations(xml).filter(url => url.startsWith(origin + '/blogs/')).sort(), locations(blogXml).sort())
  assert(locations(xml).includes(origin + '/blogs'))
  assert.doesNotMatch(xml, /PRIVATE|drafts|versions|unpublished-article|fragrance-journal/)
})

test('empty Sanity is valid; malformed canonical, invalid published references, duplicate slugs and overflow fail', async () => {
  const empty = sanityFixture(rows => { for (let i = rows.length - 1; i >= 0; i--) if (rows[i]._type === 'blogPost') rows.splice(i, 1) })
  const data = fixture(); data.articles = await empty.service.snapshotSummaries()
  assert(!locations(generateSiteSitemap(data)).includes(origin + '/blogs'))
  for (const change of [
    rows => { rows.find(row => row._id === 'post-a').canonicalUrl = 'https://evil.invalid/blogs/fragrance-journal' },
    rows => { rows.find(row => row._id === 'post-a').author._ref = 'drafts.author-a' },
    rows => { rows.find(row => row._id === 'post-b').slug.current = 'fragrance-journal' },
    rows => { const template = rows.find(row => row._id === 'post-a'); for (let i = 0; i < 51; i++) rows.push({ ...structuredClone(template), _id: `added-${i}`, slug: { current: `added-${i}` } }) },
  ]) await assert.rejects(sanityFixture(change).service.snapshotSummaries(), /Articles are temporarily unavailable/)
  const articles = await sanityFixture().service.snapshotSummaries()
  for (const mutate of [article => { article.seo.canonicalUrl += '?x=1' }, article => { article.id = 'drafts.post-a' }, article => { article.updatedAt = 'invalid' }]) {
    const data = fixture(); data.articles = structuredClone(articles); mutate(data.articles[0]); assert.throws(() => generateSiteSitemap(data), error)
  }
  const duplicate = fixture(); duplicate.articles = [articles[0], articles[0]]; assert.throws(() => generateSiteSitemap(duplicate), error)
})

function database({ transform = (_table, result) => result, failBlogs = false } = {}) {
  const calls = []
  const data = {
    products: [row(1), row(4, 'tester_pack')].map(p => ({ ...p, commerce_kind: p.commerceKind, updated_at: p.updatedAt, private: 'PRIVATE' })),
    seo_settings: [{ route_path: '/about', active: true, robots: 'index,follow', private: 'PRIVATE' }],
    tester_packs: [{ product_id: id(4), mode: 'configurable', updated_at: stamp }],
  }
  const client = { from(table) {
    const call = { table, operations: [] }; calls.push(call)
    const query = {}
    for (const method of ['select', 'eq', 'in', 'order', 'range']) query[method] = (...args) => { call.operations.push([method, ...args]); return query }
    query.abortSignal = async signal => { assert(signal instanceof AbortSignal); return transform(table, { data: data[table], count: data[table].length, error: null }) }
    return query
  } }
  const blogs = { async snapshotSummaries() { if (failBlogs) throw Error('PRIVATE'); return [] } }
  return { client, blogs, calls, policies: { snapshotPublished: async () => cmsPolicies() } }
}

test('minimal source reads require exact complete counts and definitions; outputs strip private fields', async () => {
  const state = database(), result = await createSiteDiscoveryLoader(state)(new AbortController().signal)
  assert.equal(result.products.length, 1); assert.equal(result.packs.length, 1)
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE|private/)
  assert.deepEqual(state.calls.map(call => call.table), ['products', 'seo_settings', 'tester_packs'])
  for (const call of state.calls) {
    const select = call.operations.find(op => op[0] === 'select')
    assert.equal(select[1].includes('*'), false); assert.deepEqual(select[2], { count: 'exact' })
    assert(call.operations.some(op => op[0] === 'order')); assert(call.operations.some(op => op[0] === 'range'))
  }
  assert(state.calls[0].operations.some(op => op[0] === 'eq' && op[1] === 'status' && op[2] === 'Published'))
  for (const transform of [
    (_table, result) => ({ ...result, count: null }),
    (_table, result) => ({ ...result, count: result.count + 1 }),
    (_table, result) => ({ ...result, error: { message: 'PRIVATE' } }),
    (table, result) => table === 'tester_packs' ? { ...result, data: [], count: 0 } : result,
    (table, result) => table === 'tester_packs' ? { ...result, data: [...result.data, result.data[0]], count: 2 } : result,
    (table, result) => table === 'products' ? { ...result, count: 1001 } : result,
  ]) await assert.rejects(createSiteDiscoveryLoader(database({ transform }))(new AbortController().signal), error)
  await assert.rejects(createSiteDiscoveryLoader(database({ failBlogs: true }))(new AbortController().signal), error)
})

test('composition rejects canonical disagreement and unavailable native public blog delivery before source reads', () => {
  const state = database()
  for (const environment of [{ CLIENT_ORIGIN: origin }, { CLIENT_ORIGIN: 'http://localhost:5173', ENABLE_SANITY_BLOG_API: 'true' },
    { CLIENT_ORIGIN: origin, ENABLE_SANITY_BLOG_API: 'TRUE' }]) assert.throws(() => configuredSiteDiscoveryLoader({ client: state.client, environment }), error)
  assert.equal(state.calls.length, 0)
})

async function start(t, options = {}) {
  const app = express(); app.use(createSiteDiscoveryRouter({ loadSnapshot: async () => fixture(), logger: { warn() {} }, ...options }))
  app.use((_req, res) => res.status(404).end('Unrelated fallback'))
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening')
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) })
  return `http://127.0.0.1:${server.address().port}`
}
const approved = { sitemap: true, robots: true }

test('immutable default holds return 404 with zero source reads and no robots activation', async t => {
  assert.deepEqual(seoDiscoveryRelease, { sitemap: false, robots: false }); assert(Object.isFrozen(seoDiscoveryRelease))
  let reads = 0; const base = await start(t, { loadSnapshot: async () => { reads++; return fixture() } })
  for (const path of ['/sitemap.xml', '/robots.txt']) { const res = await fetch(base + path); assert.equal(res.status, 404); assert.equal(res.headers.get('cache-control'), 'no-store') }
  assert.equal(reads, 0)
})

test('GET/HEAD MIME, no-store, no ETag, methods, exact paths, trusted canonicals and query rejection', async t => {
  const base = await start(t, { release: approved })
  const response = await fetch(base + '/sitemap.xml', { headers: { Host: 'evil.invalid', 'If-None-Match': '*' } })
  assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /^application\/xml; charset=utf-8$/)
  assert.equal(response.headers.get('etag'), null)
  for (const name of ['cache-control', 'cdn-cache-control', 'vercel-cdn-cache-control']) assert.equal(response.headers.get(name), 'no-store')
  const xml = await response.text(); assert(locations(xml).every(url => url.startsWith(origin + '/')))
  for (const path of ['/sitemap.xml', '/robots.txt']) {
    const get = await fetch(base + path), body = await get.text(), head = await fetch(base + path, { method: 'HEAD' })
    assert.equal(head.status, 200); assert.equal(await head.text(), ''); assert.equal(head.headers.get('content-length'), String(Buffer.byteLength(body)))
    const post = await fetch(base + path, { method: 'POST' }); assert.equal(post.status, 405); assert.equal(post.headers.get('allow'), 'GET, HEAD, OPTIONS')
    assert.equal((await fetch(base + path, { method: 'OPTIONS' })).status, 204)
    assert.equal((await fetch(base + path + '?x=1')).status, 400)
    assert.equal((await fetch(base + path + '/')).status, 404)
  }
  const robots = await fetch(base + '/robots.txt'); assert.match(robots.headers.get('content-type'), /^text\/plain; charset=utf-8$/)
  assert.match(await robots.text(), new RegExp(`Sitemap: ${origin.replaceAll('.', '\\.')}\\/sitemap.xml`))
})

test('robots rules keep public APIs and rendering resources crawlable; no unapproved sitemap reference', async t => {
  const text = generateRobots()
  assert.match(text, /User-agent: \*\nAllow: \/\n$/)
  assert.doesNotMatch(text, /Sitemap:|Disallow:|noindex:/)
  const withSitemap = generateRobots({ sitemapApproved: true })
  assert.equal(withSitemap, text + `Sitemap: ${origin}/sitemap.xml\n`)
  assert.doesNotMatch(withSitemap, /Disallow:|noindex:/)
  let reads = 0; const base = await start(t, { release: { robots: true, sitemap: false }, loadSnapshot: async () => { reads++; throw Error() } })
  assert.equal(await (await fetch(base + '/robots.txt')).text(), text); assert.equal(reads, 0)
  assert.equal((await fetch(base + '/sitemap.xml')).status, 404)
})

test('provider, canonical and generation failures return sanitized 503, never partial XML', async t => {
  for (const options of [
    { loadSnapshot: async () => { throw Error('PRIVATE_CREDENTIAL') } },
    { loadSnapshot: async () => ({ ...fixture(), articles: null }) },
    { canonicalReady: () => false },
    { canonicalReady: () => { throw Error('PRIVATE') } },
  ]) {
    const base = await start(t, { release: approved, ...options, logger: { warn() { throw Error('PRIVATE') } } })
    const response = await fetch(base + '/sitemap.xml'); assert.equal(response.status, 503); assert.equal(response.headers.get('retry-after'), '60')
    const body = await response.text(); assert.match(body, error); assert.doesNotMatch(body, /PRIVATE|<urlset>/)
  }
})

test('single in-flight lease rejects overlap and survives timeout until actual operation settles', async t => {
  const work = deferred(), entered = deferred(); let calls = 0, signal
  const base = await start(t, { release: approved, timeoutMs: 30, loadSnapshot: input => {
    calls++; signal = input; entered.resolve(); return calls === 1 ? work.promise : fixture()
  } })
  const first = fetch(base + '/sitemap.xml'); await entered.promise
  assert.equal((await fetch(base + '/sitemap.xml')).status, 503); assert.equal(calls, 1)
  assert.equal((await first).status, 503); assert.equal(signal.aborted, true)
  assert.equal((await fetch(base + '/sitemap.xml')).status, 503); assert.equal(calls, 1)
  work.resolve(fixture()); await new Promise(resolve => setImmediate(resolve))
  assert.equal((await fetch(base + '/sitemap.xml')).status, 200); assert.equal(calls, 2)
})

test('fresh requests observe withdrawals without stale response reuse', async t => {
  const data = fixture(); let calls = 0
  const base = await start(t, { release: approved, loadSnapshot: async () => { calls++; return data } })
  assert.match(await (await fetch(base + '/sitemap.xml')).text(), /product\/fragrance-1/)
  data.products[0].status = 'Draft'
  assert.doesNotMatch(await (await fetch(base + '/sitemap.xml')).text(), /product\/fragrance-1/)
  assert.equal(calls, 2)
})
