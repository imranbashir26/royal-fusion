import assert from 'node:assert/strict'
import test from 'node:test'
import { createCollectionSchema, updateCollectionSchema } from '../../backend/server/schemas/collectionAdmin.js'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'
import { dashboard } from '../../backend/server/tests/support/seoFixture.js'
import { policyPages, policyRelease } from '../../shared/policyPages.js'
import { productId } from './variantFixtures.mjs'

const collectionId = '60000000-0000-4000-8000-000000000001'
const categoryId = '70000000-0000-4000-8000-000000000001'
const existingImage = 'https://res.cloudinary.com/fixture/image/upload/existing.webp'
const uploadedImage = 'https://res.cloudinary.com/fixture/image/upload/gallery.webp'

function recordLegacyAdminRequests(context) {
  const requests = []
  // Request events are independent of route-handler precedence, fulfillment and abortion.
  context.on('request', request => {
    const path = new URL(request.url()).pathname
    if (path === '/api/admin' || path.startsWith('/api/admin/')) {
      requests.push({ method: request.method(), path })
    }
  })
  return requests
}

function assertNoLegacyAdminRequests(requests) {
  assert.deepEqual(requests, [], 'No legacy /api/admin requests')
}

function adminFixture(permissions = ['*']) {
  return {
    paths: [], requests: [],
    session: {
      authenticated: true, csrfToken: 'fixture-csrf',
      identity: { id: 'actor', email: 'admin@example.invalid', emailVerified: true },
      administrator: { userId: 'actor', name: 'Operator', role: 'Admin', roleKey: 'admin', permissions },
    },
    collections: [{ id: collectionId, name: 'Royal Edit', slug: 'royal-edit', description: '',
      bannerSecureUrl: existingImage, bannerCloudinaryPublicId: 'fixture/existing', bannerAltText: 'Existing banner', image: existingImage, imageUrl: existingImage,
      displayOrder: 0, featured: false, active: true, status: 'Published' }],
    categories: [{ id: categoryId, name: 'Eau de Parfum', slug: 'eau-de-parfum', image: existingImage,
      displayOrder: 0, showOnHomepage: false, active: true, status: 'Published' }],
    products: [{ id: productId, name: 'Baraan', slug: 'baraan', sku: 'RF-BAR-001', commerceKind: 'standard',
      categoryId, category: 'Eau de Parfum', price: 2900, stockQuantity: 12, scentFamily: 'Woody',
      image: existingImage, gallery: [existingImage], active: true, bottleSize: '50 ml', status: 'Published', catalogRevision: '1' }],
  }
}

