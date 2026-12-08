import assert from 'node:assert/strict'
import test from 'node:test'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'
import {dashboard,mutation as seoMutation,origin as canonicalOrigin} from '../../backend/server/tests/support/seoFixture.js'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const seoScreenshots=mkdtempSync(join(tmpdir(),'rf-seo-workspace-'))

const customerId = '00000000-0000-4000-8000-000000000001', couponId = '00000000-0000-4000-8000-000000000002'
const adminFixture = (permissions = ['*']) => ({ paths: [], requests: [], session: {
  authenticated: true, csrfToken: 'fixture-csrf', identity: { id: 'actor', email: 'admin@example.invalid', emailVerified: true },
  administrator: { userId: 'actor', name: 'Operator', role: 'Admin', roleKey: 'admin', permissions },
}, coupon: { id: couponId, code: 'PARENT10', type: 'Percentage', pricingPolicy:'LEGACY', discountValue: 10, minimumOrderAmount: 0, maxDiscountAmount: null, description: 'Existing parent coupon', startDate: null, endDate: null, usageLimit: 10, perCustomerUsageLimit: 1, status: 'Active', usedCount: 3, updatedAt: '2026-10-10T00:00:00Z' }, seo: dashboard() })
async function setup(t, admin = adminFixture()) {
  const { page } = await pageFixture(t, { admin })
  page.setDefaultTimeout(15000)
  const legacy = []
  page.context().on('request', req => { if (new URL(req.url()).pathname.startsWith('/api/admin/')) legacy.push(req.url()) })
  t.after(() => assert.deepEqual(legacy, []))
  if (admin) await page.route('**/api/v1/admin/**', async route => {
    const req = route.request(), url = new URL(req.url()), [, , , , resource, id, action] = url.pathname.split('/')
    admin.requests.push({ path: url.pathname, method: req.method(), body: req.postDataJSON(), headers: req.headers() })
    if (admin.mode === 'error') return route.fulfill({ status: 503, json: { error: { message: 'secret database stack trace' } } })
    if (admin.mode === 'expired') { admin.session = { authenticated: false, csrfToken: 'fixture-csrf' }; return route.fulfill({ status: 401, json: { error: { code: 'SESSION_EXPIRED' } } }) }
    const customer = { id: customerId, name: 'Aisha', email: 'aisha@example.invalid', phone: '03001234567', status: 'Active', createdAt: '2026-10-10T00:00:00Z' }
    let data
    if (resource === 'customers') {
      if (action === 'orders') data = { items: [{ id: 'linked-order', orderNumber: 'RF-VERIFIED', status: 'Pending', paymentStatus: 'Unpaid', total: 3150, currency: 'PKR' }], total: 1, page: 1, pageSize: 10 }
      else if (id) data = { ...customer, addressesTruncated: false, addresses: [{ id: 'address', label: 'Home', recipient_name: 'Aisha', phone: '03001234567', address_line_1: 'Canonical address', address_line_2: '', city: 'Karachi', province: 'Sindh', postal_code: '', country_code: 'PK', is_default: true }] }
      else data = { items: url.searchParams.get('page') === '2' || url.searchParams.get('search') === 'missing' ? [] : [customer], total: 21, page: Number(url.searchParams.get('page')), pageSize: 20 }
    } else if (resource === 'coupons') {
      if (['POST', 'PUT'].includes(req.method())) {
        if (admin.pending) await admin.pending
        admin.coupon = { ...admin.coupon, ...req.postDataJSON(), updatedAt: '2026-10-10T00:00:01Z' }; data = admin.coupon
      } else if (id === 'summary') data = {totalCoupons:1,activeCoupons:admin.coupon.status==='Active'?1:0,inactiveCoupons:admin.coupon.status==='Inactive'?1:0,totalRedemptions:3}
      else if (id) data = { ...admin.coupon, productIds: ['monetary-parent-pack'], categoryIds: ['parent-category'], legacyProductIds: [], legacyCategoryIds: [], restrictionsTruncated: false, redemptionCount: 3, redemptions: [{ id: 'redemption', discount_amount: 45, created_at: '2026-10-09' }], ...admin.restrictions }
      else data = { items: [admin.coupon], total: 1, page: 1, pageSize: 20, validityAsOf:'2026-12-01' }
    } else if (resource === 'seo') {
      if (req.method() === 'PUT') {
        if(admin.writeMode==='conflict')return route.fulfill({status:409,json:{error:{code:'SEO_CONFLICT',message:'Explicitly reload and review.'}}})
        if(admin.writeMode==='uncertain')return route.abort('connectionreset')
        data = seoMutation(admin.seo.pages.find(p=>p.pageKey===id),req.postDataJSON().patch)
        admin.seo.pages=admin.seo.pages.map(p=>p.pageKey===id?data.page:p)
      } else data = admin.seo
    }
    return route.fulfill({ json: { data } })
  })
  return page
}

