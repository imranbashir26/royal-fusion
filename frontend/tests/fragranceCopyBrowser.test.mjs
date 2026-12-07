import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'
import { createProductSchema } from '../../backend/server/schemas/productAdmin.js'

const ids = ['10000000', '20000000', '30000000', '40000000', '50000000'].map(prefix => `${prefix}-0000-4000-8000-000000000001`)
const artifacts = fileURLToPath(new URL('../coverage/fragrance-copy', import.meta.url))
const perfume = { id: ids[0], name: 'Baraan', slug: 'baraan', sku: 'BAR-50', commerceKind: 'standard', bottleSize: '50 ml',
  scentFamily: 'Woody', gender: 'Unisex', notes: { top: ['Bergamot'], middle: ['Rose'], base: ['Musk'] }, occasion: ['Daily / Office'],
  inspiredBy: 'Source impression', shortDescription: 'Source short description', description: 'Source full description',
  longevity: 'Source performance', concentration: 'Eau de Parfum', price: 2900, salePrice: null, stockQuantity: 8,
  image: '/source.webp', gallery: [], status: 'Published', catalogRevision: '1', categoryId: null, category: '' }
const tester = { ...perfume, id: ids[1], name: 'Baraan', slug: 'baraan-tester', sku: 'BAR-5', commerceKind: 'tester', bottleSize: '5 ml', sourceProductId: ids[0] }
const attar = { ...perfume, id: ids[2], name: 'Baraan Oil', slug: 'baraan-oil', sku: 'BAR-OIL', isAttar: true, category: 'Attars', concentration: 'Oil', longevity: 'Oil performance' }

async function setup(t, { add = true } = {}) {
  const state = { rows: structuredClone([perfume, tester, attar,
    { ...perfume, id: ids[3], name: 'Tester Pack', commerceKind: 'tester_pack' },
    { ...perfume, id: ids[4], name: 'Accessory', scentFamily: '' }]), requests: [], failDetail: false, failSearch: false, detailDelay: 0, listDelay: 0,
    session: { authenticated: true, csrfToken: 'fixture-csrf', identity: { id: 'actor', email: 'fixture@example.invalid', emailVerified: true },
      administrator: { userId: 'actor', name: 'Operator', role: 'Admin', roleKey: 'admin', permissions: ['*'] } } }
  const { page } = await pageFixture(t, { admin: state })
  page.setDefaultTimeout(15000)
  await page.context().route('**/api/v1/admin/**', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method()
    state.requests.push({ path: url.pathname, search: url.searchParams.get('search'), page: url.searchParams.get('page'), method, body: method === 'GET' ? null : request.postDataJSON() })
    const reply = data => route.fulfill({ json: { data } })
    if (url.pathname === '/api/v1/admin/media/capabilities') return reply({mediaV2:false,imageLimits:{standard:5},videoLimits:{standard:2}})
    if (url.pathname.endsWith('/sale-capabilities')) return reply({ scheduledSaleWrites: true })
    if (url.pathname.endsWith('/categories')) return reply({ items: [], total: 0 })
    if (url.pathname.endsWith('/seo')) return reply([])
    if (url.pathname === '/api/v1/admin/products' && method === 'GET') {
      if (state.listDelay) await new Promise(resolve => setTimeout(resolve, state.listDelay))
      if (state.failSearch) return route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE' } } })
      const query = (url.searchParams.get('search') ?? '').toLowerCase()
      const matches = state.rows.filter(row => [row.name, row.sku].some(value => value?.toLowerCase().includes(query)))
      const pageSize = Number(url.searchParams.get('pageSize')), page = Number(url.searchParams.get('page'))
      return reply({ items: matches.slice((page - 1) * pageSize, page * pageSize), total: matches.length, page, pageSize, totalPages: Math.ceil(matches.length / pageSize) })
    }
    if (url.pathname.startsWith('/api/v1/admin/products/') && method === 'GET') {
      if (state.detailDelay) await new Promise(resolve => setTimeout(resolve, state.detailDelay))
      if (state.failDetail) return route.fulfill({ status: 503, json: { error: { code: 'UNAVAILABLE' } } })
      return reply(state.rows.find(row => url.pathname.endsWith(row.id)))
    }
    if (url.pathname.startsWith('/api/v1/admin/products') && ['POST', 'PUT'].includes(method)) return reply({ ...request.postDataJSON(), id: '60000000-0000-4000-8000-000000000001', catalogRevision: '1' })
    return reply([])
  })
  await page.goto(`${origin}/admin/products`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.getByRole('button', { name: 'Add Product', exact: true }).waitFor()
  if (add) {
    await page.getByRole('button', { name: 'Add Product', exact: true }).click()
    await page.locator('summary').filter({hasText:'Copy Fragrance Details'}).click()
  }
  const copy = page.getByRole('group', { name: 'Copy Fragrance Details', exact: true })
  // The wrapping label's textContent includes its options. Match the control's
  // accessible name, which correctly excludes those option descendants.
  const select = copy.getByRole('combobox', { name: 'Source fragrance', exact: true })
  const button = copy.getByRole('button', { name: 'Copy Selected Details', exact: true })
  if (add) await select.waitFor().catch(async error => {
    await mkdir(artifacts, { recursive: true })
    const diagnostics = {
      source: await copy.locator('select').evaluateAll(elements => elements.map(element => ({
        html: element.outerHTML, labels: Array.from(element.labels, label => label.textContent),
        disabled: element.disabled, visible: element.getBoundingClientRect().height > 0,
      }))),
      roleMatches: await copy.getByRole('combobox', { name: 'Source fragrance', exact: true }).count(),
      aria: await copy.ariaSnapshot(), requests: state.requests,
    }
    await writeFile(`${artifacts}/selector-diagnostics.json`, JSON.stringify(diagnostics, null, 2))
    await writeFile(`${artifacts}/selector-dom.html`, await page.content())
    await page.screenshot({ path: `${artifacts}/selector-diagnostic.png` })
    throw new Error(`${error.message}\nSource diagnostics: ${JSON.stringify(diagnostics)}`)
  })
  t.after(() => {
    assert.equal(state.requests.some(request => request.path.includes('/media') && request.method !== 'GET'),false,'Copying never mutates media')
    assert.ok(state.requests.filter(request => request.path.includes('/media')).every(request => request.path === '/api/v1/admin/media/capabilities'))
  })
  return { state, page, copy, select, button }
}

