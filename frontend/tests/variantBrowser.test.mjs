import assert from 'node:assert/strict'
import { test } from 'node:test'
import { productId, variantId, secondVariantId, productRow, variantRow } from './variantFixtures.mjs'
import { pageFixture, storedCart, origin, otherId, otherVariant } from './support/variantBrowserHarness.mjs'

test('route navigation, Back, Forward and refresh start at the top', { timeout: 90000 }, async (t) => {
  const { page } = await pageFixture(t, { legacy: { version: 2, state: { items: [
    { lineId: JSON.stringify([productId, variantId]), productId, variantId, identity: 'canonical', size: '50 ml', quantity: 1 },
  ], selectedLineIds: [JSON.stringify([productId, variantId])] } } })
  await page.setViewportSize({ width: 390, height: 600 })
  await page.goto(`${origin}/cart`)
  await page.getByRole('link', { name: 'Proceed to Checkout' }).waitFor()
  await page.addStyleTag({ content: 'main { min-height: 1800px }' })
  await page.evaluate(() => window.scrollTo(0, 500))
  await page.waitForFunction(() => window.scrollY >= 400)
  // Keep the deliberately scrolled position; Playwright's locator click would scroll the link into view first.
  await page.getByRole('link', { name: 'Proceed to Checkout' }).evaluate((link) => link.click())
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  await page.waitForFunction(() => window.scrollY < 10)
  await page.goBack()
  await page.getByRole('link', { name: 'Proceed to Checkout' }).waitFor()
  await page.waitForFunction(() => window.scrollY < 10)
  await page.evaluate(() => window.scrollTo(0, 500))
  await page.waitForFunction(() => window.scrollY >= 400)
  await page.goForward()
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  await page.waitForFunction(() => window.scrollY < 10)
  await page.evaluate(() => window.scrollTo(0, 500))
  await page.reload()
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  await page.waitForFunction(() => window.scrollY < 10)
})

test('FAQ hash navigation reaches its anchor and same-page navigation keeps position', { timeout: 90000 }, async t => {
  const { page } = await pageFixture(t)
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto(`${origin}/about`)
  await page.getByRole('heading', { name: 'Boutique Questions' }).waitFor()
  await page.getByRole('button', { name: 'Help & Contact' }).hover()
  await page.getByRole('link', { name: 'FAQs', exact: true }).waitFor()
  await page.evaluate(() => document.querySelector('a[href="/about#faqs"]').click())
  assert.equal(new URL(page.url()).hash, '#faqs')
  await page.waitForFunction(() => {
    const target = document.getElementById('faqs'); if (!target) return false
    const top = target.getBoundingClientRect().top + scrollY
    const expected = Math.min(top, document.documentElement.scrollHeight - innerHeight)
    return Math.abs(scrollY - expected) < 10 && target.getBoundingClientRect().top < innerHeight
  })
  const anchoredPosition = await page.evaluate(() => window.scrollY)
  await page.evaluate(() => document.querySelector('a[href="/about"]').click())
  await page.waitForFunction(() => window.location.pathname === '/about' && window.location.hash === '')
  const after = await page.evaluate(() => window.scrollY)
  assert.ok(Math.abs(after - anchoredPosition) <= 10, `same-page scroll changed from ${anchoredPosition} to ${after}`)
  await page.goBack()
  await page.waitForFunction(() => window.location.hash === '#faqs')
  await page.goBack()
  await page.waitForFunction(() => window.location.hash === '' && window.scrollY < 10)
})

test('product gallery keeps additional saved images in a contained scroll rail', { timeout: 90000 }, async (t) => {
  const gallery_urls = Array.from({ length: 6 }, (_, index) => `/favicon.svg?gallery=${index + 1}`)
  const { page } = await pageFixture(t, { products: [{ ...productRow, gallery_urls }] })
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`${origin}/product/baraan`)
  const rail = page.getByRole('group', { name: 'Baraan image gallery' })
  await page.getByRole('button', { name: 'View Baraan gallery image 7 of 7' }).waitFor()
  assert.equal(await rail.getByRole('button').count(), 7)
  const metrics = await rail.evaluate((element) => ({ width: element.clientWidth, scrollWidth: element.scrollWidth }))
  assert.ok(metrics.scrollWidth > metrics.width, 'additional images should scroll inside the rail')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await page.getByRole('button', { name: 'View Baraan gallery image 7 of 7' }).click()
  assert.match(await page.getByAltText('Baraan selected product image').getAttribute('src'), /gallery=6/)
})