test('customers navigation, canonical addresses, order links and pagination remain read-only and permission-scoped', async t => {
  const admin = adminFixture(['customers.read', 'orders.read']), page = await setup(t, admin)
  await page.goto(`${origin}/admin/customers`)
  await page.getByRole('navigation', { name: 'Admin navigation' }).getByRole('link', { name: 'Customer Database', exact: true }).waitFor()
  await page.getByRole('button', { name: 'View customer Aisha', exact: true }).click()
  await page.getByText(/Canonical address/).waitFor()
  await page.getByRole('link', { name: 'RF-VERIFIED', exact: true }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'RF-VERIFIED' }).getAttribute('href'), '/admin/orders/linked-order')
  await page.getByRole('button', { name: 'Close customer', exact: true }).click()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await page.getByText('No customers match this search.', { exact: true }).waitFor()
  assert.ok(admin.requests.every(req => req.method === 'GET'))
  const limited = adminFixture(['customers.read']), other = await setup(t, limited)
  await other.goto(`${origin}/admin/customers`); await other.getByRole('button', { name: 'View customer Aisha', exact: true }).click()
  await other.getByText(/Canonical address/).waitFor()
  assert.equal(await other.getByText('Order history', { exact: true }).count(), 0)
  assert.equal(limited.requests.some(req => req.path.endsWith('/orders')), false)
})

test('coupon details and configuration/status updates preserve restrictions and usage with CSRF transport', async t => {
  const admin = adminFixture(['coupons.manage']), page = await setup(t, admin)
  await page.goto(`${origin}/admin/coupons`)
  await page.getByRole('button', { name: 'View coupon PARENT10', exact: true }).click()
  await page.getByText('Product restrictions: Modern restrictions', { exact: true }).waitFor()
  await page.getByText('Product restrictions: Modern restrictions', {exact:true}).click()
  await page.getByText('Modern IDs: monetary-parent-pack', { exact: true }).waitFor()
  await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click()
  await page.getByRole('button', { name: 'Edit coupon PARENT10', exact: true }).click()
  assert.equal(await page.getByRole('dialog').getByRole('textbox',{name:/^Coupon code/}).isDisabled(), true)
  assert.equal(await page.getByRole('combobox', {name:/^Coupon type/}).isDisabled(), true)
  await page.getByRole('tab',{name:'Status & Summary',exact:true}).click()
  await page.getByRole('switch',{name:'Coupon active',exact:true}).click()
  await page.getByRole('button', { name: /^(Create Coupon|Save Changes)$/, exact: true }).click()
  await page.getByRole('status').filter({ hasText: /^(PARENT10 changes saved\.|SAFE10 created\.|GLOBALCAP created\.)$/ }).waitFor()
  const mutations = admin.requests.filter(req => req.method === 'PUT')
  assert.equal(mutations.length, 1); assert.equal(mutations[0].headers['x-rf-csrf'], 'fixture-csrf')
  assert.equal(mutations[0].body.expectedUpdatedAt, '2026-10-10T00:00:00Z')
  assert.equal(mutations[0].body.status, 'Inactive'); assert.equal('usedCount' in mutations[0].body, false)
  assert.equal('productIds' in mutations[0].body, false); assert.equal(admin.coupon.usedCount, 3)
})