async function fillField(page, name, value) {
  const tab = /Regular price|Stock quantity/.test(name) ? 'Pricing & Inventory' : /Fragrance family|Concentration|Longevity/.test(name) ? 'Fragrance Profile' : name === 'Primary image URL' ? 'Media & Gallery' : 'Basic Information'
  await page.getByRole('tab',{name:tab,exact:true}).click()
  if (name === 'Primary image URL') {
    await page.getByLabel('Image URL or path',{exact:true}).first().fill(value)
    await page.getByRole('button',{name:'Add URL',exact:true}).first().click()
  } else await page.getByLabel(name,{exact:true}).fill(value)
  await page.getByRole('tab',{name:'Basic Information',exact:true}).click()
}

async function fieldValue(page, name) {
  const tab = /Regular price|Stock quantity/.test(name) ? 'Pricing & Inventory' : /Fragrance family|Concentration|Longevity/.test(name) ? 'Fragrance Profile' : 'Basic Information'
  await page.getByRole('tab',{name:tab,exact:true}).click()
  const value = await page.getByRole('textbox',{name,exact:true}).or(page.getByRole('spinbutton',{name,exact:true})).inputValue()
  await page.getByRole('tab',{name:'Basic Information',exact:true}).click()
  return value
}

async function choose(select, id = ids[0]) {
  await select.page().getByRole('tab',{name:'Basic Information',exact:true}).click()
  await select.locator(`option[value="${id}"]`).waitFor({ state: 'attached' })
  await select.selectOption(id)
}
const checkbox = (copy, name) => copy.getByRole('checkbox', { name, exact: true })
async function acceptCopy(page, button) {
  page.once('dialog', dialog => dialog.accept())
  await button.click()
  await page.getByText('Selected fragrance details copied. Review and edit before saving.', { exact: true }).waitFor()
}

