import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { productId, variantId, secondVariantId, productRow, variantRow } from './variantFixtures.mjs'
import { pageFixture, storedCart, origin, otherId } from './support/variantBrowserHarness.mjs'

const lineId = JSON.stringify([productId, variantId])
const cart = () => ({ version: 2, state: { items: [
  { lineId, productId, variantId, identity: 'canonical', size: '50 ml', quantity: 2 },
  { lineId: JSON.stringify([otherId, secondVariantId]), productId: otherId, variantId: secondVariantId, identity: 'canonical', size: '100 ml', quantity: 1 },
], selectedLineIds: [lineId] } })
async function fill(page, { accept = true } = {}) {
  for (const [label, value] of [['Full Name', 'Fictional Customer'], ['Email', 'customer@example.invalid'], ['Phone Number', '00000000000'], ['Complete Address', 'Fictional Address'], ['City', 'Lahore'], ['Province / Region', 'Punjab']]) {
    await (label === 'Province / Region' ? page.getByLabel(label, { exact: true }).selectOption(value) : page.getByLabel(label, { exact: true }).fill(value))
  }
  await page.waitForFunction(() => document.querySelector('aside dl')?.textContent.includes('—') === false)
  if (accept) await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Place Order')?.disabled === false)
}

async function financialRows(page,selector){
 return page.locator(selector+' dl > div').evaluateAll(rows=>Object.fromEntries(rows.map(row=>[
  row.querySelector('dt').textContent,row.querySelector('dd').textContent.replaceAll('\u00a0',' '),
 ])))
}