test('coupon creation defaults inactive and blocks duplicate submissions while pending', async t => {
  const admin = adminFixture(['coupons.manage']), page = await setup(t, admin)
  let release; admin.pending = new Promise(resolve => { release = resolve })
  await page.goto(`${origin}/admin/coupons`)
  await page.getByRole('button', { name: 'Add Coupon', exact: true }).click()
  await page.getByRole('dialog').getByRole('textbox',{name:/^Coupon code/}).fill('SAFE10')
  await page.getByRole('button', { name: /^(Create Coupon|Save Changes)$/, exact: true }).click()
  try {
    await page.getByRole('button', { name: 'Saving…', exact: true }).waitFor()
    await page.locator('form#coupon-form, .coupon-modal form').evaluate(form => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
  } finally { release() }
  await page.getByRole('status').filter({ hasText: /^(PARENT10 changes saved\.|SAFE10 created\.|GLOBALCAP created\.)$/ }).waitFor()
  const mutations = admin.requests.filter(req => req.method === 'POST')
  assert.equal(mutations.length, 1); assert.equal(mutations[0].body.status, 'Inactive'); assert.equal('usedCount' in mutations[0].body, false)
})

test('SEO guarded editor retains per-page drafts, saves intentional fields and preserves read-only controls', async t => {
  const admin = adminFixture(['seo.manage']), page = await setup(t, admin)
  await page.goto(`${origin}/admin/seo`)
  await page.getByRole('tab',{name:'Page SEO',exact:true}).click()
  await page.getByLabel('Storefront page', { exact: true }).selectOption('contact')
  await page.getByLabel('SEO title', { exact: true }).fill('Contact Royal Fusion')
  await page.getByLabel('Canonical URL', { exact: true }).fill(`${canonicalOrigin}/contact`)
  await page.getByLabel('Storefront page', { exact: true }).selectOption('home')
  await page.getByLabel('Meta description', { exact: true }).fill('Home unsaved description')
  await page.getByLabel('Storefront page', { exact: true }).selectOption('contact')
  assert.equal(await page.getByLabel('SEO title', { exact: true }).inputValue(),'Contact Royal Fusion')
  await page.getByRole('tab',{name:'Social Sharing',exact:true}).click()
  assert.equal(await page.getByLabel('Existing Open Graph image (read-only)',{exact:true}).getAttribute('readonly'),'')
  await page.getByRole('tab',{name:'Page SEO',exact:true}).click()
  for(let i=0;i<3;i++)await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))})
  assert.equal(await page.getByLabel('SEO title', { exact: true }).inputValue(),'Contact Royal Fusion')
  await page.getByRole('button', { name: 'Save Page SEO', exact: true }).click()
  await page.getByRole('status').filter({ hasText: 'SEO settings saved.' }).waitFor()
  const saved = admin.requests.find(req => req.method === 'PUT')
  assert.equal(saved.path, '/api/v1/admin/seo/contact'); assert.equal(saved.headers['x-rf-csrf'], 'fixture-csrf')
  assert.deepEqual(saved.body,{patch:{title:'Contact Royal Fusion',canonicalUrl:`${canonicalOrigin}/contact`},expectedRevision:{contractVersion:15,pageKey:'contact',routePath:'/contact',state:'absent',token:null}})
  await page.getByText('Inactive saved metadata',{exact:true}).waitFor()
  await page.getByLabel('Storefront page', { exact: true }).selectOption('home')
  assert.equal(await page.getByLabel('Meta description', { exact: true }).inputValue(),'Home unsaved description')
  page.once('dialog',dialog=>dialog.dismiss())
  await page.getByRole('button',{name:'Reload SEO Settings',exact:true}).click()
  assert.equal(await page.getByLabel('Meta description', { exact: true }).inputValue(),'Home unsaved description')
  page.once('dialog',dialog=>dialog.dismiss())
  await page.locator('a[href="/admin/dashboard"]').first().click()
  assert.equal(new URL(page.url()).pathname,'/admin/seo')
  assert.equal(await page.getByLabel('Meta description', { exact: true }).inputValue(),'Home unsaved description')
  assert.equal(await page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}))),true)
  assert.doesNotMatch(await page.getByLabel('Storefront page').innerText(), /blog|journal|product/)
  assert.equal(admin.requests.filter(req=>req.method==='PUT').length,1)
})