test('search by name/SKU, source disambiguation, tester/Attar selection, empty search and selection changes preserve typed form values', async t => {
  const { page, state, copy, select } = await setup(t)
  await choose(select)
  assert.equal(await select.getByRole('option', { name: /Tester Pack|Accessory/ }).count(), 0)
  assert.match(await select.locator('option:checked').textContent(), /Perfume.*50 ml.*BAR-50/)
  await fillField(page, 'Product name *', 'Typed new product')
  await choose(select, ids[1])
  assert.match(await select.locator('option:checked').textContent(), /Tester.*5 ml.*BAR-5/)
  await choose(select, ids[2])
  assert.match(await select.locator('option:checked').textContent(), /Attar/)
  const search = copy.getByRole('searchbox')
  await search.fill('BAR-50')
  await page.waitForResponse(response => new URL(response.url()).searchParams.get('search') === 'BAR-50')
  await select.locator('option').nth(3).waitFor({state:'detached'})
  assert.equal(await select.locator('option').count(), 3, 'placeholder, preserved selected Attar and matching perfume')
  await choose(select)
  assert.ok(state.requests.some(request => request.search === 'BAR-50'))
  await search.fill('No matches')
  await copy.getByText('No matching fragrances on this page.').waitFor()
  assert.equal(await fieldValue(page, 'Product name *'), 'Typed new product')
  assert.equal(await select.inputValue(), ids[0])
  await search.fill('Baraan')
  await page.waitForResponse(response => new URL(response.url()).searchParams.get('search') === 'Baraan')
  await select.focus()
  await select.press('Home')
  await select.press('ArrowDown')
  await select.press('Enter')
  assert.notEqual(await select.inputValue(), '')
  assert.equal(state.requests.every(request => request.method === 'GET'), true)
})

test('copy/overwrite cancellation is atomic, selected values remain editable, and create uses the unchanged secure payload', async t => {
  const { state, page, copy, select, button } = await setup(t)
  await fillField(page, 'Product name *', 'Independent Baraan')
  await fillField(page, 'Slug *', 'independent-baraan')
  await fillField(page, 'SKU *', 'NEW-BAR')
  await fillField(page, 'Regular price *', '1200')
  await fillField(page, 'Stock quantity *', '3')
  await fillField(page, 'Bottle size', '10 ml')
  await fillField(page, 'Primary image URL', '/new.webp')
  await fillField(page, 'Fragrance family *', 'Typed family')
  await fillField(page, 'Full description', 'Typed full description')
  await fillField(page, 'Short description', 'Typed short description')
  await fillField(page, 'Concentration', 'Typed concentration')
  await fillField(page, 'Longevity', 'Typed longevity')
  await choose(select)
  await checkbox(copy, 'Middle notes').uncheck()
  let confirmation = ''
  page.once('dialog', async dialog => { confirmation = dialog.message(); await dialog.dismiss() })
  await button.click()
  await button.waitFor({ state: 'visible' })
  await page.waitForFunction(() => !Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'Copy Selected Details')?.disabled)
  assert.match(confirmation, /Fragrance family.*Gender/)
  assert.equal(await fieldValue(page, 'Fragrance family *'), 'Typed family')
  assert.equal(await page.getByRole('button', { name: 'Remove Bergamot from Top notes', exact: true }).count(), 0)
  await acceptCopy(page, button)
  await page.getByRole('tab',{name:'Fragrance Profile',exact:true}).click()
  assert.equal(await fieldValue(page, 'Fragrance family *'), 'Woody')
  await page.getByRole('tab',{name:'Fragrance Profile',exact:true}).click()
  assert.equal(await page.getByRole('button', { name: 'Remove Bergamot from Top notes', exact: true }).count(), 1)
  assert.equal(await page.getByRole('button', { name: 'Remove Rose from Middle notes', exact: true }).count(), 0)
  assert.equal(await fieldValue(page, 'Full description'), 'Typed full description')
  assert.equal(state.requests.every(request => request.method === 'GET'), true, 'copy performs reads only')
  await fillField(page, 'Fragrance family *', 'Reviewed family')
  await page.getByRole('tab',{name:'Fragrance Profile',exact:true}).click()
  await page.getByRole('button', { name: '+ Lemon', exact: true }).click()
  await page.getByRole('button', { name: /^(Create Product|Save Changes)$/, exact: true }).click()
  await page.getByRole('heading', { name: 'Add Product', exact: true }).waitFor({ state: 'hidden' })
  const payload = state.requests.find(request => request.method === 'POST').body
  const parsed = createProductSchema.safeParse(payload)
  if (!parsed.success) {
    await mkdir(artifacts, { recursive: true })
    await writeFile(`${artifacts}/create-payload-diagnostic.json`, JSON.stringify({ payload, issues: parsed.error.issues }, null, 2))
  }
  assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues))
  assert.deepEqual(payload.notes, { top: ['Bergamot', 'Lemon'], middle: [], base: ['Musk'] })
  assert.deepEqual([payload.name, payload.sku, payload.price, payload.stockQuantity, payload.bottleSize, payload.image], ['Independent Baraan', 'NEW-BAR', 1200, 3, '10 ml', '/new.webp'])
  assert.deepEqual([payload.description, payload.shortDescription, payload.concentration, payload.longevity], ['Typed full description', 'Typed short description', 'Typed concentration', 'Typed longevity'])
  assert.equal(payload.scentFamily, 'Reviewed family')
  assert.equal(payload.sourceProductId, null)
  assert.equal(payload.cardImage, '')
  assert.equal(payload.cardHoverImage, '')
  assert.equal(await page.getByText('New canonical variant — saved pricing', { exact: false }).count(), 0)
})