async function setup(t, admin, path, { checkLegacy = true } = {}) {
  const { page } = await pageFixture(t, { admin })
  const legacyRequests = recordLegacyAdminRequests(page.context())
  if (checkLegacy) t.after(() => assertNoLegacyAdminRequests(legacyRequests))
  page.setDefaultTimeout(15000)
  await page.context().route('**/api/v1/admin/**', async route => {
    const request = route.request(), url = new URL(request.url())
    const method = request.method()
    const body = method === 'GET' || url.pathname.endsWith('/media') ? null : request.postDataJSON()
    admin.paths.push(url.pathname)
    admin.requests.push({ path: url.pathname, method, body, headers: request.headers(), rawBody: request.postData() })
    const reply = data => route.fulfill({ json: { data } })
    if (url.pathname === '/api/v1/admin/seo' && method === 'GET') return reply(dashboard())
    if (url.pathname === '/api/v1/admin/policies') return reply({
      items: policyPages.map(page => ({...page, cmsStatus:'missing', effectiveDate:null, updatedAt:null, revision:null, previewAvailable:false, publishedEffectiveDate:null, editUrl:null, source:policyRelease.publicDeliveryEnabled?'CMS Unavailable':'Static Content'})),
      summary:{total:4,published:0,publishedOnly:0,draftOnly:0,unpublishedChanges:0,missing:4,drafts:0,static:policyRelease.publicDeliveryEnabled?0:4,cmsSelected:0,unavailable:policyRelease.publicDeliveryEnabled?4:0},
      delivery:{enabled:policyRelease.publicDeliveryEnabled,scope:'server-configuration'}, studio:{baseUrl:'http://127.0.0.1:3333',editingEnabled:false}, connection:{checkedAt:'2026-12-03T00:00:00Z'},
    })
    if (url.pathname === '/api/v1/admin/blogs') return reply({items:[], summary:{total:0,published:0,drafts:0,unpublishedChanges:0}, facets:{authors:[],categories:[]}, pagination:{page:1,pageSize:20,total:0,totalPages:0},connection:{status:'connected',projectId:'6n1y88j4',dataset:'production',checkedAt:'2026-12-03T00:00:00Z'},studio:{baseUrl:'http://127.0.0.1:3333',createUrl:'http://127.0.0.1:3333/intent/create/type=blogPost'}})
    if (url.pathname.startsWith('/api/v1/admin/testimonials')) return reply({items:[],total:0,page:1,pageSize:20,summary:{eligible:0,featured:0,notFeatured:0,displayed:0}})
    if (url.pathname === '/api/v1/admin/promotions/summary') return reply({total:0,live:0,scheduled:0,inactive:0,expired:0,asOf:'2026-12-03T00:00:00Z'})
    if (url.pathname === '/api/v1/admin/promotions') return reply({items:[],total:0,page:1,pageSize:20})
    if (url.pathname === '/api/v1/admin/collections/banner-options') return reply([{mediaId:'fixture-media',publicId:'fixture/selected',secureUrl:uploadedImage,ownerProductId:productId,sourceProductId:productId,sourceProductName:'Baraan',altText:'Baraan lifestyle',slots:['hover']}])
    if (/\/collections\/[^/]+\/products$/.test(url.pathname)) return reply(method==='GET'?[]:{success:true,count:body.productIds.length})
    if (url.pathname === '/api/v1/admin/media') return reply({
      secureUrl: uploadedImage, url: uploadedImage, mediaType: 'gallery', productId,
    })
    const resource = url.pathname.split('/')[4]
    const rows = admin[resource]
    if (!rows) return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND', message: 'Unsupported fixture endpoint.' } } })
    if (method === 'GET') {
      if (url.pathname.endsWith(resource)) return reply({ items: rows, total: rows.length, page: 1, pageSize: 25, totalPages: 1 })
      return reply(rows.find(row => url.pathname.endsWith(row.id)))
    }
    const id = method === 'POST' ? (resource === 'collections' ? collectionId : categoryId).replace(/1$/, '2') : url.pathname.split('/').at(-1)
    const row = { ...rows.find(item => item.id === id), ...body, id }
    if (method === 'POST') rows.push(row)
    else rows.splice(rows.findIndex(item => item.id === id), 1, row)
    return reply(row)
  })
  t.after(() => assert.equal(admin.paths.some(path => path.startsWith('/api/admin/')), false, 'No prototype admin request'))
  await page.goto(`${origin}${path}`)
  return page
}

test('legacy request detector catches fulfilled and aborted attempts even when another handler bypasses fixture logging', async t => {
  const admin = adminFixture()
  const page = await setup(t, admin, '/admin/collections', {checkLegacy:false})
  const legacyRequests = recordLegacyAdminRequests(page.context())
  await page.getByRole('heading', { name: 'Collections', exact: true, level: 1 }).waitFor()
  assertNoLegacyAdminRequests(legacyRequests)

  // These page routes run before the harness's context route and never fall through to it.
  await page.route('**/api/admin/**', route => route.request().method() === 'POST'
    ? route.abort()
    : route.fulfill({ json: { data: [] } }))
  const attempts = [
    { method: 'GET', path: '/api/admin/resources/customers' },
    { method: 'POST', path: '/api/admin/media' },
  ]
  for (const attempt of attempts) {
    await Promise.all([
      page.context().waitForEvent('request', { predicate: request => new URL(request.url()).pathname === attempt.path }),
      page.evaluate(async ({ method, path }) => {
        await fetch(path, { method }).catch(() => {})
      }, attempt),
    ])
  }
  assert.deepEqual(legacyRequests, attempts)
  assert.equal(admin.paths.some(path => path.startsWith('/api/admin/')), false, 'Overriding handlers bypass the old fixture log')
  assert.throws(() => assertNoLegacyAdminRequests(legacyRequests), /No legacy \/api\/admin requests/)
})

