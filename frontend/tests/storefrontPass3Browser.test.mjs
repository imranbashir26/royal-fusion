import assert from 'node:assert/strict'
import test from 'node:test'
import { pageFixture, origin, storedCart } from './support/variantBrowserHarness.mjs'
import { productId, productRow, variantRow } from './variantFixtures.mjs'

test('saved cards use Shop presentation and move/remove safely at desktop, tablet and mobile sizes', async t => {
  const { page } = await pageFixture(t, { wishlist: true, products: [{ ...productRow,
    card_image_url: '/favicon.svg', card_hover_image_url: '/assets/brand/logo.png', card_background_color: '#e1c190' }] })
  await page.goto(`${origin}/wishlist`)
  const card = page.locator('main article').first()
  await card.getByRole('button', { name: 'Move to Cart', exact: true }).waitFor({ state: 'visible' })
  await page.waitForFunction(() => [...document.querySelectorAll('main button')].some(button => button.textContent.includes('Move to Cart') && !button.disabled))
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 950 })
    const media = card.locator('.aspect-\\[4\\/5\\]')
    const bounds = await media.boundingBox()
    assert.ok(Math.abs(bounds.width / bounds.height - 0.8) < 0.01)
    assert.equal(await media.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(225, 193, 144)')
    assert.equal(await card.locator('img').first().getAttribute('src'), '/favicon.svg')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  }
  await card.getByRole('button', { name: 'Move to Cart', exact: true }).click()
  assert.equal((await storedCart(page)).state.items[0].productId, productId)
  await page.getByRole('heading', { name: 'No saved fragrances' }).waitFor()
  await page.goto(`${origin}/cart`)
  const imageBox = page.getByTestId('cart-product-image').first()
  await imageBox.locator('img').waitFor()
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 950 })
    const metrics = await imageBox.evaluate(box => {
      const image = box.querySelector('img'), b = box.getBoundingClientRect(), i = image.getBoundingClientRect()
      return { contained: i.left >= b.left && i.right <= b.right && i.top >= b.top && i.bottom <= b.bottom,
        fit: getComputedStyle(image).objectFit, width: b.width, height: b.height }
    })
    assert.deepEqual(metrics, { contained: true, fit: 'contain', width: 128, height: 128 })
  }
  await page.getByRole('button', { name: /Increase quantity/ }).click()
  assert.equal((await storedCart(page)).state.items[0].quantity, 2)
  await page.getByLabel('Select All', { exact: true }).uncheck()
  assert.equal((await storedCart(page)).state.selectedLineIds.length, 0)
  await page.getByLabel('Select All', { exact: true }).check()
  await page.getByRole('button', { name: 'Remove Baraan', exact: true }).click()
  await page.getByRole('heading', { name: 'No items in cart' }).waitFor()
})

test('saved perfumes, attars and individual testers share media presentation and Remove persists', async t => {
  const ids = [productId, '20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002']
  const products = ids.map((id, i) => ({ ...productRow, id, name: ['Baraan', 'Baraan Attar', 'Baraan Tester'][i],
    slug: ['baraan', 'baraan-attar', 'baraan-tester'][i], commerce_kind: i === 2 ? 'tester' : 'standard',
    is_attar: i === 1, card_image_url: '/favicon.svg', card_background_color: '#e1c190' }))
  const variants = ids.map((id, i) => ({ ...variantRow, product_id: id,
    id: `30000000-0000-4000-8000-00000000000${i}`, option_value: ['50 ml', '12 ml', '5 ml'][i] }))
  const { page } = await pageFixture(t, { products, variants })
  await page.context().addInitScript(ids => localStorage.setItem('royal-fusion-wishlist', JSON.stringify({ state: { productIds: ids }, version: 0 })), ids)
  await page.goto(`${origin}/wishlist`)
  await page.getByRole('button', { name: 'Remove Baraan Attar from saved fragrances', exact: true }).click()
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('royal-fusion-wishlist')).state.productIds), [ids[0], ids[2]])
  assert.equal(await page.locator('main article img').count(), 2)
  for (const image of await page.locator('main article img').all()) assert.equal(await image.getAttribute('src'), '/favicon.svg')
})