test('Create Product without copying uses string defaults for optional card images and the existing create contract', async t => {
  const { page, state } = await setup(t)
  for (const [name, value] of [['Product name *', 'New original'], ['Slug *', 'new-original'], ['SKU *', 'NEW-ORIGINAL'],
    ['Regular price *', '1500'], ['Stock quantity *', '2'], ['Bottle size', '50 ml'], ['Fragrance family *', 'Floral'], ['Primary image URL', '/original.webp']]) {
    await fillField(page, name, value)
  }
  await page.getByRole('button', { name: /^(Create Product|Save Changes)$/, exact: true }).click()
  await page.getByRole('heading', { name: 'Add Product', exact: true }).waitFor({ state: 'hidden' })
  const payload = state.requests.find(request => request.method === 'POST').body
  assert.equal(payload.cardImage, '')
  assert.equal(payload.cardHoverImage, '')
  const parsed = createProductSchema.safeParse(payload)
  assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues))
  assert.equal(payload.name, 'New original')
  assert.deepEqual(payload.notes, { top: [], middle: [], base: [] })
  assert.equal(payload.sourceProductId, null)
  assert.equal(state.requests.some(request => request.path.endsWith(ids[0])), false, 'no source detail was read')
})

test('explicit optional descriptions and Attar formulation values copy only on request, while empty/legacy fields are warned and preserved', async t => {
  const { page, state, copy, select, button } = await setup(t)
  await choose(select, ids[2])
  for (const name of ['Short description', 'Full description', 'Longevity', 'Concentration']) {
    assert.equal(await checkbox(copy, `${name} (review required)`).isChecked(), false)
    await checkbox(copy, `${name} (review required)`).check()
  }
  await acceptCopy(page, button)
  assert.equal(await fieldValue(page, 'Full description'), attar.description)
  assert.equal(await fieldValue(page, 'Concentration'), 'Oil')
  state.rows[2].notes.top = ['Saved value longer than thirty Unicode characters']
  state.rows[2].notes.middle = ['Rose', 'rose']
  state.rows[2].description = ''
  await button.click()
  await copy.getByText(/No changes:/).waitFor()
  await copy.getByText(/Top notes was skipped/).waitFor()
  await copy.getByText(/Middle notes was skipped/).waitFor()
  await page.getByRole('tab',{name:'Fragrance Profile',exact:true}).click()
  assert.equal(await page.getByRole('button', { name: 'Remove Bergamot from Top notes', exact: true }).count(), 1)
  assert.equal(await fieldValue(page, 'Full description'), attar.description)
})