test('SEO workspace tabs, empty metrics, previews and responsive layouts are honest and read-only', {timeout:180000},async t=>{
  const admin=adminFixture(['seo.manage']),page=await setup(t,admin)
  await page.goto(`${origin}/admin/seo`);await page.getByText('Guarded SEO adapter ready',{exact:true}).waitFor()
  assert.deepEqual(await page.locator('.seo-stat strong').allTextContents(),['6','0','0','6'])
  assert.deepEqual(await page.locator('.seo-completeness strong').allTextContents(),['0 / 6','0 / 6','0 / 6'])
  assert.equal(await page.getByRole('button',{name:/Edit Page SEO for/}).count(),6)
  await page.getByRole('button',{name:'Edit Page SEO for Contact',exact:true}).click()
  assert.equal(await page.getByLabel('Storefront page',{exact:true}).inputValue(),'contact')
  assert.equal(await page.getByLabel('SEO title',{exact:true}).inputValue(),'')
  assert.equal(await page.getByRole('button',{name:'Save Page SEO',exact:true}).isDisabled(),true)
  assert.equal(await page.locator('.seo-search-preview .seo-preview-url').textContent(),canonicalOrigin+'/contact')
  await page.getByRole('button',{name:'Mobile',exact:true}).click()
  assert(await page.locator('.seo-search-preview').evaluate(el=>el.getBoundingClientRect().width<=361))
  await page.getByText('Current storefront fallback (read-only)',{exact:true}).click()
  assert((await page.locator('.seo-fallback').textContent()).includes(canonicalOrigin+'/contact'))
  await page.getByRole('tab',{name:'Page SEO',exact:true}).focus();await page.keyboard.press('End')
  assert.equal(await page.getByRole('tab',{name:'Technical SEO',exact:true}).getAttribute('aria-selected'),'true')
  assert.equal(await page.getByRole('tabpanel',{name:'Technical SEO',exact:true}).locator('input,select,textarea,button').count(),0)
  await page.getByText('Structured data',{exact:true}).waitFor();await page.getByText('Google Search Console',{exact:true}).waitFor()
  await page.getByRole('tab',{name:'Technical SEO',exact:true}).press('Home')
  assert.equal(await page.getByRole('tab',{name:'SEO Overview',exact:true}).getAttribute('aria-selected'),'true')
  for(const width of [320,375,768,1280]){
    await page.setViewportSize({width,height:950})
    for(const tab of ['SEO Overview','Page SEO','Social Sharing','Technical SEO']){
      await page.getByRole('tab',{name:tab,exact:true}).click()
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),`${tab} page overflow at ${width}`)
      const bounds=await page.getByRole('tab',{name:tab,exact:true}).evaluate(el=>({bg:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,controls:el.getAttribute('aria-controls'),connected:!!document.getElementById(el.getAttribute('aria-controls'))}))
      assert.equal(bounds.bg,'rgb(117, 22, 49)');assert.equal(bounds.color,'rgb(255, 255, 255)');assert(bounds.connected)
      if(tab==='Social Sharing'){await page.getByText('No sharing image available',{exact:true}).waitFor();assert.equal(await page.getByLabel('Cloudinary public ID (read-only)',{exact:true}).getAttribute('readonly'),'')}
      if(width===375||width===1280)await page.screenshot({path:join(seoScreenshots,`${width}-${tab.replaceAll(' ','-')}.png`),fullPage:true})
    }
  }
  assert(admin.requests.every(r=>r.method==='GET'));console.log('Isolated SEO screenshots: '+seoScreenshots)
})

test('SEO Page and Social saves share only the acknowledged revision and retain other drafts',async t=>{
  const admin=adminFixture(['seo.manage']),page=await setup(t,admin)
  await page.goto(`${origin}/admin/seo`);await page.getByRole('tab',{name:'Page SEO',exact:true}).click()
  await page.getByLabel('SEO title',{exact:true}).fill('Page fixture title')
  await page.getByRole('tab',{name:'Social Sharing',exact:true}).click();await page.getByLabel('Open Graph title',{exact:true}).fill('Social fixture title')
  await page.getByRole('tab',{name:'Page SEO',exact:true}).click();await page.getByRole('button',{name:'Save Page SEO',exact:true}).click()
  await page.getByRole('status').filter({hasText:'SEO settings saved.'}).waitFor()
  assert.deepEqual(admin.requests.filter(r=>r.method==='PUT')[0].body.patch,{title:'Page fixture title'})
  const revision=structuredClone(admin.seo.pages[0].revision)
  await page.getByRole('tab',{name:'Social Sharing',exact:true}).click();assert.equal(await page.getByLabel('Open Graph title',{exact:true}).inputValue(),'Social fixture title')
  await page.getByRole('button',{name:'Save Social Sharing',exact:true}).click();await page.getByText('No pending changes',{exact:true}).waitFor()
  const writes=admin.requests.filter(r=>r.method==='PUT');assert.equal(writes.length,2);assert.deepEqual(writes[1].body.patch,{ogTitle:'Social fixture title'});assert.deepEqual(writes[1].body.expectedRevision,revision)
  assert.equal(admin.seo.pages[0].readOnly.active,false)
  await page.getByRole('tab',{name:'SEO Overview',exact:true}).click();assert.deepEqual(await page.locator('.seo-stat strong').allTextContents(),['6','1','0','5'])
  await page.getByRole('tab',{name:'Page SEO',exact:true}).click();await page.getByLabel('SEO title',{exact:true}).fill('New pending page title')
  await page.getByRole('tab',{name:'Social Sharing',exact:true}).click();await page.getByLabel('Open Graph description',{exact:true}).fill('Retained social description')
  await page.getByRole('tab',{name:'Page SEO',exact:true}).click();await page.getByRole('button',{name:'Discard Page SEO',exact:true}).click()
  assert.equal(await page.getByLabel('SEO title',{exact:true}).inputValue(),'Page fixture title')
  await page.getByRole('tab',{name:'Social Sharing',exact:true}).click();assert.equal(await page.getByLabel('Open Graph description',{exact:true}).inputValue(),'Retained social description')
})