test('province dropdown requires an explicit canonical region and summary is usable on desktop and mobile',{timeout:90000},async t=>{
 const checkout={}, {page,orders}=await pageFixture(t,{legacy:cart(),checkout})
 await page.goto(`${origin}/checkout`)
 const region=page.getByRole('combobox',{name:'Province / Region',exact:true})
 assert.equal(await region.inputValue(),'')
 assert.equal(await region.evaluate(el=>el.required),true)
 assert.deepEqual(await region.locator('option').evaluateAll(options=>options.map(o=>o.value)),['','Punjab','Sindh','Khyber Pakhtunkhwa','Balochistan','Islamabad Capital Territory','Azad Jammu and Kashmir','Gilgit-Baltistan'])
 assert.equal(await page.getByRole('button',{name:'Place Order',exact:true}).isDisabled(),true)
 await fill(page)
 assert.ok(checkout.quotes.every(q=>q.shipping.province==='Punjab'))
 const changed=page.waitForResponse(r=>r.url().includes('/checkout/quote'))
 await region.selectOption('Sindh')
 assert.equal(await page.getByRole('button',{name:'Place Order',exact:true}).isDisabled(),true)
 await changed
 await page.waitForFunction(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Place Order')?.disabled===false)
 assert.equal(checkout.quotes.at(-1).shipping.province,'Sindh')
 assert.equal(await page.getByRole('checkbox',{name:/I confirm the quoted total/}).count(),0)
 assert.equal(await page.getByLabel('Order Notes',{exact:true}).evaluate(el=>el.form.id),'checkout-form')
 for(const width of [1280,375]){
   await page.setViewportSize({width,height:900})
   assert.equal(await page.locator('main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
   const path=join(tmpdir(),`royal-checkout-${width}-${randomUUID()}.png`)
   await page.screenshot({path,fullPage:true});console.log('Checkout visual evidence:',path)
 }
 assert.equal(orders.length,0)
})

test('standard checkout explains missing destination and renders only the authoritative V1 quote', { timeout: 90000 }, async t => {
  const amounts = { subtotal: 2900, discount: 100, shippingFee: 250, total: 3050 }
  const checkout = { amounts, orderingEnabled: false }
  const saved = cart(); saved.state.items = [{ ...saved.state.items[0], quantity: 1 }]
  const { page, orders } = await pageFixture(t, { legacy: saved, checkout })
  await page.goto(`${origin}/checkout`)
  for (const [label, placeholder] of [
    ['Full Name', 'Enter your full name'], ['Email', 'Enter your email address'],
    ['Phone Number', 'Enter your phone number'], ['Complete Address', 'Enter your complete delivery address'],
    ['City', 'Enter your city'],
  ]) {
    const field = page.getByLabel(label, { exact: true })
    assert.equal(await field.evaluate(input => input.required), true)
    assert.equal(await field.getAttribute('placeholder'), placeholder)
    assert.equal(await field.locator('xpath=..').locator('span').first().textContent(), `${label} *`)
  }
  const region=page.getByRole('combobox',{name:'Province / Region',exact:true})
  assert.equal(await region.inputValue(),'')
  assert.equal(await region.evaluate(el=>el.required),true)
  for (const label of ['Order Notes', 'Coupon code']) {
    const field = page.getByLabel(label, { exact: true })
    assert.equal(await field.evaluate(input => input.required), false)
    assert.equal(await field.locator('xpath=..').locator('span').first().textContent(), label)
  }
  assert.equal(await page.getByLabel('Order Notes', { exact: true }).getAttribute('placeholder'), 'Any special instructions for your order? (Optional)')
  assert.equal(await page.getByRole('heading', { name: 'Payment Method', exact: true }).textContent(), 'Payment Method *')
  const paymentGroup = page.getByRole('group', { name: 'Payment Method (required)' })
  assert.equal(await paymentGroup.getByRole('button', { name: 'Cash on Delivery' }).getAttribute('aria-pressed'), 'true')
  assert.equal(await paymentGroup.getByRole('button', { name: 'Bank Transfer' }).count(), 0)
  assert.equal(await page.getByRole('checkbox', { name: /I confirm the quoted total/ }).count(), 0)
  await page.getByText('Enter your city and province to request a delivery quote.').waitFor()
  assert.equal(checkout.quotes?.length ?? 0, 0)
  await page.getByLabel('City', { exact: true }).fill('Lahore')
  await page.getByLabel('Province / Region', { exact: true }).selectOption('Punjab')
  await page.getByText('Public ordering is currently paused. You can review your quote; your cart has been saved.', { exact: true }).waitFor()
  assert.deepEqual(checkout.quotePaths, ['/api/v1/public/checkout/quote'])
  assert.deepEqual(await financialRows(page, 'aside'), {
    Subtotal: 'Rs 2,900.00', Discount: 'Rs 100.00', Shipping: 'Rs 250.00', Total: 'Rs 3,050.00',
  })
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  assert.equal(orders.length, 0)
})

test('unavailable authoritative quote keeps amounts and confirmation blocked without discarding the cart', { timeout: 90000 }, async t => {
  const checkout = {}, saved = cart()
  saved.state.items = [{ ...saved.state.items[0], quantity: 1 }]
  const { page, orders } = await pageFixture(t, { legacy: saved, checkout })
  let quotes = 0
  await page.route('**/api/v1/public/checkout/quote', async route => {
    quotes++
    assert.deepEqual(route.request().postDataJSON().items, [{ variantId, quantity: 1 }])
    return route.fulfill({ status: 503, json: { error: {
      code: 'CHECKOUT_UNAVAILABLE', message: 'Public ordering is currently paused. You can review your quote; your cart has been saved.',
    } } })
  })
  await page.goto(`${origin}/checkout`)
  const before = (await storedCart(page)).state.items
  for (const [label, value] of [['Full Name', 'Fictional Customer'], ['Email', 'customer@example.invalid'], ['Phone Number', '00000000000'], ['Complete Address', 'Fictional Address'], ['City', 'Lahore'], ['Province / Region', 'Punjab']]) {
    await (label === 'Province / Region' ? page.getByLabel(label, { exact: true }).selectOption(value) : page.getByLabel(label, { exact: true }).fill(value))
  }
  await page.getByRole('alert').filter({ hasText: 'Checkout pricing is temporarily unavailable.' }).waitFor()
  assert.ok(quotes >= 1)
  assert.deepEqual(await financialRows(page, 'aside'), { Subtotal: '—', Discount: '—', Shipping: '—', Total: '—' })
  assert.equal(await page.getByRole('checkbox', { name: /I confirm the quoted total/ }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Place Order', exact: true }).isDisabled(), true)
  await page.locator('main form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  assert.equal(orders.length, 0)
  assert.equal(await page.evaluate(() => sessionStorage.getItem('royal-fusion-checkout-intent-v1')), null)
  assert.deepEqual((await storedCart(page)).state.items, before)
})

for (const notes of ['', '  Please call before delivery.  ']) {
  test(`order notes ${notes ? 'are trimmed' : 'may be empty'} without changing authoritative pricing`, { timeout: 90000 }, async t => {
    const checkout = { amounts: { subtotal: 2900, discount: 100, shippingFee: 250, total: 3050 } }
    const { page, orders } = await pageFixture(t, { legacy: cart(), checkout })
    await page.goto(`${origin}/checkout`)
    await fill(page)
    const field = page.getByLabel('Order Notes', { exact: true })
    assert.equal(await field.getAttribute('placeholder'), 'Any special instructions for your order? (Optional)')
    assert.equal(await field.evaluate(input => input.required), false)
    const issuedCount = checkout.issuedQuotes.length
    await field.fill(notes)
    assert.equal(await page.getByRole('checkbox', { name: /I confirm the quoted total/ }).count(), 0)
    assert.deepEqual(await financialRows(page, 'aside'), {
      Subtotal: 'Rs 2,900.00', Discount: 'Rs 100.00', Shipping: 'Rs 250.00', Total: 'Rs 3,050.00',
    })
    await page.getByRole('button', { name: 'Place Order', exact: true }).click()
    await page.getByRole('heading', { name: /thank you/i }).waitFor()
    assert.equal(orders.length, 1)
    assert.equal(orders[0].shipping.notes, notes.trim())
    assert.equal(checkout.issuedQuotes.length, issuedCount)
    assert.ok(checkout.quotes.every(quote => !Object.hasOwn(quote.shipping, 'notes')))
    assert.equal((await financialRows(page, 'main')).Total, 'Rs 3,050.00')
  })
}

test('returning to checkout from another tab keeps form, accepted quote and cart without a document reload', { timeout: 90000 }, async t => {
  const checkout = { amounts: { subtotal: 5800, discount: 0, shippingFee: 777, total: 6577 } }
  const { page, orders, catalog } = await pageFixture(t, { legacy: cart(), checkout })
  await page.goto(`${origin}/checkout`)
  await fill(page)
  assert.equal(checkout.quotes.length, 1)
  const priceReadsBefore = catalog.priceReads.length
  let settingsReadsAfterQuote = 0
  // A nonfinancial public setting is rendered only after StorefrontProvider accepts
  // the complete refreshed catalog. Prices and availability remain unchanged.
  await page.route(url => url.hostname === 'catalog.invalid' && url.pathname.endsWith('/public_site_settings'), route => {
    settingsReadsAfterQuote += 1
    return route.fulfill({ json: [
      { key: 'commerce', value: { announcementEnabled: true, announcementText: 'Checkout catalog refresh confirmed' } },
      { key: 'shipping', value: { defaultShippingFee: 250, freeShippingAbove: 7000 } },
      { key: 'payments', value: [{ id: 'cod', name: 'Cash on Delivery', active: true }] },
    ], headers: { 'access-control-allow-origin': '*' } })
  })
  await page.evaluate(() => {
    const events = []
    const observe = type => { if (events.length < 8) events.push({ type, visibility: document.visibilityState, focused: document.hasFocus() }) }
    window.__rfTabEvents = events
    window.addEventListener('focus', () => observe('focus'))
    window.addEventListener('blur', () => observe('blur'))
    document.addEventListener('visibilitychange', () => observe('visibilitychange'))
  })
  const acceptedFingerprint = checkout.issuedQuotes[0].quoteFingerprint
  const before = await storedCart(page)
  await page.evaluate(() => { window.__checkoutDocumentMarker = crypto.randomUUID() })
  const marker = await page.evaluate(() => window.__checkoutDocumentMarker)
  try {
    const second = await page.context().newPage()
    await second.bringToFront()
    assert.equal(settingsReadsAfterQuote, 0)
    await page.bringToFront()
    await page.waitForFunction(() => document.visibilityState === 'visible' && document.hasFocus())
    // Headless Chromium may restore focus without dispatching a focus event.
    // Dispatching it exercises the same application listener after a real tab switch.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.getByRole('region', { name: 'Announcement' }).getByText('Checkout catalog refresh confirmed').waitFor()
    assert.ok(settingsReadsAfterQuote >= 1)
    assert.ok((await page.evaluate(() => window.__rfTabEvents)).some(event => event.type === 'focus' && event.visibility === 'visible'))
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  assert.equal(await page.getByText('Loading checkout catalog...', { exact: true }).count(), 0)
  assert.equal(await page.getByLabel('City', { exact: true }).inputValue(), 'Lahore')
  assert.equal(await page.getByLabel('Province / Region', { exact: true }).inputValue(), 'Punjab')
  assert.equal(await page.getByLabel('Full Name', { exact: true }).inputValue(), 'Fictional Customer')
  assert.equal(await page.getByLabel('Email', { exact: true }).inputValue(), 'customer@example.invalid')
  assert.equal(await page.getByLabel('Phone Number', { exact: true }).inputValue(), '00000000000')
  assert.equal(await page.getByLabel('Complete Address', { exact: true }).inputValue(), 'Fictional Address')
  assert.match(await page.getByRole('button', { name: 'Cash on Delivery' }).getAttribute('class'), /bg-burgundy/)
  assert.equal(await page.getByRole('checkbox', { name: /I confirm the quoted total/ }).count(), 0)
  assert.deepEqual(await financialRows(page, 'aside'), {
    Subtotal: 'Rs 5,800.00', Discount: 'Rs 0.00', Shipping: 'Rs 777.00', Total: 'Rs 6,577.00',
  })
  assert.equal(await page.evaluate(() => window.__checkoutDocumentMarker), marker)
  assert.deepEqual((await storedCart(page)).state.items, before.state.items)
  assert.equal(checkout.quotes.length, 1)
  assert.equal(checkout.issuedQuotes[0].quoteFingerprint, acceptedFingerprint)
  assert.equal(orders.length, 0)
  await page.evaluate(() => {
    const clock = Date.now
    Date.now = () => clock() + 121000
    window.dispatchEvent(new Event('focus'))
  })
  await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Place Order')?.disabled === true)
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  assert.equal(orders.length, 0)
  } catch (error) {
    let state = { unavailable: true }
    try {
      state = await page.evaluate(() => ({
        visibility: document.visibilityState, focused: document.hasFocus(),
        events: window.__rfTabEvents?.slice(0, 8) ?? null,
        announcementVisible: Boolean(document.querySelector('[aria-label="Announcement"]')),
        checkoutVisible: Boolean(document.querySelector('main form')),
        quoteAccepted: Boolean(document.querySelector('main form input[type="checkbox"]')?.checked),
      }))
    } catch { /* The page may already have closed after a browser failure. */ }
    console.error('[checkout-tab-diagnostic]', JSON.stringify({ state, settingsReadsAfterQuote, priceReadsAfterQuote: catalog.priceReads.length - priceReadsBefore, quoteRequests: checkout.quotes.length }))
    throw error
  }
})

test('coupon rejection replaces pending amounts with a clear unavailable state', { timeout: 90000 }, async t => {
  const checkout = { invalidCoupon: true }
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout })
  await page.goto(`${origin}/checkout`)
  await page.getByLabel('Coupon code', { exact: true }).fill('INVALID')
  await page.getByLabel('City', { exact: true }).fill('Lahore')
  await page.getByLabel('Province / Region', { exact: true }).selectOption('Punjab')
  await page.getByRole('alert').filter({ hasText: 'This coupon cannot be applied' }).waitFor()
  await page.getByText('The checkout quote is unavailable. Check the error and retry.').waitFor()
  assert.deepEqual(await financialRows(page, 'aside'), { Subtotal: '—', Discount: '—', Shipping: '—', Total: '—' })
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  assert.equal(orders.length, 0)
})

test('expired quote loses confirmation and cannot submit an order', { timeout: 90000 }, async t => {
  const checkout = {}
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout })
  await page.goto(`${origin}/checkout`)
  await fill(page)
  await page.evaluate(() => {
    const clock = Date.now
    Date.now = () => clock() + 121000
    window.dispatchEvent(new Event('focus'))
  })
  await page.getByText('The previous quote expired. Waiting for a fresh quote.').waitFor()
  assert.equal(await page.getByRole('checkbox', { name: /I confirm the quoted total/ }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  assert.equal(orders.length, 0)
})

test('catalog price change requires a new authoritative quote and confirmation', { timeout: 90000 }, async t => {
  const checkout = {}
  const { page, catalog, orders } = await pageFixture(t, { legacy: cart(), checkout })
  await page.goto(`${origin}/checkout`)
  await fill(page)
  const firstFingerprint = checkout.issuedQuotes[0].quoteFingerprint
  catalog.priceOverrides[variantId] = { effectivePrice: 2800, price: 2800, salePrice: 2800, saleActive: true }
  const refreshed = page.waitForResponse(response => response.url().includes('/v2/public/catalog/variant-prices'))
  const requoted = page.waitForResponse(response => response.url().includes('/checkout/quote'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await refreshed
  await requoted
  await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Place Order')?.disabled === false)
  assert.equal(checkout.quotes.length, 2)
  assert.notEqual(checkout.issuedQuotes[1].quoteFingerprint, firstFingerprint)
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), false)
  assert.equal(orders.length, 0)
})
test('fractional standard quote is explicitly confirmed and retained in the mobile receipt', { timeout: 90000 }, async t=>{
 const amounts={subtotal:3500.55,discount:350.06,shippingFee:0,total:3150.49},checkout={amounts}
 const saved=cart();saved.state.items=[{...saved.state.items[0],quantity:1}]
 const {page,orders}=await pageFixture(t,{legacy:saved,checkout,products:[{...productRow,price:3600.99,sale_price:3500.55}],variants:[{...variantRow,regular_price:3600.99,sale_price:3500.55}]})
 await page.setViewportSize({width:390,height:844});await page.goto(`${origin}/checkout`)
 await page.getByLabel('Coupon code',{exact:true}).fill('DISPLAY10');await fill(page,{accept:false})
 assert.equal(await page.getByRole('checkbox',{name:/I confirm the quoted total/}).count(),0);assert.equal(await page.getByRole('button',{name:'Place Order',exact:true}).isDisabled(),false)
 const expected={Subtotal:'Rs 3,500.55',Discount:'Rs 350.06',Shipping:'Rs 0.00',Total:'Rs 3,150.49'}
 assert.deepEqual(await financialRows(page,'aside'),expected)
 assert.match(await page.locator('aside').innerText(),/Catalog estimate: Rs\s+3,500\.55/)
 assert.equal(await page.locator('main form').evaluate(element=>element.scrollWidth<=element.clientWidth+1),true)
 await page.getByRole('button',{name:'Place Order',exact:true}).click()
 await page.getByRole('heading',{name:/thank you/i}).waitFor()
 assert.equal(orders.length,1)
 const issued=checkout.issuedQuotes.find(quote=>quote.idempotencyKey===orders[0].idempotencyKey)
 assert.ok(issued);assert.equal(orders[0].quoteFingerprint,issued.quoteFingerprint)
 assert.equal(orders[0].couponCode,'DISPLAY10')
 for(const field of Object.keys(amounts)){assert.equal(issued[field],amounts[field]);assert.equal(field in orders[0],false)}
 const receipt=await financialRows(page,'main');for(const [label,value] of Object.entries(expected))assert.equal(receipt[label],value)
 const completion=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('royal-fusion-checkout-intent-v1')).completion)
 for(const field of Object.keys(amounts))assert.equal(completion.receipt[field],amounts[field])
 assert.equal(completion.intent.request.idempotencyKey,issued.idempotencyKey)
 assert.equal(completion.intent.request.quoteFingerprint,issued.quoteFingerprint)
 await page.reload();await page.getByRole('heading',{name:/thank you/i}).waitFor()
 assert.equal((await financialRows(page,'main')).Total,expected.Total);assert.equal(orders.length,1)
})

test('standalone tester quote preserves fractional coupon and shipping amounts on desktop', { timeout: 90000 }, async t=>{
 const amounts={subtotal:225.09,discount:22.51,shippingFee:47.91,total:250.49},checkout={amounts}
 const saved=cart();saved.state.items=[{...saved.state.items[0],size:'5 ml',quantity:1}]
 const {page,orders}=await pageFixture(t,{legacy:saved,checkout,products:[{...productRow,commerce_kind:'tester',bottle_size:'5 ml',price:250.49,sale_price:225.09}],variants:[{...variantRow,option_value:'5 ml',regular_price:250.49,sale_price:225.09}]})
 await page.setViewportSize({width:1280,height:900});await page.goto(`${origin}/checkout`)
 await page.getByLabel('Coupon code',{exact:true}).fill('TESTER10');await fill(page,{accept:false})
 const expected={Subtotal:'Rs 225.09',Discount:'Rs 22.51',Shipping:'Rs 47.91',Total:'Rs 250.49'}
 assert.deepEqual(await financialRows(page,'aside'),expected)
 assert.match(await page.locator('aside').innerText(),/Catalog estimate: Rs\s+225\.09/)
 await page.getByRole('button',{name:'Place Order',exact:true}).click();await page.getByRole('heading',{name:/thank you/i}).waitFor()
 assert.equal(orders.length,1);assert.deepEqual(orders[0].items,[{variantId,quantity:1}])
 const receipt=await financialRows(page,'main');for(const [label,value] of Object.entries(expected))assert.equal(receipt[label],value)
})

test('rendered quote, double submission guard, purchased quantity consumption and success refresh', { timeout: 90000 }, async (t) => {
  let release
  const checkout = { pending: new Promise((resolve) => { release = resolve }) }
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout })
  await page.goto(`${origin}/checkout`)
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  assert.equal(orders.length, 0)
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  await fill(page)
  assert.match(await page.locator('aside').innerText(), /6,577/)
  await page.locator('main form').evaluate((form) => {
    for (let i = 0; i < 2; i++) form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  await page.getByRole('heading', { name: 'Saved checkout attempt' }).waitFor()
  await page.evaluate(async () => {
    const { useCartStore } = await import('/src/store/cartStore.ts')
    useCartStore.setState((state) => ({ items: state.items.map((item) => item.quantity === 2 ? { ...item, quantity: 3 } : item) }))
  })
  release()
  await page.getByRole('heading', { name: /thank you/i }).waitFor()
  assert.equal(orders.length, 1)
  assert.deepEqual(orders[0].items, [{ variantId, quantity: 2 }])
  assert.equal('total' in orders[0], false); assert.equal('subtotal' in orders[0], false)
  const after = (await storedCart(page)).state.items
  assert.deepEqual(after.map((item) => item.quantity), [1, 1])
  assert.match(await page.locator('main').innerText(), /RF-20261002-1234ABCD/)
  assert.doesNotMatch(await page.locator('main').innerText(), /80000000-0000/)
  await page.reload(); await page.getByRole('heading', { name: /thank you/i }).waitFor()
  assert.deepEqual((await storedCart(page)).state.items, after)
})
test('mocked V1 saved description renders on success and refresh; older receipt keeps fallback', { timeout: 90000 }, async t => {
  const saved = cart(); saved.state.items = [{ ...saved.state.items[0], quantity: 1 }]
  const checkout = { v1ReceiptLines: [{ id: '71000000-0000-4000-8000-000000000001', variantId,
    quantity: 1, unitPrice: 2900, lineTotal: 2900, name: 'Baraan', size: '50 ml' }] }
  const { page, orders } = await pageFixture(t, { legacy: saved, checkout })
  await page.goto(`${origin}/checkout`); await fill(page)
  await page.getByRole('button', { name: 'Place Order', exact: true }).click()
  await page.getByRole('heading', { name: /Thank You/ }).waitFor()
  assert.ok(checkout.quotePaths.some(path => path.endsWith('/v1/public/checkout/quote')))
  assert.match(await page.getByRole('list', { name: 'Items Ordered' }).innerText(), /Baraan\s*—\s*50 ml\s*× 1/)
  await page.reload(); await page.getByRole('heading', { name: /Thank You/ }).waitFor()
  assert.match(await page.getByRole('list', { name: 'Items Ordered' }).innerText(), /Baraan\s*—\s*50 ml\s*× 1/)
  await page.evaluate(() => {
    const key = 'royal-fusion-checkout-intent-v1', saved = JSON.parse(sessionStorage.getItem(key))
    delete saved.completion.receipt.lines[0].name; delete saved.completion.receipt.lines[0].size
    sessionStorage.setItem(key, JSON.stringify(saved))
  })
  await page.reload(); await page.getByRole('heading', { name: /Thank You/ }).waitFor()
  assert.match(await page.getByRole('list', { name: 'Items Ordered' }).innerText(), /Fragrance item 1\s*× 1/)
  assert.equal(orders.length, 1)
})
test('rendered lost response recovers frozen token after refresh with hidden catalog variant', { timeout: 90000 }, async (t) => {
  const checkout = { mode: 'network' }
  const { page, orders, catalog } = await pageFixture(t, { legacy: cart(), checkout })
  await page.goto(`${origin}/checkout`); await fill(page)
  await page.getByRole('button', { name: 'Place Order' }).click()
  await page.getByRole('alert').waitFor()
  assert.equal(orders.length, 1)
  const before = (await storedCart(page)).state.items
  catalog.variants = []
  await page.reload()
  await page.getByRole('heading', { name: 'Saved checkout attempt' }).waitFor()
  checkout.mode = 'success'
  await page.getByRole('button', { name: 'Retry saved attempt' }).click()
  await page.getByRole('heading', { name: /thank you/i }).waitFor()
  assert.deepEqual(orders[1], orders[0])
  assert.equal(before[0].variantId, variantId)
  assert.deepEqual((await storedCart(page)).state.items.map((item) => item.productId), [otherId])
})
test('rendered malformed receipt and stock failure never consume cart', { timeout: 90000 }, async (t) => {
  for (const mode of ['malformed', 'stock']) {
    const { page, orders } = await pageFixture(t, { legacy: cart(), checkout: { mode } })
    await page.goto(`${origin}/checkout`); await fill(page)
    const before = (await storedCart(page)).state.items
    await page.getByRole('button', { name: 'Place Order' }).click()
    await page.getByRole('alert').waitFor()
    assert.deepEqual((await storedCart(page)).state.items, before)
    assert.equal(orders.length, 1)
  }
})
test('rendered unresolved cart types make zero order calls, and direct success is safe', { timeout: 90000 }, async (t) => {
  for (const kind of ['legacy', 'corrupt', 'missing']) {
    const saved = cart(); saved.state.items = [saved.state.items[0]]
    if (kind === 'legacy') { saved.version = 1; delete saved.state.items[0].variantId; delete saved.state.items[0].identity }
    if (kind === 'corrupt') saved.state.items[0].variantId = 'bad'
    if (kind === 'missing') saved.state.items[0].variantId = '90000000-0000-4000-8000-000000000009'
    const { page, orders } = await pageFixture(t, { legacy: saved, checkout: {} })
    await page.goto(`${origin}/checkout`)
    await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
    assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
    await page.locator('main form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
    await page.getByRole('alert').waitFor(); assert.equal(orders.length, 0)
    await page.goto(`${origin}/checkout/success`)
    await page.getByRole('heading', { name: 'No order confirmation is available' }).waitFor()
    assert.equal(orders.length, 0)
  }
})

test('rendered production availability fence disables submit without freezing an intent', { timeout: 90000 }, async (t) => {
  const checkout = { orderingEnabled: false }
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout })
  await page.goto(`${origin}/checkout`)
  for (const [label, value] of [['Full Name', 'Fictional Customer'], ['Email', 'customer@example.invalid'], ['Phone Number', '00000000000'], ['Complete Address', 'Fictional Address'], ['City', 'Lahore'], ['Province / Region', 'Punjab']]) await (label === 'Province / Region' ? page.getByLabel(label, { exact: true }).selectOption(value) : page.getByLabel(label, { exact: true }).fill(value))
  await page.getByText('Public ordering is currently paused. You can review your quote; your cart has been saved.', { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  await page.locator('main form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  await page.getByRole('alert').waitFor()
  assert.equal(orders.length, 0)
  assert.equal(await page.evaluate(() => sessionStorage.getItem('royal-fusion-checkout-intent-v1')), null)
})

test('rendered historical receipt never blocks the next checkout or consumes its later same-variant cart', { timeout: 90000 }, async (t) => {
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout: {} })
  await page.goto(`${origin}/checkout`); await fill(page); await page.getByRole('button', { name: 'Place Order' }).click()
  await page.getByRole('heading', { name: /thank you/i }).waitFor()
  const first = orders[0]
  // Navigate through the header/route, deliberately skipping Continue shopping.
  await page.goto(`${origin}/shop`)
  await page.getByRole('button', { name: 'Add Baraan to cart', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Add Baraan to cart', exact: true }).click()
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  const before = (await storedCart(page)).state.items
  for (let n = 0; n < 2; n++) {
    await page.goto(`${origin}/checkout/success`); await page.getByRole('heading', { name: /thank you/i }).waitFor()
    await page.reload(); await page.getByRole('heading', { name: /thank you/i }).waitFor()
    assert.deepEqual((await storedCart(page)).state.items, before)
  }
  await page.goto(`${origin}/checkout`); await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  await fill(page); await page.getByRole('button', { name: 'Place Order' }).click()
  await page.getByRole('heading', { name: /thank you/i }).waitFor()
  assert.equal(orders.length, 2); assert.notEqual(orders[1].idempotencyKey, first.idempotencyKey)
  assert.equal((await storedCart(page)).state.items.some((item) => item.variantId === variantId), false)
})
test('rendered second tab cannot erase completion protection or let an old success page consume its new cart', { timeout: 90000 }, async (t) => {
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout: {} })
  await page.goto(`${origin}/checkout`); await fill(page)
  const second = await page.context().newPage()
  await second.goto(`${origin}/cart`); await second.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Place Order' }).click(); await page.getByRole('heading', { name: /thank you/i }).waitFor()
  await second.evaluate(async () => {
    const { useCartStore } = await import('/src/store/cartStore.ts')
    const { mapProduct, mapProductVariant } = await import('/src/services/productionMappers.ts')
    const productId = '45852db8-8b83-425e-8d1f-4112958ed505', variantId = 'b35b3be7-a7dd-4c70-9c14-d1a9394d4711'
    const product = { ...mapProduct({ id: productId, name: 'Baraan', slug: 'baraan', commerce_kind: 'standard', price: 2900, active: true, status: 'Published' }), variants: [mapProductVariant({ id: variantId, product_id: productId, option_value: '50 ml', regular_price: 2900, sale_price: null, stock_quantity: 12, active: true, available: true })] }
    useCartStore.getState().clearCart(); useCartStore.getState().addItem(product, variantId, 3)
  })
  const before = (await storedCart(second)).state.items
  assert.equal(before[0].quantity, 3)
  await page.reload(); await page.getByRole('heading', { name: /thank you/i }).waitFor()
  assert.deepEqual((await storedCart(page)).state.items, before); assert.equal(orders.length, 1)
})
test('rendered corrupted potentially submitted attempt stays in recovery and makes zero fresh order requests', { timeout: 90000 }, async (t) => {
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout: {} })
  await page.goto(`${origin}/cart`); await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  await page.evaluate(() => sessionStorage.setItem('royal-fusion-checkout-intent-v1', '{unreadable'))
  await page.goto(`${origin}/checkout`); await page.getByRole('heading', { name: 'Saved checkout attempt' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).count(), 0)
  assert.match(await page.locator('main').innerText(), /may already have been submitted/)
  assert.equal(orders.length, 0); assert.equal((await storedCart(page)).state.items[0].quantity, 2)
})