test('Collections navigation supports modern create/update and a single banner string without legacy uploads', async t => {
  const admin = adminFixture(), page = await setup(t, admin, '/admin/dashboard')
  await page.getByRole('link', { name: 'Curated Collections', exact: true }).click()
  await page.getByRole('heading', { name: 'Collections', exact: true, level: 1 }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/admin/collections')
  await page.getByRole('button', { name: 'Add Collection', exact: true }).click()
  await page.getByLabel('Collection name').fill('New Collection')
  await page.getByLabel('Slug', { exact: false }).fill('new-collection')
  assert.equal(await page.locator('input[type="file"]').count(), 0)
  await page.getByRole('tab', {name:'Banner & Media',exact:true}).click()
  await page.getByRole('button', {name:'View Images',exact:true}).click()
  await page.getByRole('button', {name:'Use hover from Baraan',exact:true}).click()
  await page.getByLabel('Banner alt text').fill('Selected Baraan lifestyle banner')
  await page.getByRole('button', { name: 'Create Collection', exact: true }).click()
  await page.getByText('Collection created with 0 assigned products. Archived / Inactive.', { exact: true }).waitFor()
  const created = admin.requests.find(request => request.method === 'POST')
  assert.equal(created.path, '/api/v1/admin/collections')
  assert.equal(created.headers['x-rf-csrf'], 'fixture-csrf')
  assert.equal(created.body.bannerSecureUrl, uploadedImage)
  assert.equal(created.body.bannerCloudinaryPublicId, 'fixture/selected')
  assert.equal(created.body.active, false)
  assert.equal(createCollectionSchema.parse(created.body).bannerSecureUrl, created.body.bannerSecureUrl)

  // Reloaded DTO aliases must not revive the old image when the canonical image is cleared.
  await page.goto(`${origin}/admin/collections`)
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await page.getByRole('heading', { name: 'Edit Collection', exact: true }).waitFor()
  await page.getByRole('tab', {name:'Banner & Media',exact:true}).click()
  await page.getByRole('button', { name: 'Remove Banner Reference', exact: true }).click()
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click()
  await page.getByText('Collection updated with 0 assigned products. Published / Active.', { exact: true }).waitFor()
  const updated = admin.requests.findLast(request => request.method === 'PUT' && Object.hasOwn(request.body, 'bannerSecureUrl'))
  assert.equal(updated.headers['x-rf-csrf'], 'fixture-csrf')
  assert.equal(updated.body.bannerSecureUrl, '')
  assert.equal(updated.body.bannerCloudinaryPublicId, '')
  assert.equal(updateCollectionSchema.parse(updated.body).bannerSecureUrl, '')
  assert.equal(admin.requests.some(request => request.path.endsWith('/media')), false)
})

test('a new Collection without a banner submits the schema-approved empty string', async t => {
  const admin = adminFixture(), page = await setup(t, admin, '/admin/collections')
  await page.getByRole('button', { name: 'Add Collection', exact: true }).click()
  await page.getByLabel('Collection name').fill('No Banner')
  await page.getByLabel('Slug', { exact: false }).fill('no-banner')
  await page.getByRole('button', { name: 'Create Collection', exact: true }).click()
  await page.getByText('Collection created with 0 assigned products. Archived / Inactive.', { exact: true }).waitFor()
  const created = admin.requests.find(request => request.method === 'POST')
  assert.equal(created.body.bannerSecureUrl, '')
  assert.equal(createCollectionSchema.safeParse(created.body).success, true)
})

const completedModules = [
  ['banners', 'Banners & Campaigns', '/api/v1/admin/promotions'],
  ['blogs', 'Blogs & Scent Journal', '/api/v1/admin/blogs'],
  ['testimonials', 'Testimonials', '/api/v1/admin/testimonials'],
  ['editable-pages', 'Custom Policy Pages', '/api/v1/admin/policies'],
]
for (const [resource, title, endpoint] of completedModules) {
  test(`${resource} opens the completed protected CMS module without prototype or upload requests`, async t => {
    const admin = adminFixture(), page = await setup(t, admin, `/admin/${resource}`)
    await page.getByRole('heading', { name: title, exact: true, level: 1 }).waitFor()
    await page.waitForFunction(() => !document.querySelector('main')?.textContent.includes('Loading '))
    assert.equal(new URL(page.url()).pathname, `/admin/${resource}`)
    assert.equal(await page.getByText('Integration Pending', {exact:true}).count(), 0)
    assert.equal(await page.locator('main input[type="file"]').count(), 0)
    assert.ok(admin.requests.some(request => request.path === endpoint))
    assert.ok(admin.requests.every(request => request.method === 'GET'))
    assert.equal(await page.getByRole('alert').count(), 0)
  })
}

test('SEO workspace and Owner policy dashboard retain separate direct routes and sidebar navigation', async t => {
  const admin = adminFixture(), page = await setup(t, admin, '/admin/seo')
  await page.getByRole('heading', { name:'SEO Settings',exact:true,level:1 }).waitFor()
  await page.getByRole('tab', {name:'SEO Overview',exact:true}).waitFor()
  assert.equal(await page.getByRole('tab').count(), 4)
  await page.getByRole('tab', {name:'Page SEO',exact:true}).click()
  assert.equal(await page.getByRole('tab',{name:'Page SEO',exact:true}).getAttribute('aria-selected'),'true')
  await page.getByRole('navigation', {name:'Admin navigation'}).getByRole('link', {name:'Custom Policy Pages',exact:true}).click()
  await page.getByRole('heading', {name:'Custom Policy Pages',exact:true,level:1}).waitFor()
  await page.getByRole('columnheader',{name:'Content Source',exact:true}).waitFor()
  await page.getByRole('navigation', {name:'Admin navigation'}).getByRole('link', {name:'SEO Settings',exact:true}).click()
  await page.getByRole('heading', {name:'SEO Settings',exact:true,level:1}).waitFor()
  await page.getByRole('tab', {name:'SEO Overview',exact:true}).waitFor()
  assert.ok(admin.requests.every(request => ['/api/v1/admin/seo','/api/v1/admin/policies'].includes(request.path) && request.method==='GET'))
})

test('Products retain their modern API and approved product-media callback with CSRF', async t => {
  const admin = adminFixture(), page = await setup(t, admin, '/admin/products')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('heading', { name: 'Edit Product', exact: true }).waitFor()
  await page.getByRole('tab', {name:'Media & Gallery',exact:true}).click()
  await page.getByLabel('Upload Gallery Images', {exact:true}).setInputFiles({
    name: 'gallery.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=', 'base64'),
  })
  await page.locator(`img[src="${uploadedImage}"]`).waitFor()
  const upload = admin.requests.find(request => request.path === '/api/v1/admin/media')
  assert.equal(upload.method, 'POST')
  assert.equal(upload.headers['x-rf-csrf'], 'fixture-csrf')
  assert.match(upload.headers['content-type'], /^multipart\/form-data; boundary=/)
  assert.ok(upload.rawBody.includes(productId))
  assert.ok(admin.requests.some(request => request.path === `/api/v1/admin/products/${productId}`))
})

