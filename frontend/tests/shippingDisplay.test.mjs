import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { loadShippingDisplay, shippingDisplayMessage, neutralShippingMessage } from '../src/services/shippingDisplay.ts'
import { mapPublicSettingsRows } from '../src/services/publicSettingsMapper.ts'
import { contentContext } from '../../shared/storeSettings.js'

const method = { active: true, base_fee: '200.00', free_shipping_threshold: '5000.00' }
function fixture({ methods = [method], rates = [], error = null, throws = false } = {}) {
  const calls = []
  return { calls, from(table) {
    if (throws) throw Error('isolated transport failure')
    const call = { table }; calls.push(call)
    return { select(fields) { call.fields = fields; return this }, eq(key, value) { call.filter = [key, value]; return this },
      limit(cap) { call.cap = cap; return Promise.resolve({ data: table === 'shipping_methods' ? methods : rates, error }) } }
  } }
}

test('existing public reads produce authoritative inclusive shipping copy without private or Admin access', async () => {
  const client = fixture(), shipping = await loadShippingDisplay(client)
  assert.deepEqual(shipping, { available: true, source: 'shipping_methods', defaultShippingFee: 200, freeShippingAbove: 5000 })
  assert.deepEqual(client.calls, [
    { table: 'shipping_methods', fields: 'base_fee,free_shipping_threshold,active', filter: ['active', true], cap: 2 },
    { table: 'shipping_rates', fields: 'id', filter: ['active', true], cap: 1 },
  ])
  const copy = shippingDisplayMessage(shipping)
  assert.match(copy, /Standard delivery: PKR 200/)
  assert.match(copy, /PKR 5,000 or more after discounts, excluding delivery charges/)
  assert.match(copy, /confirmed at checkout/)
  assert.doesNotMatch(copy, /250|7,000|above PKR/)
})

test('missing, unavailable, inactive, malformed or ambiguous configuration makes no monetary promises', async () => {
  const cases = [null, fixture({ methods: [] }), fixture({ methods: null }), fixture({ rates: null }),
    fixture({ error: Error('denied') }), fixture({ throws: true }), fixture({ rates: [{ id: 'override' }] }),
    fixture({ methods: [method, method] }), ...[
      { active: false }, { active: 'true' }, { base_fee: null }, { base_fee: '' }, { base_fee: false },
      { base_fee: -1 }, { base_fee: Infinity }, { free_shipping_threshold: undefined }, { free_shipping_threshold: ' ' },
    ].map(change => fixture({ methods: [{ ...method, ...change }] }))]
  for (const client of cases) {
    const shipping = await loadShippingDisplay(client)
    assert.deepEqual(shipping, { available: false })
    assert.equal(shippingDisplayMessage(shipping), neutralShippingMessage)
  }
  for (const rows of [[], [{ key: 'shipping', value: { defaultShippingFee: 250, freeShippingAbove: 7000 } }]]) {
    assert.equal(shippingDisplayMessage(mapPublicSettingsRows(rows).shipping), neutralShippingMessage, 'legacy projections cannot substantiate charges')
  }
  assert.equal(mapPublicSettingsRows([]).shipping.defaultShippingFee, null)
  assert.equal(mapPublicSettingsRows([]).shipping.freeShippingAbove, null)
})

test('explicit zero amounts and no free-shipping threshold preserve their distinct meanings', async () => {
  const zero = await loadShippingDisplay(fixture({ methods: [{ ...method, base_fee: 0, free_shipping_threshold: 0 }] }))
  assert.match(shippingDisplayMessage(zero), /PKR 0 or more/)
  const none = await loadShippingDisplay(fixture({ methods: [{ ...method, free_shipping_threshold: null }] }))
  assert.equal(none.freeShippingAbove, null)
  assert.doesNotMatch(shippingDisplayMessage(none), /Free shipping/)
})

async function isolatedServer(t) {
  const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), configFile: false, envDir: false,
    server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true },
    plugins: [{ name: 'isolated-shipping-read-fixtures', enforce: 'pre',
      resolveId(id) { if (['./supabaseClient', './publicReviewsService', './fragranceFinderService'].includes(id)) return '\0shipping-fixture:' + id },
      load(id) {
        if (id === '\0shipping-fixture:./supabaseClient') return 'export const fixtureState={client:null,configured:false}; export const getSupabaseClient=()=>fixtureState.client; export const isSupabaseConfigured=()=>fixtureState.configured'
        if (id === '\0shipping-fixture:./publicReviewsService') return 'export const getPublicReviews=async()=>[]'
        if (id === '\0shipping-fixture:./fragranceFinderService') return 'export const getPublicFinderPreferences=async()=>[]'
      } }] })
  t.after(() => server.close())
  return server
}