test('tester destination can explicitly link an original fragrance, copy from testers without relinking, and keep its independent 5 ml inventory', async t => {
  const { page, copy, select, button } = await setup(t)
  await page.getByRole('tabpanel',{name:'Basic Information',exact:true}).getByRole('combobox', { name: /^Product type/ }).selectOption('tester')
  await fillField(page, 'SKU *', 'TESTER-NEW')
  await fillField(page, 'Regular price *', '450')
  await fillField(page, 'Stock quantity *', '2')
  await choose(select)
  const link = copy.getByRole('checkbox', { name: /Link this tester/ })
  assert.equal(await link.isChecked(), false)
  await link.check()
  await acceptCopy(page, button)
  await copy.getByText(`Existing tester source: ${ids[0]}. Copying preserves this relationship.`).waitFor()
  await choose(select, ids[1])
  await button.click()
  await copy.getByText(/No changes:/).waitFor()
  await copy.getByText(`Existing tester source: ${ids[0]}. Copying preserves this relationship.`).waitFor()
  assert.equal(await fieldValue(page, 'SKU *'), 'TESTER-NEW')
  assert.equal(await fieldValue(page, 'Regular price *'), '450')
  assert.equal(await fieldValue(page, 'Stock quantity *'), '2')
  assert.equal(await fieldValue(page, 'Bottle size'), '5 ml')
  await copy.getByRole('button', { name: 'Clear tester source link' }).click()
  await copy.getByText('A tester can link only to an original perfume or Attar. Copying from a tester will not create a link.').waitFor()
})

test('source failures and loading preserve typed input; source data is re-fetched and invalid kinds are rejected', async t => {
  const { page, state, copy, select, button } = await setup(t)
  await choose(select)
  await fillField(page, 'Fragrance family *', 'Typed family')
  state.failDetail = true
  await button.click()
  await copy.getByRole('alert').waitFor()
  assert.equal(await fieldValue(page, 'Fragrance family *'), 'Typed family')
  state.failDetail = false
  state.rows[0].commerceKind = 'tester_pack'
  await button.click()
  await copy.getByText(/Select an eligible fragrance source/).waitFor()
  state.rows[0].commerceKind = 'standard'
  state.detailDelay = 500
  page.once('dialog', dialog => { assert.match(dialog.message(), /Fragrance family/); return dialog.dismiss() })
  await button.click()
  await copy.getByRole('button', { name: 'Copying…', exact: true }).waitFor()
  await fillField(page, 'Fragrance family *', 'Typed while loading')
  await button.waitFor()
  assert.equal(await fieldValue(page, 'Fragrance family *'), 'Typed while loading')
  state.failSearch = true
  await copy.getByRole('searchbox').fill('Failure')
  await copy.getByRole('button', { name: 'Retry search' }).waitFor()
  assert.equal(await fieldValue(page, 'Fragrance family *'), 'Typed while loading')
  state.failSearch = false
  await copy.getByRole('searchbox').fill('Baraan')
  await choose(select, ids[1])
  assert.equal(await fieldValue(page, 'Fragrance family *'), 'Typed while loading')
  assert.equal(state.requests.every(request => request.method === 'GET'), true)
})