test('product occasion and note chips preserve legacy values and submit the existing arrays', { timeout: 90000 }, async t => {
  const admin = adminFixture()
  const legacy = 'Long saved occasion beyond thirty characters'
  admin.products[0].occasion = [legacy]
  admin.products[0].notes = { top: [legacy], middle: ['Jasmine'], base: ['Amber'] }
  const page = await setup(t, admin, '/admin/products')
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('heading', { name: 'Edit Product', exact: true }).waitFor()
  await page.getByRole('tab', {name:'Fragrance Profile',exact:true}).click()
  const occasion = page.getByRole('group', { name: 'Occasion' })
  assert.equal(await occasion.getByRole('button', { name: `Remove ${legacy} from Occasion` }).count(), 1)
  assert.match(await occasion.innerText(), /saved value exceeds 30 characters/)
  await occasion.getByRole('button', { name: '+ Date Night' }).click()
  assert.equal(await occasion.getByRole('button', { name: '✓ Date Night' }).getAttribute('aria-pressed'), 'true')
  const custom = occasion.getByRole('textbox', { name: 'Custom occasion' })
  await occasion.getByRole('button', { name: 'Add Custom' }).click()
  assert.match(await occasion.getByRole('alert').innerText(), /enter one/i)
  await custom.fill('date night')
  await occasion.getByRole('button', { name: 'Add Custom' }).click()
  assert.match(await occasion.getByRole('alert').innerText(), /already selected/i)
  await custom.fill('Rose, Jasmine')
  await occasion.getByRole('button', { name: 'Add Custom' }).click()
  assert.match(await occasion.getByRole('alert').innerText(), /one value at a time/i)
  await custom.fill('🌹'.repeat(31))
  assert.match(await occasion.innerText(), /31\/30 characters/)
  await occasion.getByRole('button', { name: 'Add Custom' }).click()
  assert.match(await occasion.getByRole('alert').innerText(), /30 characters or fewer/i)
  await custom.fill(`  ${'🌹'.repeat(30)}  `)
  await custom.press('Enter')
  assert.equal(await occasion.getByRole('button', { name: `Remove ${'🌹'.repeat(30)} from Occasion` }).count(), 1)
  assert.equal(await custom.inputValue(), '')
  for (const [name, note] of [['Top notes', 'Bergamot'], ['Middle notes', 'Iris'], ['Base notes', 'Vetiver']]) {
    const group = page.getByRole('group', { name })
    await group.getByRole('button', { name: `+ ${note}` }).click()
    const input = group.getByRole('textbox', { name: `Custom ${name.toLowerCase()}` })
    await input.fill(`  Custom ${note}  `)
    await input.press('Enter')
    assert.equal(await group.getByRole('button', { name: `Remove Custom ${note} from ${name}` }).count(), 1)
  }
  await occasion.getByRole('button', { name: 'Remove Date Night from Occasion' }).click()
  assert.equal(await occasion.getByRole('button', { name: '+ Date Night' }).getAttribute('aria-pressed'), 'false')
  for (const [width, height] of [[1440, 900], [1280, 720], [768, 900], [375, 812]]) {
    await page.setViewportSize({ width, height })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true, `No document overflow at ${width}px`)
    assert.equal(await occasion.evaluate(element => element.getBoundingClientRect().right <= window.innerWidth + 1), true, `Occasion field fits at ${width}px`)
  }
  await page.getByRole('tab', {name:'Basic Information',exact:true}).click()
  await page.getByLabel('Product name *').fill('Baraan Updated')
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click()
  await page.getByRole('heading', { name: 'Edit Product', exact: true }).waitFor({ state: 'hidden' })
  const saved = admin.requests.find(request => request.method === 'PUT' && request.path.endsWith(productId))
  assert.deepEqual(saved.body.occasion, [legacy, '🌹'.repeat(30)])
  assert.deepEqual(saved.body.notes, {
    top: [legacy, 'Bergamot', 'Custom Bergamot'],
    middle: ['Jasmine', 'Iris', 'Custom Iris'],
    base: ['Amber', 'Vetiver', 'Custom Vetiver'],
  })
  await page.getByRole('button', { name: 'Add Product', exact: true }).click()
  await page.getByRole('heading', { name: 'Add Product', exact: true }).waitFor()
  await page.getByLabel('Product name *').fill('New Fragrance')
  await page.getByLabel('Slug *').fill('new-fragrance')
  await page.getByLabel('SKU *').fill('RF-NEW-1')
  await page.getByRole('tab', {name:'Pricing & Inventory',exact:true}).click()
  await page.getByLabel('Regular price *').fill('3500')
  await page.getByLabel('Stock quantity *').fill('2')
  await page.getByRole('tab', {name:'Fragrance Profile',exact:true}).click()
  await page.getByLabel('Fragrance family *').fill('Floral')
  await page.getByRole('tab', {name:'Media & Gallery',exact:true}).click()
  await page.getByLabel('Image URL or path', {exact:true}).first().fill('/fixture.webp')
  await page.getByRole('button',{name:'Add URL',exact:true}).first().click()
  await page.getByRole('tab', {name:'Fragrance Profile',exact:true}).click()
  await page.getByRole('group', { name: 'Occasion' }).getByRole('textbox', { name: 'Custom occasion' }).fill('Spring Wedding')
  await page.getByRole('group', { name: 'Occasion' }).getByRole('button', { name: 'Add Custom' }).click()
  await page.getByRole('button', { name: 'Create Product', exact: true }).click()
  await page.getByRole('heading', { name: 'Add Product', exact: true }).waitFor({ state: 'hidden' })
  const created = admin.requests.find(request => request.method === 'POST' && request.path === '/api/v1/admin/products')
  assert.deepEqual(created.body.occasion, ['Spring Wedding'])
  assert.deepEqual(created.body.notes, { top: [], middle: [], base: [] })
})