test('prototype and disconnected loading cannot resurrect bundled shipping claims or announcements', async t => {
  const server = await isolatedServer(t)
  const { storefrontService, fallbackStorefrontData: fallback } = await server.ssrLoadModule('/src/services/storefrontService.ts')
  const { supabaseStorefrontService: supabase } = await server.ssrLoadModule('/src/services/supabaseStorefrontService.ts')
  const { sanityContentService: sanity } = await server.ssrLoadModule('/src/services/sanityContentService.ts')
  const { apiClient } = await server.ssrLoadModule('/src/services/apiClient.ts')
  supabase.getStorefrontData = async () => null; supabase.getSeo = async () => []
  sanity.getHomepage = async () => null; sanity.getBlogs = async () => null
  apiClient.request = async () => ({ ...fallback, shipping: { defaultShippingFee: 250, freeShippingAbove: 7000 },
    settings: { ...fallback.settings, announcementEnabled: true, announcementText: 'Free nationwide shipping above PKR 7,000' } })
  for (const unavailable of [false, true]) {
    if (unavailable) apiClient.request = async () => { throw Error('fixture unavailable') }
    const result = await storefrontService.getStorefrontData()
    assert.equal(result.settings.announcementEnabled, false); assert.equal(result.settings.announcementText, '')
    assert.equal(shippingDisplayMessage(result.shipping), neutralShippingMessage)
    assert.equal(result.shipping.defaultShippingFee, undefined)
  }
})

test('production loading overrides stale display projections and clears amounts after a failed authoritative read', async t => {
  const server = await isolatedServer(t)
  const { storefrontService } = await server.ssrLoadModule('/src/services/storefrontService.ts')
  const { fixtureState } = await server.ssrLoadModule('\0shipping-fixture:./supabaseClient')
  const { supabaseStorefrontService: supabase } = await server.ssrLoadModule('/src/services/supabaseStorefrontService.ts')
  const { sanityContentService: sanity } = await server.ssrLoadModule('/src/services/sanityContentService.ts')
  fixtureState.configured = true; fixtureState.client = fixture()
  supabase.getStorefrontData = async () => ({ products: [], categories: [], collections: [] })
  supabase.getSettings = async () => mapPublicSettingsRows([{ key: 'shipping', value: { defaultShippingFee: 250, freeShippingAbove: 7000 } }])
  supabase.getSeo = async () => []; sanity.getHomepage = async () => null; sanity.getBlogs = async () => null
  const saved = await storefrontService.getStorefrontData()
  assert.equal(saved.shipping.defaultShippingFee, 200); assert.equal(saved.shipping.freeShippingAbove, 5000)
  fixtureState.client = fixture({ error: Error('fixture read unavailable') })
  const unavailable = await storefrontService.getStorefrontData()
  assert.equal(shippingDisplayMessage(unavailable.shipping), neutralShippingMessage)
  assert.equal(unavailable.shipping.defaultShippingFee, undefined)
  supabase.getSettings = async () => { throw Error('fixture settings unavailable') }
  fixtureState.client = fixture()
  const independent = await storefrontService.getStorefrontData()
  assert.equal(independent.shipping.defaultShippingFee, 200)
  assert.equal(independent.settings.announcementEnabled, false)
})

test('real announcement renderer and Settings preview agree on inactive, explicit saved and campaign content', async t => {
  const server = await isolatedServer(t)
  const { StorefrontPreviewProvider } = await server.ssrLoadModule('/src/storefront/StorefrontProvider.tsx')
  const { AnnouncementBar } = await server.ssrLoadModule('/src/components/layout/AnnouncementBar.tsx')
  const { SettingsPreviewContent } = await server.ssrLoadModule('/src/admin/AdminSettingsPreview.tsx')
  const context = active => contentContext([{ key: 'commerce', active: true, value: {
    announcementEnabled: active, announcementText: 'Owner configured announcement', announcementCtaLabel: 'Shop', announcementCtaUrl: '/shop',
  } }, { key: 'contact', active: true, value: { email: 'billing@royal-fusion.com', businessAddress: 'Shop #544, Saddar Bazar, Attock Cantt, Pakistan', phone: '+92 3278647667' } }])
  const render = element => renderToStaticMarkup(h(MemoryRouter, null, element))
  const publicMarkup = (active, banners = []) => {
    const c = context(active)
    return render(h(StorefrontPreviewProvider, { settings: c.settings, homepage: c.homepage, banners }, h(AnnouncementBar)))
  }
  const preview = active => render(h(SettingsPreviewContent, { tab: 'header', context: context(active) }))
  for (const markup of [publicMarkup(false), preview(false)]) assert.doesNotMatch(markup, /aria-label="Announcement"|Owner configured announcement|7,000|Free nationwide/)
  for (const markup of [publicMarkup(true), preview(true)]) assert.match(markup, /Owner configured announcement/)
  assert.match(preview(false), /billing@royal-fusion.com/)
  assert.match(preview(false), /Shop #544, Saddar Bazar/)
  const campaign = { id: 'fixture', enabled: true, position: 'Top announcement bar', title: 'Existing campaign announcement', displayOrder: -1 }
  assert.match(publicMarkup(false, [campaign]), /Existing campaign announcement/)
  assert.match(publicMarkup(true, [campaign]), /Existing campaign announcement/)
  assert.doesNotMatch(publicMarkup(false, [{ ...campaign, enabled: false }]), /aria-label="Announcement"/)
})