test('SEO shared conflicts and uncertain outcomes block replay without losing tab drafts',async t=>{
  for(const failure of ['conflict','uncertain']){
    const admin=adminFixture(['seo.manage']);admin.writeMode=failure;const page=await setup(t,admin)
    await page.goto(`${origin}/admin/seo`);await page.getByRole('tab',{name:'Page SEO',exact:true}).click();await page.getByLabel('SEO title',{exact:true}).fill('Retained title')
    await page.getByRole('tab',{name:'Social Sharing',exact:true}).click();await page.getByLabel('Open Graph title',{exact:true}).fill('Retained social')
    await page.getByRole('button',{name:'Save Social Sharing',exact:true}).click();await page.getByRole('alert').filter({hasText:'Your edits and original revision are retained'}).waitFor()
    assert.equal(await page.getByLabel('Open Graph title',{exact:true}).inputValue(),'Retained social');assert.equal(await page.getByRole('button',{name:'Save Social Sharing',exact:true}).isDisabled(),true)
    await page.getByRole('tab',{name:'Page SEO',exact:true}).click();assert.equal(await page.getByLabel('SEO title',{exact:true}).inputValue(),'Retained title');assert.equal(await page.getByRole('button',{name:'Save Page SEO',exact:true}).isDisabled(),true)
    assert.equal(admin.requests.filter(r=>r.method==='PUT').length,1);assert.equal(admin.seo.pages[0].revision.state,'absent')
  }
})