test('rendered async Baraan detail, gallery, UUID add, reload, canonical cart and forced checkout guard', { timeout: 90000 }, async (t) => {
  const { page, variantReads } = await pageFixture(t)
  await page.goto(`${origin}/product/baraan`)
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  await page.getByRole('button', { name: '50 ml', exact: true }).waitFor()
  assert.ok(await page.getByText('12 in stock', { exact: true }).isVisible())
  assert.match(await page.locator('main').innerText(), /2,900/)
  const gallery = page.getByRole('button', { name: /View Baraan gallery image 2 of/ })
  await gallery.click()
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click()
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  assert.equal((await storedCart(page)).state.items[0].variantId, variantId)
  await page.reload()
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click()
  assert.equal((await storedCart(page)).state.items[0].quantity, 2)
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  await page.goto(`${origin}/cart`)
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  assert.match(await page.locator('main').innerText(), /5,800/)
  await page.getByRole('link', { name: 'Proceed to Checkout' }).click()
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  assert.match(await page.locator('main').innerText(), /5,800/)
  assert.equal(await page.getByRole('button', { name: 'Place Order' }).isDisabled(), true)
  // Invoke the form handler directly without making an order request.
  await page.locator('main form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  await page.getByRole('alert').waitFor()
  assert.match(await page.getByRole('alert').innerText(), /cart has been saved/)
  assert.equal((await storedCart(page)).state.items[0].quantity, 2)
  assert.ok(variantReads.length > 0)
})

test('rendered homepage/shop quick-add and product slug change retain canonical defaults', { timeout: 90000 }, async (t) => {
  const { page } = await pageFixture(t)
  await page.goto(origin)
  await page.getByRole('button', { name: 'Add Baraan to cart', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Add Baraan to cart', exact: true }).click()
  assert.equal((await storedCart(page)).state.items[0].variantId, variantId)
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  await page.goto(`${origin}/shop`)
  await page.getByRole('button', { name: 'Add Baraan to cart', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Add Baraan to cart', exact: true }).click()
  assert.equal((await storedCart(page)).state.items[0].quantity, 2)
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  await page.goto(`${origin}/product/baraan`)
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  await page.getByRole('link', { name: 'Royal Test', exact: true }).click()
  await page.getByRole('heading', { name: 'Royal Test', exact: true }).waitFor()
  await page.getByRole('button', { name: '100 ml', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click()
  assert.equal((await storedCart(page)).state.items.find((item) => item.productId === otherId).variantId, secondVariantId)
})

test('rendered v1 legacy survives public loading, blocks checkout, supports separate UUID re-add and removal', { timeout: 90000 }, async (t) => {
  const { page } = await pageFixture(t, { wishlist: true, legacy: { version: 1, state: {
    items: [{ productId, size: '50ml', quantity: 2 }],
  } } })
  await page.goto(`${origin}/cart`)
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  assert.equal((await storedCart(page)).state.items[0].variantId, null)
  assert.match(await page.locator('main').innerText(), /Requires reselection/)
  assert.doesNotMatch(await page.locator('main').innerText(), /2,900|5,800/)
  const savedLegacy = await storedCart(page)
  await page.reload()
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  assert.deepEqual(await storedCart(page), savedLegacy)
  await page.goto(`${origin}/checkout`)
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  assert.match(await page.locator('main aside').innerText(), /Requires reselection/)
  assert.equal(await page.getByRole('button', { name: 'Place Order', exact: true }).isDisabled(), true)
  await page.locator('main form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  await page.getByRole('alert').waitFor()
  assert.deepEqual(await storedCart(page), savedLegacy)
  await page.goto(`${origin}/wishlist`)
  await page.getByRole('button', { name: 'Move to Cart', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Move to Cart', exact: true }).click()
  const items = (await storedCart(page)).state.items
  assert.equal(items[0].variantId, null)
  assert.equal(items[0].quantity, 2)
  assert.equal(items[1].variantId, variantId)
  assert.equal(items[1].quantity, 1)
  await page.goto(`${origin}/cart`)
  await page.getByRole('heading', { name: 'Baraan', exact: true }).first().waitFor()
  await page.locator('main article').filter({ hasText: 'Requires reselection' })
    .getByRole('button', { name: 'Remove Baraan', exact: true }).click()
  assert.deepEqual((await storedCart(page)).state.items.map((item) => [item.variantId, item.quantity]), [[variantId, 1]])
})

test('rendered unavailable Baraan cannot add and never synthesizes 50ml', { timeout: 90000 }, async (t) => {
  const { page } = await pageFixture(t, { variants: [{ ...variantRow, stock_quantity: 0 }, otherVariant] })
  await page.goto(`${origin}/product/baraan`)
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().isDisabled(), true)
  assert.equal(await page.getByRole('button', { name: '50ml', exact: true }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Buy Now', exact: true }).isDisabled(), true)
  assert.equal(await page.getByRole('button', { name: '50 ml', exact: true }).isDisabled(), true)
})

test('Buy Now reaches guarded checkout with canonical UUID and blocked submit preserves cart', { timeout: 90000 }, async (t) => {
  const { page } = await pageFixture(t)
  await page.goto(`${origin}/product/baraan`)
  await page.getByRole('button', { name: 'Buy Now', exact: true }).click()
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  assert.ok(page.url().endsWith('/checkout'))
  assert.equal(await page.getByRole('button', { name: 'Place Order', exact: true }).isDisabled(), true)
  const before = await storedCart(page)
  assert.equal(before.state.items[0].variantId, variantId)
  await page.locator('main form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  await page.getByRole('alert').waitFor()
  assert.deepEqual(await storedCart(page), before)
})

test('rendered two variants stay separate and quantity controls respect variant stock', { timeout: 90000 }, async (t) => {
  const hundredId = 'ab830eab-2f94-4125-8f4b-efdd0c0f1da9'
  const { page } = await pageFixture(t, { variants: [variantRow,
    { ...variantRow, id: hundredId, option_value: '100 ml', regular_price: 4900, stock_quantity: 2, display_order: 1 }, otherVariant] })
  await page.goto(`${origin}/product/baraan`)
  await page.getByRole('button', { name: '50 ml', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click()
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  await page.getByRole('button', { name: '100 ml', exact: true }).click()
  await page.getByRole('button', { name: 'Increase quantity', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: 'Increase quantity', exact: true }).isDisabled(), true)
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click()
  const items = (await storedCart(page)).state.items
  assert.deepEqual(items.map((item) => [item.variantId, item.quantity]), [[variantId, 1], [hundredId, 2]])
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  assert.equal(await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().isDisabled(), true)
})

async function refreshCatalog(page, { variantStatus } = {}) {
  const button = page.getByRole('button', { name: 'Refresh catalog', exact: true })
  const previous = Number(await button.getAttribute('data-refresh-completed'))
  const variantResponse = variantStatus === undefined ? null : page.waitForResponse(response => {
    const url = new URL(response.url())
    return url.hostname === 'catalog.invalid' && url.pathname.endsWith('/product_variants')
  })
  await button.click()
  const response = variantResponse ? await variantResponse : null
  if (response) assert.equal(response.status(), variantStatus)
  await page.waitForFunction(completed =>
    Number(document.querySelector('[data-testid="refresh"]')?.getAttribute('data-refresh-completed')) > completed,
  previous)
  return response
}

test('real service/provider distinguishes populated, zero variants, zero products and failed refresh without cart writes', { timeout: 90000 }, async (t) => {
  const { page, catalog, variantReads } = await pageFixture(t)
  await page.goto(`${origin}/__phase2/product/baraan`)
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click()
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  assert.equal(await page.getByTestId('catalog').innerText(), 'success:2')
  await page.evaluate(async () => {
    window.cartWrites = 0; window.cartUpdates = 0
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'royal-fusion-cart') window.cartWrites++
      return original.call(this, key, value)
    }
    const { useCartStore } = await import('/src/store/cartStore.ts')
    useCartStore.subscribe(() => window.cartUpdates++)
  })
  const before = await storedCart(page)
  catalog.variantError = true
  const failedVariants = await refreshCatalog(page, { variantStatus: 500 })
  assert.deepEqual(await failedVariants.json(), { message: 'Variant fixture failure' })
  await page.waitForFunction(() => document.querySelector('[data-testid="catalog"]')?.textContent?.includes('Unable to load'))
  assert.match(await page.getByTestId('catalog').innerText(), /Unable to load/)
  assert.equal(await page.getByRole('button', { name: '50 ml', exact: true }).count(), 1)
  assert.deepEqual(await storedCart(page), before)
  assert.deepEqual(await page.evaluate(() => [window.cartWrites, window.cartUpdates]), [0, 0])
  catalog.variantError = false; catalog.productError = true
  await refreshCatalog(page)
  assert.deepEqual(await storedCart(page), before)
  assert.deepEqual(await page.evaluate(() => [window.cartWrites, window.cartUpdates]), [0, 0])
  catalog.productError = false
  await refreshCatalog(page)
  assert.equal(await page.getByTestId('catalog').innerText(), 'success:2')
  assert.deepEqual(await page.evaluate(() => [window.cartWrites, window.cartUpdates]), [0, 0])
  catalog.variants = []
  await refreshCatalog(page)
  assert.equal(await page.getByTestId('catalog').innerText(), 'success:2')
  assert.equal(await page.getByRole('button', { name: '50 ml', exact: true }).count(), 0)
  assert.equal(await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().isDisabled(), true)
  assert.deepEqual(await storedCart(page), before)
  const reads = variantReads.length
  catalog.products = []
  await refreshCatalog(page)
  assert.equal(await page.getByTestId('catalog').innerText(), 'success:0')
  assert.equal(variantReads.length, reads)
  assert.equal(await page.getByRole('heading', { name: 'Fragrance not found' }).count(), 1)
  assert.deepEqual(await storedCart(page), before)
})

test('initial canonical failure recovers without prototype catalog or guessing legacy identity from a public snapshot', { timeout: 90000 }, async (t) => {
  const { page, catalog } = await pageFixture(t, { variantError: true, legacy: { version: 1,
    state: { items: [{ productId, size: '50ml', quantity: 1 }] } } })
  await page.goto(`${origin}/__phase2/product/baraan`)
  await page.locator('[data-testid="refresh"]:enabled').waitFor()
  assert.match(await page.getByTestId('catalog').innerText(), /Unable to load/)
  assert.equal(await page.getByRole('button', { name: '50 ml', exact: true }).count(), 0)
  assert.equal((await storedCart(page)).state.items[0].variantId, null)
  catalog.variantError = false
  await refreshCatalog(page)
  assert.equal(await page.getByTestId('catalog').innerText(), 'success:2')
  assert.equal((await storedCart(page)).state.items[0].variantId, null)
})

test('same-product refresh preserves variant/gallery/quantity, clamps stock, falls back and resets on route change', { timeout: 90000 }, async (t) => {
  const hundredId = 'ab830eab-2f94-4125-8f4b-efdd0c0f1da9'
  const hundred = { ...variantRow, id: hundredId, option_value: '100 ml', regular_price: 4900, stock_quantity: 8, display_order: 1 }
  const { page, catalog } = await pageFixture(t, { variants: [variantRow, hundred, otherVariant] })
  await page.goto(`${origin}/__phase2/product/baraan`)
  const size = page.getByRole('button', { name: '100 ml', exact: true })
  await size.click()
  const gallery = page.getByRole('button', { name: /View Baraan gallery image 2 of/ })
  await gallery.click()
  const plus = page.getByRole('button', { name: 'Increase quantity', exact: true })
  await plus.click(); await plus.click()
  const quantity = () => plus.locator('..').innerText()
  assert.match(await quantity(), /3/)
  await refreshCatalog(page)
  assert.match(await size.getAttribute('class'), /bg-burgundy/)
  assert.match(await gallery.getAttribute('class'), /border-burgundy/)
  assert.match(await quantity(), /3/)
  catalog.variants = [variantRow, { ...hundred, stock_quantity: 2 }, otherVariant]
  const reducedStock = await refreshCatalog(page, { variantStatus: 200 })
  assert.equal((await reducedStock.json()).find(variant => variant.id === hundredId)?.stock_quantity, 2)
  await plus.locator('..').getByText('2', { exact: true }).waitFor()
  assert.match(await quantity(), /2/)
  assert.equal(await plus.isDisabled(), true)
  catalog.variants = [variantRow, otherVariant]
  await refreshCatalog(page)
  assert.match(await page.getByRole('button', { name: '50 ml', exact: true }).getAttribute('class'), /bg-burgundy/)
  assert.match(await gallery.getAttribute('class'), /border-burgundy/)
  catalog.variants = [{ ...variantRow, available: false }, otherVariant]
  await refreshCatalog(page)
  assert.equal(await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().isDisabled(), true)
  catalog.variants = [variantRow, hundred, otherVariant]
  await refreshCatalog(page)
  await page.getByRole('button', { name: 'Change product', exact: true }).click()
  // The related-product h3 exists before navigation; wait for the detail route and reset effect.
  await page.getByRole('heading', { name: 'Royal Test', exact: true, level: 1 }).waitFor()
  await page.getByRole('button', { name: /View Royal Test gallery image 1 of/ })
    .and(page.locator('.border-burgundy')).waitFor()
  assert.match(await size.getAttribute('class'), /bg-burgundy/)
  assert.match(await page.getByRole('button', { name: /View Royal Test gallery image 1 of/ }).getAttribute('class'), /border-burgundy/)
  assert.match(await quantity(), /1/)
})

test('unavailable canonical lines share unavailable amounts/removal in cart, drawer and checkout; forced and Enter submits preserve UUID', { timeout: 90000 }, async (t) => {
  const lineId = JSON.stringify([productId, variantId])
  const { page, catalog } = await pageFixture(t, { legacy: { version: 2, state: {
    items: [{ lineId, productId, variantId, size: '50 ml', quantity: 2 }], selectedLineIds: [lineId],
  } } })
  await page.goto(`${origin}/__phase2/cart`)
  await page.getByRole('heading', { name: 'Baraan', exact: true }).waitFor()
  catalog.variants = [otherVariant] // Canonical variant hidden by a subsequent public read.
  const unavailableVariants = await refreshCatalog(page, { variantStatus: 200 })
  assert.equal((await unavailableVariants.json()).some(variant => variant.id === variantId), false)
  await page.locator('main').getByText('Unavailable').first().waitFor()
  assert.match(await page.locator('main').innerText(), /Unavailable/)
  assert.doesNotMatch(await page.locator('main').innerText(), /2,900|5,800/)
  assert.equal(await page.getByRole('button', { name: 'Remove Baraan', exact: true }).count(), 1)
  await page.getByRole('button', { name: 'Open test cart', exact: true }).click()
  const drawer = page.locator('aside[aria-label="Cart drawer"]')
  assert.match(await drawer.innerText(), /Unavailable/)
  assert.doesNotMatch(await drawer.innerText(), /2,900|5,800/)
  await page.getByRole('button', { name: 'Close cart', exact: true }).click()
  catalog.variants = [{ ...variantRow, available: false }, otherVariant]
  await page.goto(`${origin}/__phase2/checkout`)
  await page.getByRole('heading', { name: 'Order Summary', exact: true }).waitFor()
  const summary = page.locator('main aside')
  assert.match(await summary.innerText(), /Unavailable/)
  assert.doesNotMatch(await summary.innerText(), /2,900|5,800/)
  assert.equal(await page.getByRole('button', { name: 'Remove Baraan', exact: true }).count(), 1)
  assert.equal(await page.getByRole('button', { name: 'Place Order', exact: true }).isDisabled(), true)
  const before = await storedCart(page)
  await page.locator('main form').evaluate((form) => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  await page.getByRole('alert').waitFor()
  for (const [label, value] of [['Full Name', 'Test Customer'], ['Phone Number', '03001234567'], ['Email', 'fixture@example.test'],
    ['Complete Address', 'Test Address'], ['City', 'Lahore'], ['Province / Region', 'Punjab']]) {
    await (label==='Province / Region'?page.getByLabel(label,{exact:true}).selectOption(value):page.getByLabel(label,{exact:true}).fill(value))
  }
  // Force-enable the DOM submitter and use native Enter submission to exercise the handler guard.
  await page.getByRole('button', { name: 'Place Order', exact: true }).evaluate((button) => { button.disabled = false })
  await page.locator('main form').evaluate((form) => {
    window.nativeSubmits = 0
    form.addEventListener('submit', () => window.nativeSubmits++)
  })
  await page.getByLabel('Full Name', { exact: true }).press('Enter')
  await page.waitForFunction(() => window.nativeSubmits > 0)
  assert.deepEqual(await storedCart(page), before)
  assert.equal(before.state.items[0].variantId, variantId)
  await page.getByRole('button', { name: 'Remove Baraan', exact: true }).click()
  assert.deepEqual((await storedCart(page)).state.items, [])
})