test('source pagination reaches later products and the copy section fits 1440, 1280, 768 and 375 px without nested scrolling', async t => {
  const { page, state, copy, select } = await setup(t)
  state.rows.push(...Array.from({ length: 28 }, (_, index) => ({ ...perfume, id: `60000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`, name: `Extra Fragrance ${index}`, sku: `EXTRA-${index}` })))
  await copy.getByRole('searchbox').fill('Extra')
  await copy.getByRole('button', { name: 'Next fragrances' }).waitFor()
  await copy.getByRole('button', { name: 'Next fragrances' }).click()
  await copy.getByText('Page 2 of 2', { exact: true }).waitFor()
  await choose(select, state.rows.at(-1).id)
  await mkdir(artifacts, { recursive: true })
  for (const width of [1440, 1280, 768, 375]) {
    await page.setViewportSize({ width, height: 900 })
    await copy.scrollIntoViewIfNeeded()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${width}: document fits`)
    const bounds = await copy.evaluate(element => {
      const rect = element.getBoundingClientRect()
      return { left: rect.left, right: rect.right, scroll: element.scrollWidth, width: element.clientWidth, overflow: getComputedStyle(element).overflowY }
    })
    assert.ok(bounds.left >= 0 && bounds.right <= width + 1, `${width}: copy section fits`)
    assert.ok(bounds.scroll <= bounds.width + 1, `${width}: no internal horizontal overflow`)
    assert.equal(bounds.overflow, 'visible')
    const layout = await copy.evaluate(element => {
      const bounds = element.getBoundingClientRect()
      const controls = Array.from(element.querySelectorAll('input, select, button')).filter(control => control.getClientRects().length)
      const rects = controls.map(control => control.getBoundingClientRect())
      return {
        clipped: controls.filter((_, index) => rects[index].left < bounds.left || rects[index].right > bounds.right + 1).map(control => control.outerHTML),
        overlapping: rects.some((rect, index) => rects.slice(index + 1).some(other =>
          Math.min(rect.right, other.right) - Math.max(rect.left, other.left) > 1 &&
          Math.min(rect.bottom, other.bottom) - Math.max(rect.top, other.top) > 1)),
        nestedScroll: Array.from(element.querySelectorAll('*')).some(child =>
          ['auto', 'scroll'].includes(getComputedStyle(child).overflowY) && child.scrollHeight > child.clientHeight + 1),
      }
    })
    assert.deepEqual(layout.clipped, [], `${width}: controls are not clipped`)
    assert.equal(layout.overlapping, false, `${width}: controls do not overlap`)
    assert.equal(layout.nestedScroll, false, `${width}: no nested scrolling`)
    await copy.locator('legend').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: `${artifacts}/copy-${width}-top.png` })
    const copyButton = copy.getByRole('button', { name: 'Copy Selected Details', exact: true })
    await copyButton.scrollIntoViewIfNeeded()
    assert.equal(await copyButton.evaluate(element => {
      const rect = element.getBoundingClientRect()
      return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth
    }), true, `${width}: the copy button is reachable in the modal`)
    await page.screenshot({ path: `${artifacts}/copy-${width}-bottom.png` })
  }
  await fillField(page, 'Product name *', 'Keyboard retained')
  await copy.getByRole('searchbox').focus()
  await page.keyboard.press('Tab')
  assert.equal(await select.evaluate(element => element === document.activeElement), true)
})

test('Edit Product preserves its source UUID control and existing legacy note behavior without showing Add Product copying', async t => {
  const { page, state, copy } = await setup(t, { add: false })
  Object.assign(state.rows[0],{commerceKind:'tester',bottleSize:'5 ml',sourceProductId:ids[2],cardImage:'',cardHoverImage:'',gallery:[1,2,3,4].map(n=>`/source-${n}.webp`)})
  state.rows[0].notes.top = ['A legacy saved value longer than thirty characters']
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  await page.getByRole('heading', { name: 'Edit Product', exact: true }).waitFor()
  assert.equal(await copy.count(), 0)
  const savedSource=page.getByRole('tabpanel',{name:'Basic Information',exact:true}).getByRole('combobox',{name:'Source fragrance',exact:true})
  assert.equal(await savedSource.inputValue(),ids[2],'Editing preserves the existing canonical source assignment')
  await page.getByRole('tab',{name:'Fragrance Profile',exact:true}).click()
  await page.getByRole('button', { name: 'Remove A legacy saved value longer than thirty characters from Top notes', exact: true }).waitFor()
  await fillField(page, 'Product name *', 'Reviewed existing product')
  await page.getByRole('button', { name: /^(Create Product|Save Changes)$/, exact: true }).click()
  await page.getByRole('heading', { name: 'Edit Product', exact: true }).waitFor({ state: 'hidden' })
  const update = state.requests.find(request => request.method === 'PUT')
  assert.equal(update.body.expectedRevision, '1')
  assert.equal(update.body.sourceProductId,ids[2])
  assert.deepEqual(update.body.notes.top, state.rows[0].notes.top)
  assert.equal(update.body.price, 2900)
})