test('browser without Web Locks blocks a fresh checkout before token creation or order transport', { timeout: 90000 }, async (t) => {
  const { page, orders } = await pageFixture(t, { legacy: cart(), checkout: {}, webLocks: false })
  await page.goto(`${origin}/checkout`)
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  const before = (await storedCart(page)).state.items
  for (const [label, value] of [['Full Name', 'Fictional Customer'], ['Email', 'customer@example.invalid'], ['Phone Number', '00000000000'], ['Complete Address', 'Fictional Address'], ['City', 'Lahore'], ['Province / Region', 'Punjab']]) await (label === 'Province / Region' ? page.getByLabel(label, { exact: true }).selectOption(value) : page.getByLabel(label, { exact: true }).fill(value))
  await page.getByText('Checkout is unavailable in this browser. Your cart has been saved; no order was submitted.', { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  await page.evaluate(() => {
    window.checkoutUUIDs = 0
    const original = crypto.randomUUID.bind(crypto)
    crypto.randomUUID = () => { window.checkoutUUIDs++; return original() }
  })
  await page.locator('main form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  await page.getByRole('alert').waitFor()
  assert.equal(orders.length, 0); assert.equal(await page.evaluate(() => window.checkoutUUIDs), 0)
  assert.equal(await page.evaluate(() => sessionStorage.getItem('royal-fusion-checkout-intent-v1')), null)
  assert.deepEqual((await storedCart(page)).state.items, before)
})

test('browser without Web Locks preserves and retries an existing token, shows receipt recovery and never substitutes a token', { timeout: 90000 }, async (t) => {
  const checkout={};const { page, orders } = await pageFixture(t, { legacy: cart(), checkout, webLocks: false })
  await page.goto(`${origin}/cart`); await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  // Seed the actual persisted active-attempt format, representing a prior unknown outcome.
  const frozen = await page.evaluate(async () => {
    const { useCheckoutIntentStore } = await import('/src/store/checkoutIntentStore.ts')
    const { useCartStore } = await import('/src/store/cartStore.ts')
    const cart = useCartStore.getState(), variantId = 'b35b3be7-a7dd-4c70-9c14-d1a9394d4711'
    return useCheckoutIntentStore.getState().freeze({ items: [{ variantId, quantity: 2 }],
      contact: { name: 'Fictional Customer', email: 'customer@example.invalid', phone: '00000000000' },
      shipping: { address: 'Fictional Address', city: 'Lahore', province: 'Punjab', notes: '' }, paymentMethod: 'Cash on Delivery', couponCode: '' },
    cart.capturePurchase(cart.items.filter((item) => item.variantId === variantId).map(({ lineId, variantId, quantity }) => ({ lineId, variantId, quantity }))))
  })
  checkout.historicalRequest=frozen.request
  checkout.historicalAmounts={subtotal:5800,discount:0,shippingFee:777,total:6577}
  const before = (await storedCart(page)).state.items
  await page.goto(`${origin}/checkout`); await page.getByRole('heading', { name: 'Saved checkout attempt' }).waitFor()
  assert.match(await page.locator('main').innerText(), /Recovery required: checkout completion is unavailable/)
  assert.equal(await page.getByRole('button', { name: 'Start a new attempt' }).isDisabled(), true)
  await page.evaluate(() => {
    window.checkoutUUIDs = 0
    const original = crypto.randomUUID.bind(crypto)
    crypto.randomUUID = () => { window.checkoutUUIDs++; return original() }
  })
  await page.getByRole('button', { name: 'Retry saved attempt' }).click()
  await page.getByRole('alert').waitFor()
  assert.deepEqual(orders, [frozen.request]); assert.equal(await page.evaluate(() => window.checkoutUUIDs), 0)
  assert.match(await page.locator('main').innerText(), /Order received: RF-20261002-1234ABCD/)
  assert.deepEqual((await storedCart(page)).state.items, before)
  const saved = await page.evaluate(() => JSON.parse(sessionStorage.getItem('royal-fusion-checkout-intent-v1')))
  assert.equal(saved.intent.request.idempotencyKey, frozen.request.idempotencyKey); assert.ok(saved.recovery)
  assert.equal(saved.pendingReceipt.idempotencyKey, frozen.request.idempotencyKey)
  await page.reload(); await page.getByRole('heading', { name: 'Saved checkout attempt' }).waitFor()
  await page.getByRole('button', { name: 'Retry saved attempt' }).click(); await page.getByRole('alert').waitFor()
  assert.deepEqual(orders, [frozen.request, frozen.request]); assert.deepEqual((await storedCart(page)).state.items, before)
})

test('stale quote refreshes amounts and requires a second customer confirmation without resubmitting', {timeout:90000}, async t=>{
 const checkout={mode:'quoteChanged'},fixture=await pageFixture(t,{legacy:cart(),checkout}),{page,orders}=fixture
 await page.goto(`${origin}/checkout`);await fill(page);await page.getByRole('button',{name:'Place Order'}).click()
 await page.getByText(/No order was created/).waitFor();await page.waitForFunction(()=>document.querySelector('aside dl')?.textContent.includes('6,800'))
 assert.equal(orders.length,1);assert.equal(await page.getByRole('checkbox',{name:/I confirm the quoted total/}).count(),0)
 assert.equal(await page.getByRole('button',{name:'Place Order'}).isDisabled(),false)
 // A refreshed total never submits automatically; a new deliberate click is required.
 assert.equal(orders.length,1)
 await page.getByRole('button',{name:'Place Order'}).click()
 await page.getByRole('heading',{name:/thank you/i}).waitFor();assert.equal(orders.length,2)
 for(const order of orders){const issued=checkout.issuedQuotes.find(q=>q.idempotencyKey===order.idempotencyKey);assert.ok(issued);assert.equal(order.quoteFingerprint,issued.quoteFingerprint)}
 assert.notEqual(orders[0].quoteFingerprint,orders[1].quoteFingerprint);assert.notEqual(orders[0].idempotencyKey,orders[1].idempotencyKey)
})
test('material destination change cancels acceptance before another submission', {timeout:90000}, async t=>{
 const {page,orders}=await pageFixture(t,{legacy:cart(),checkout:{}});await page.goto(`${origin}/checkout`);await fill(page)
 await page.getByLabel('City',{exact:true}).fill('Karachi');await page.waitForFunction(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Place Order')?.disabled===true)
 assert.equal(await page.getByRole('button',{name:'Place Order'}).isDisabled(),true);assert.equal(orders.length,0)
})