test('password controls are independent, keyboard accessible and never submit authentication', async t => {
  const { page } = await pageFixture(t)
  let submissions = 0
  await page.route('**/api/v1/auth/sign*', route => { submissions++; return route.abort() })
  await page.goto(origin)
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  const modal = page.getByLabel('Customer account')
  const password = modal.getByLabel('Password *', { exact: true })
  await password.fill('FixturePass1!')
  assert.equal(await password.getAttribute('type'), 'password')
  await modal.getByRole('button', { name: 'Show password', exact: true }).focus()
  await page.keyboard.press('Enter')
  assert.equal(await password.getAttribute('type'), 'text')
  assert.equal(await password.getAttribute('autocomplete'), 'current-password')
  await modal.getByRole('button', { name: 'Sign Up', exact: true }).click()
  assert.equal(await password.getAttribute('type'), 'password')
  const confirm = modal.getByLabel('Confirm password *', { exact: true })
  await confirm.fill('FixturePass1!')
  await modal.getByRole('button', { name: 'Show confirm password', exact: true }).click()
  assert.equal(await confirm.getAttribute('type'), 'text')
  assert.equal(await password.getAttribute('type'), 'password')
  assert.equal(await password.getAttribute('autocomplete'), 'new-password')
  await modal.getByRole('button', { name: 'Show password', exact: true }).click()
  await modal.getByRole('button', { name: 'Hide confirm password', exact: true }).click()
  assert.equal(await password.getAttribute('type'), 'text')
  assert.equal(await confirm.getAttribute('type'), 'password')
  assert.equal(submissions, 0)
})

test('saved fixed and configurable packs retain detail links, portrait media and availability restrictions', async t => {
  const { page } = await pageFixture(t)
  const packs = ['fixed', 'configurable'].map((mode, i) => ({
    id: `40000000-0000-4000-8000-00000000000${i}`, packId: `40000000-0000-4000-8000-00000000000${i}`,
    name: `Saved ${mode} pack`, slug: `saved-${mode}`, sku: `FIXTURE-${i}`, commerceKind: 'tester_pack',
    status: 'Published', active: true, catalogRevision: '1', definitionRevision: '1',
    mode, minimumUnits: mode === 'configurable' ? 2 : null, maximumUnits: null,
    fixedRegularPrice: mode === 'fixed' ? 800 : null, fixedSalePrice: null, saleActive: false,
    image: '/favicon.svg', gallery: [], description: 'Saved pack', shortDescription: '', scentFamily: 'Discovery',
    available: false, manualAvailable: false, availablePackCount: mode === 'fixed' ? 0 : null,
    components: [], allowedVariants: [],
  }))
  await page.context().addInitScript(ids => localStorage.setItem('royal-fusion-wishlist', JSON.stringify({ state: { productIds: ids }, version: 0 })), packs.map(pack => pack.id))
  await page.route('**/api/v2/public/tester-packs**', route => route.fulfill({ json: { data: { items: packs, total: 2, totalPages: 1 } } }))
  await page.goto(`${origin}/wishlist`)
  await page.getByRole('link', { name: 'Choose Testers', exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Move to Cart', exact: true }).isDisabled(), true)
  assert.equal(await page.getByRole('link', { name: 'Choose Testers', exact: true }).getAttribute('href'), '/discovery-packs/saved-configurable')
  await page.setViewportSize({ width: 390, height: 950 })
  for (const pack of packs) {
    const box = await page.getByRole('link', { name: `View ${pack.name}`, exact: true }).boundingBox()
    assert.ok(Math.abs(box.width / box.height - 0.8) < 0.01)
  }
  await page.getByRole('button', { name: 'Remove Saved fixed pack from saved fragrances' }).click()
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('royal-fusion-wishlist')).state.productIds), [packs[1].id])
})

test('all six proposed CMS mappings show canonical product content, prices and navigation', async t => {
  const names = ['Baraan', 'Heer', 'Ameeriat', 'Oud ul Abyaz', 'Royal Spice', 'Floral Fusion']
  const keys = ['fresh', 'sweet', 'woody', 'oud', 'spicy', 'floral']
  const products = names.map((name, i) => ({ ...productRow, id: `00000000-0000-4000-8000-00000000000${i}`,
    name, slug: name.toLowerCase().replaceAll(' ', '-'), description: `${name} saved description`,
    scent_family: i === 0 ? 'Fresh Woody Spicy' : 'Woody', top_notes: ['Saved top note'] }))
  const variants = products.map((product, i) => ({ ...variantRow, product_id: product.id,
    id: `10000000-0000-4000-8000-00000000000${i}`, regular_price: 1900 + i * 100 }))
  const { page } = await pageFixture(t, { products, variants })
  await page.route('**/api/v1/public/fragrance-finder', route => route.fulfill({ json: { data: keys.map((key, i) => ({ key, productId: products[i].id })) } }))
  await page.goto(origin)
  const finder = page.locator('#fragrance-finder')
  for (const [i, key] of keys.entries()) {
    await finder.getByRole('button', { name: key[0].toUpperCase() + key.slice(1), exact: true }).click()
    await finder.getByRole('heading', { name: names[i], exact: true }).first().waitFor()
    assert.equal(await finder.getByText(`${names[i]} saved description`, { exact: true }).count(), 1)
    assert.equal(await finder.getByText('In stock', { exact: true }).count(), 1)
    assert.equal(await finder.getByRole('link', { name: 'View Fragrance', exact: true }).getAttribute('href'), `/product/${products[i].slug}`)
    assert.ok((await finder.innerText()).includes((1900 + i * 100).toLocaleString('en-US')))
  }
})