test('SEO saved active/inactive coverage and existing imagery remain read-only without RPC availability',async t=>{
  const admin=adminFixture(['seo.manage'])
  admin.seo.pages[0]=seoMutation(admin.seo.pages[0],{title:'Active fixture',description:'Saved description',ogTitle:'Social fixture',ogDescription:'Saved social'}).page
  Object.assign(admin.seo.pages[0].readOnly,{active:true,robots:'noindex,follow',ogImage:'https://catalog.invalid/seo-fixture.webp',ogImagePublicId:'fixture/owned-image'})
  admin.seo.pages[1]=seoMutation(admin.seo.pages[1],{title:'Inactive fixture'}).page
  admin.seo.writeAccess={enabled:false,code:'SEO_RELEASE_UNAVAILABLE'};admin.seo.pages.forEach(p=>p.revision=null)
  const original=structuredClone(admin.seo),page=await setup(t,admin)
  await page.route('**/seo-fixture.webp',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#751631"/></svg>'}))
  await page.goto(`${origin}/admin/seo`);await page.getByText('Read-only — Release 015 unavailable',{exact:true}).waitFor()
  assert.deepEqual(await page.locator('.seo-stat strong').allTextContents(),['6','2','1','4'])
  await page.getByRole('tab',{name:'Page SEO',exact:true}).click();assert.equal(await page.getByLabel('SEO title',{exact:true}).getAttribute('readonly'),'')
  await page.getByText('Active saved metadata',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Save Page SEO',exact:true}).isDisabled(),true)
  await page.getByRole('tab',{name:'Social Sharing',exact:true}).click();await page.getByRole('img',{name:'Existing sharing image preview'}).waitFor()
  assert.equal(await page.getByLabel('Cloudinary public ID (read-only)',{exact:true}).inputValue(),'fixture/owned-image')
  assert.equal(await page.getByLabel('Cloudinary public ID (read-only)',{exact:true}).getAttribute('readonly'),'')
  assert.equal(await page.locator('input[type=file],button[role=switch]').count(),0)
  await page.getByRole('tab',{name:'Technical SEO',exact:true}).click();await page.getByText('Robots: noindex,follow',{exact:true}).waitFor()
  assert.deepEqual(admin.seo,original);assert(admin.requests.every(r=>r.method==='GET'))
})

test('unrelated permission hides each Phase 3 navigation item and denies direct routes without requests', async t => {
  for (const route of ['customers', 'coupons', 'seo']) {
    const admin = adminFixture(['contact_messages.manage']), page = await setup(t, admin)
    await page.goto(`${origin}/admin/${route}`)
    await page.getByRole('alert').filter({ hasText: 'You do not have permission' }).waitFor()
    assert.equal(await page.getByRole('navigation', { name: 'Admin navigation' }).locator(`a[href="/admin/${route}"]`).count(), 0)
    assert.deepEqual(admin.requests, [])
  }
})

test('Phase 3 errors are safe and expired sessions return to Admin Login', async t => {
  for (const route of ['customers', 'coupons', 'seo']) {
    const admin = adminFixture(); admin.mode = 'error'; const page = await setup(t, admin)
    await page.goto(`${origin}/admin/${route}`)
    await page.getByRole('alert').filter({ hasText: route === 'seo' ? 'SEO settings could not be refreshed. Existing edits are retained; writes are disabled.' : 'This request could not be completed.' }).first().waitFor()
    assert.doesNotMatch(await page.locator('main').innerText(), /secret database|stack trace/)
  }
  const admin = adminFixture(); admin.mode = 'expired'; const page = await setup(t, admin)
  await page.goto(`${origin}/admin/customers`)
  await page.getByRole('heading', { name: 'Admin Login', exact: true }).waitFor()
})

test('public SEO read safely renders literal metadata, preserves intentional robots and clears route-specific state', async t => {
  const page = await setup(t, null), requests = [], title = 'Contact <script>window.__seoInjected=true</script>'
  await page.route('**/rest/v1/seo_settings**', route => {
    requests.push(new URL(route.request().url()))
    return route.fulfill({ json: [{ active: true, route_path: '/contact', title, description: 'Contact us', robots: 'noindex,follow', canonical_url: 'https://royalfusion.example/contact', og_image_secure_url: 'javascript:alert(1)' }, { active: false, route_path: '/about', title: 'Inactive' }], headers: { 'access-control-allow-origin': '*' } })
  })
  await page.goto(`${origin}/contact`)
  await page.waitForFunction(() => document.title === 'Contact')
  assert.equal(await page.evaluate(() => window.__seoInjected), undefined)
  assert.equal(await page.locator('head script').filter({ hasText: 'window.__seoInjected' }).count(), 0)
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,follow')
  assert.equal(await page.locator('meta[property="og:image"]').count(), 0)
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), `${canonicalOrigin}/contact`)
  assert.ok(requests.length > 0); assert.ok(requests.every(url => url.searchParams.get('active') === 'eq.true'))
  assert.ok(requests.every(url => !/admin|updated_at|public_id/.test(url.searchParams.get('select'))))
  await page.goto(`${origin}/about?tracking=1`)
  await page.waitForFunction(expected => document.querySelector('link[rel="canonical"]')?.href === expected, `${canonicalOrigin}/about`)
  assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'), 'noindex,follow')
  assert.notEqual(await page.title(), 'Inactive')
})

test('coupon details display legacy-only and mixed restrictions accurately without mutation requests', async t => {
  for (const [source, modern] of [['Historical restrictions', []], ['Mixed sources', ['modern-parent']]]) {
    const admin = adminFixture(['coupons.manage'])
    admin.restrictions = { productIds: modern, categoryIds: modern.length ? ['modern-category'] : [], legacyProductIds: ['historical-parent'], legacyCategoryIds: ['historical-category'] }
    const page = await setup(t, admin)
    await page.goto(`${origin}/admin/coupons`)
    await page.getByRole('button', { name: 'View coupon PARENT10', exact: true }).click()
    const details = page.getByRole('dialog')
    await details.getByText(`Product restrictions: ${source}`, { exact: true }).waitFor()
    await details.getByText(`Category restrictions: ${source}`, { exact: true }).waitFor()
    await details.getByText(/Product restrictions:/).click()
    await details.getByText('Historical IDs: historical-parent', { exact: true }).waitFor()
    await details.getByText(/Category restrictions:/).click()
    await details.getByText('Historical IDs: historical-category', { exact: true }).waitFor()
    if (modern.length) {
      await details.getByText('Modern IDs: modern-parent', { exact: true }).waitFor()
      await details.getByText('Modern IDs: modern-category', { exact: true }).waitFor()
    }
    assert.doesNotMatch(await details.innerText(), /Unrestricted|All monetary parent products|All categories/)
    assert.ok(admin.requests.every(req => req.method === 'GET'))
    assert.deepEqual(admin.restrictions.legacyProductIds, ['historical-parent'])
  }
})