test('Categories retain their modern create contract and CSRF while unsupported file uploads stay hidden', async t => {
  const admin = adminFixture(), page = await setup(t, admin, '/admin/categories')
  await page.getByRole('button', { name: 'Add Category', exact: true }).click()
  await page.getByLabel('Category name').fill('Royal Category')
  await page.getByLabel('Slug', { exact: false }).fill('royal-category')
  assert.equal(await page.locator('input[type="file"]').count(), 0)
  await page.getByLabel('Category image URL', {exact:true}).fill(existingImage)
  await page.getByRole('button', { name: 'Create Category', exact: true }).click()
  await page.getByText('Category created.', { exact: true }).waitFor()
  const created = admin.requests.find(request => request.method === 'POST')
  assert.equal(created.path, '/api/v1/admin/categories')
  assert.equal(created.headers['x-rf-csrf'], 'fixture-csrf')
  assert.equal(created.body.image, existingImage)
})

test('new routes retain authentication and administrator boundaries', async t => {
  const anonymous = adminFixture()
  anonymous.session = { authenticated: false, csrfToken: 'fixture-csrf' }
  const page = await setup(t, anonymous, '/admin/collections')
  await page.getByRole('heading', { name: 'Admin Login', exact: true }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/admin/login')
  assert.deepEqual(anonymous.paths.filter(path => path.includes('/admin/')), [])
  const customer = adminFixture()
  customer.session.administrator = null
  const customerPage = await setup(t, customer, '/admin/editable-pages')
  await customerPage.getByRole('alert').filter({ hasText: 'Administrator access is required.' }).waitFor()
  assert.deepEqual(customer.paths.filter(path => path.includes('/admin/')), [])
})

test('Collection mutation controls and navigation retain permission checks', async t => {
  const admin = adminFixture(['catalog.read']), page = await setup(t, admin, '/admin/collections')
  await page.getByText('Royal Edit', { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: /^(Add Collection|Edit|Delete)$/ }).count(), 0)
  assert.equal(await page.getByRole('link', { name: 'Curated Collections', exact: true }).count(), 0)
  assert.equal(admin.requests.every(request => request.method === 'GET'), true)
})