test('coupon details tolerate missing/null arrays and mark unrestricted only when both sources are empty', async t => {
  const admin = adminFixture(['coupons.manage'])
  admin.restrictions = { productIds: null, categoryIds: undefined, legacyProductIds: ['historical-parent'], legacyCategoryIds: null }
  const page = await setup(t, admin)
  await page.goto(`${origin}/admin/coupons`)
  await page.getByRole('button', { name: 'View coupon PARENT10', exact: true }).click()
  const details = page.getByRole('dialog')
  await details.getByText('Product restrictions: Historical restrictions', { exact: true }).waitFor()
  await details.getByText(/Product restrictions:/).click()
    await details.getByText('Historical IDs: historical-parent', { exact: true }).waitFor()
  await details.getByText('Category restrictions: Unrestricted', { exact: true }).waitFor()
  assert.ok(admin.requests.every(req => req.method === 'GET'))
})

test('public canonicals reject foreign, malformed and historical stored hosts and use the storefront fallback', async t => {
  const page = await setup(t, null)
  let canonical
  await page.route('**/rest/v1/seo_settings**', route => route.fulfill({ json: [{ active: true, route_path: '/contact', title: 'Canonical verification', canonical_url: canonical }], headers: { 'access-control-allow-origin': '*' } }))
  for (canonical of ['https://foreign.example/contact', 'https://old.royalfusion.example/contact', 'https://[invalid/contact', 'https://foreign.example/contact?x=1', '/contact', '']) {
    await page.goto(`${origin}/contact?tracking=1`)
    await page.waitForFunction(() => document.title === 'Canonical verification')
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), `${canonicalOrigin}/contact`, canonical)
  }
})


test('percentage-only creation supports a cap and minimum while legacy types remain readable',async t=>{
 const admin=adminFixture(['coupons.manage']),page=await setup(t,admin)
 await page.goto(origin+'/admin/coupons');await page.getByRole('button',{name:'Add Coupon',exact:true}).click()
 assert.deepEqual(await page.getByRole('combobox',{name:/^Coupon type/}).locator('option').allTextContents(),['Percentage'])
 await page.getByRole('dialog').getByRole('textbox',{name:/^Coupon code/}).fill('GLOBALCAP');await page.getByRole('tab',{name:'Discount Rules',exact:true}).click();await page.getByRole('dialog').getByRole('spinbutton',{name:/^Maximum discount amount/}).fill('150.25');await page.getByRole('dialog').getByRole('spinbutton',{name:/^Minimum order amount/}).fill('1000.05')
 await page.getByRole('button',{name:/^(Create Coupon|Save Changes)$/,exact:true}).click();await page.getByRole('status').filter({hasText:/^(PARENT10 changes saved\.|SAFE10 created\.|GLOBALCAP created\.)$/}).waitFor()
 const submitted=admin.requests.find(r=>r.method==='POST').body;assert.equal(submitted.type,'Percentage');assert.equal(submitted.maxDiscountAmount,150.25);assert.equal(submitted.minimumOrderAmount,1000.05);assert(!('pricingPolicy'in submitted))
 const legacy=adminFixture(['coupons.manage']);legacy.coupon.type='Fixed Amount';legacy.coupon.discountValue=100
 const other=await setup(t,legacy);await other.goto(origin+'/admin/coupons');await other.getByRole('button',{name:'View coupon PARENT10',exact:true}).click();await other.getByText('Legacy coupon · original terms preserved',{exact:true}).waitFor()
 await other.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();await other.getByRole('button',{name:'Edit coupon PARENT10',exact:true}).click();assert.equal(await other.getByRole('combobox',{name:/^Coupon type/}).inputValue(),'Fixed Amount');assert(await other.getByRole('combobox',{name:/^Coupon type/}).isDisabled())
})
