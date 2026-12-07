import assert from 'node:assert/strict'
import test from 'node:test'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const admin = { session: {
  authenticated: true, csrfToken: 'fixture-csrf',
  identity: { id: 'admin-fixture', email: 'admin@example.invalid', emailVerified: true },
  administrator: { userId: 'admin-fixture', name: 'Admin', role: 'Admin', roleKey: 'admin', permissions: ['*'] },
} }
const packId = '55555555-5555-4555-8555-555555555555'
const png = (name = 'image.png') => ({ name, mimeType: 'image/png', buffer: Buffer.from([137,80,78,71,13,10,26,10]) })

async function setup(t, { testerOptions = [] } = {}) {
  const { page } = await pageFixture(t, { admin })
  page.setDefaultTimeout(15000)
  let saved = null, uploadCount = 0, failNext = false
  const writes = [], claims = [], deletes = []
  await page.route('https://res.cloudinary.com/**', route => route.fulfill({ status: 200, contentType: 'image/png', body: png().buffer }))
  await page.route('**/api/v1/admin/media**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (request.method() === 'GET') return route.fulfill({status:404,json:{error:{code:'MEDIA_V2_DISABLED',message:'Video media is disabled in this fixture.'}}})
    assert.equal(request.headers()['x-rf-csrf'], 'fixture-csrf')
    if (path.endsWith('/staged/claim')) { claims.push(request.postDataJSON()); return route.fulfill({ json: { data: { success: true } } }) }
    if (path.endsWith('/staged')) { deletes.push(request.postDataJSON()); return route.fulfill({ json: { data: { success: true } } }) }
    uploadCount++
    if (failNext) { failNext = false; return route.fulfill({ status: 503, json: { error: { code: 'CLOUDINARY_NOT_CONFIGURED', message: 'Cloudinary unavailable.' } } }) }
    return route.fulfill({ status: 201, json: { data: {
      secureUrl: `https://res.cloudinary.com/demo/image/upload/pack-${uploadCount}.png`,
      uploadToken: `fixture-token-${uploadCount}`, productId: null,
    } } })
  })
  await page.route('**/api/v2/admin/tester-packs**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if (path.endsWith('/tester-options')) return route.fulfill({ json: { data: testerOptions } })
    if (request.method() === 'GET' && path.endsWith('/tester-packs')) return route.fulfill({ json: { data: { items: saved ? [saved] : [], totalPages: 1 } } })
    if (request.method() === 'GET') return route.fulfill({ json: { data: saved } })
    const body = request.postDataJSON()
    writes.push(body)
    saved = {
      id: packId, name: body.product.name, slug: body.product.slug, sku: body.product.sku,
      image: body.product.image, gallery: body.product.gallery, description: body.product.description,
      shortDescription: body.product.shortDescription, scentFamily: body.product.scentFamily,
      categoryId: body.product.categoryId, status: body.product.status, active: false,
      mode: body.definition.mode, catalogRevision: String(writes.length), definitionRevision: String(writes.length),
      minimumUnits: body.definition.minimumUnits ?? null, maximumUnits: null,
      fixedRegularPrice: body.definition.fixedRegularPrice ?? null, fixedSalePrice: null,
      manualAvailable: true, available: false, availablePackCount: null,
      components: body.definition.components ?? [], allowedVariants: body.definition.allowedVariants ?? [],
      diagnostics: { structurallyComplete: false, hiddenOrInactiveCount: 0 },
    }
    return route.fulfill({ json: { data: saved } })
  })
  await page.goto(`${origin}/admin/tester-packs`)
  return { page, writes, claims, deletes, getSaved: () => saved, getUploads: () => uploadCount, fail: () => { failNext = true } }
}

test('tester-pack main and gallery uploads preview, save, reorder, replace and reload', { timeout: 60000 }, async t => {
  const fixture = await setup(t)
  const { page, writes, claims, deletes } = fixture
  await page.getByRole('button', { name: 'Create pack' }).click()
  await page.getByLabel('Product name', { exact: true }).fill('Discovery')
  await page.getByLabel('URL slug', { exact: true }).fill('discovery')
  await page.getByLabel('SKU', { exact: true }).fill('RF-DISCOVERY')
  await page.getByLabel('Regular pack price').fill('3100')
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button', { name: /^(Create Pack|Save Changes)$/ }).click()
  await page.getByText('Upload a main image before saving the pack.').waitFor()
  assert.equal(writes.length, 0)
  await page.getByLabel('Choose Image to Upload').setInputFiles(png('main.png'))
  await page.getByAltText('Media preview').first().waitFor()
  await page.getByRole('region',{name:'Product Media',exact:true}).locator('input[type="file"][multiple]').setInputFiles([png('gallery-1.png'), png('gallery-2.png')])
  await page.getByAltText('Media preview').nth(2).waitFor()
  assert.equal(await page.getByAltText('Media preview').count(), 3)
  await page.getByRole('button', { name: 'Move image 1 down' }).first().click()
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button', { name: /^(Create Pack|Save Changes)$/ }).click()
  await page.getByRole('button', { name: 'Cancel' }).waitFor({ state: 'hidden' })
  assert.equal(writes.length, 1)
  assert.equal(writes[0].product.image, 'https://res.cloudinary.com/demo/image/upload/pack-1.png')
  assert.deepEqual(writes[0].product.gallery, [
    'https://res.cloudinary.com/demo/image/upload/pack-3.png',
    'https://res.cloudinary.com/demo/image/upload/pack-2.png',
  ])
  assert.equal(claims.length, 3)
  assert.equal(claims.every(value => value.productId === packId), true)
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByAltText('Media preview').nth(2).waitFor()
  assert.equal(await page.getByAltText('Media preview').count(), 3)
  await page.getByLabel('Replace image 1').first().setInputFiles(png('replacement.png'))
  await page.locator('img[src*="pack-4.png"]').waitFor()
  await page.getByLabel('Remove image 2').click()
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button', { name: /^(Create Pack|Save Changes)$/ }).click()
  await page.getByRole('button', { name: 'Cancel' }).waitFor({ state: 'hidden' })
  assert.equal(writes[1].product.image, 'https://res.cloudinary.com/demo/image/upload/pack-4.png')
  assert.deepEqual(writes[1].product.gallery, ['https://res.cloudinary.com/demo/image/upload/pack-3.png'])
  assert.equal(claims.length, 4)
  assert.equal(deletes.length, 0, 'saved images are never deleted from Cloudinary by draft removal')
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByAltText('Media preview').nth(1).waitFor()
  await page.getByLabel('Remove image 1').first().click()
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button', { name: /^(Create Pack|Save Changes)$/ }).click()
  await page.getByText('Upload a main image before saving the pack.').waitFor()
  assert.equal(writes.length, 2)
  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 900 })
    const dimensions = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: window.innerWidth }))
    assert(dimensions.page <= dimensions.viewport, `tester-pack form overflows at ${width}px: ${JSON.stringify(dimensions)}`)
  }
})

test('invalid and failed uploads preserve pack form data and avoid pack writes', { timeout: 60000 }, async t => {
  const fixture = await setup(t)
  const { page, writes } = fixture
  await page.getByRole('button', { name: 'Create pack' }).click()
  await page.getByLabel('Product name', { exact: true }).fill('Custom discovery')
  await page.getByLabel('Pack mode').selectOption('configurable')
  await page.getByRole('spinbutton', { name:/^Minimum tester units/ }).fill('5')
  await page.getByLabel('Choose Image to Upload').setInputFiles({ name: 'unsafe.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg/>') })
  await page.getByText('Only JPEG, PNG, and WebP images are supported.').waitFor()
  assert.equal(fixture.getUploads(), 0)
  await page.getByLabel('Choose Image to Upload').setInputFiles({ name: 'oversized.png', mimeType: 'image/png', buffer: Buffer.alloc(5 * 1024 * 1024 + 1) })
  await page.getByText('Image file exceeds the 5MB size limit.').waitFor()
  assert.equal(fixture.getUploads(), 0)
  fixture.fail()
  await page.getByLabel('Choose Image to Upload').setInputFiles(png())
  await page.getByText('Cloudinary is not configured on this server.').waitFor()
  assert.equal(await page.getByLabel('Product name', { exact: true }).inputValue(), 'Custom discovery')
  assert.equal(await page.getByRole('spinbutton', { name:/^Minimum tester units/ }).inputValue(), '5')
  assert.equal(writes.length, 0)
})

test('both pack modes limit staged uploads to one main and four gallery images', { timeout: 60000 }, async t => {
  const fixture = await setup(t)
  const { page, writes } = fixture
  for (const mode of ['fixed', 'configurable']) {
    await page.getByRole('button', { name: 'Create pack' }).click()
    await page.getByLabel('Product name', { exact: true }).fill(`${mode} discovery`)
    await page.getByLabel('URL slug', { exact: true }).fill(`${mode}-discovery`)
    await page.getByLabel('SKU', { exact: true }).fill(`RF-${mode}`)
    await page.getByLabel('Pack mode').selectOption(mode)
    if (mode === 'fixed') await page.getByLabel('Regular pack price').fill('3100')
    await page.getByLabel('Choose Image to Upload').setInputFiles(png('main.png'))
    await page.getByRole('region',{name:'Product Media',exact:true}).locator('input[type="file"][multiple]').setInputFiles([png('1.png'),png('2.png'),png('3.png')])
    await page.getByText('3 of 4 additional images').waitFor()
    const before = fixture.getUploads()
    await page.getByRole('region',{name:'Product Media',exact:true}).locator('input[type="file"][multiple]').setInputFiles([png('4.png'),png('5.png')])
    await page.getByText('Only 4 additional images are allowed.').waitFor()
    assert.equal(fixture.getUploads(),before)
    await page.getByRole('region',{name:'Product Media',exact:true}).locator('input[type="file"][multiple]').setInputFiles(png('4.png'))
    await page.getByText('4 of 4 additional images').waitFor()
    assert.equal(await page.getByRole('region',{name:'Product Media',exact:true}).locator('input[type="file"][multiple]').isDisabled(),true)
    await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button', { name: /^(Create Pack|Save Changes)$/ }).click()
    await page.getByRole('button', { name: 'Cancel' }).waitFor({state:'hidden'})
    assert.equal(writes.at(-1).product.gallery.length,4)
  }
})

test('tester-pack create and edit forms use one document scrollbar across pack modes and viewports', { timeout: 120000 }, async t => {
  const tester = { testerVariantId: '55555555-5555-4555-8555-555555555556', productId: '55555555-5555-4555-8555-555555555557', name: 'Fixture 5 ml Tester', sku: 'RF-FIXTURE-5', price: 300, regularPrice: 300, effectivePrice: 300, stockQuantity: 8, publicEligible: true }
  const { page, writes } = await setup(t, { testerOptions: [tester] })
  const checkLayout = async label => {
    for (const [width, height] of [[1440, 900], [1280, 720], [768, 900], [375, 812]]) {
      await page.setViewportSize({ width, height })
      const metrics = await page.evaluate(() => {
        const shell = document.querySelector('.rf-admin'), form = document.querySelector('form'), nav = document.querySelector('.rf-admin__sidebar-scroll')
        if (!(shell instanceof HTMLElement) || !(form instanceof HTMLFormElement) || !(nav instanceof HTMLElement)) throw Error('Admin form is missing')
        return { viewportWidth: innerWidth, viewportHeight: innerHeight, documentWidth: document.documentElement.scrollWidth,
          documentHeight: document.documentElement.scrollHeight, shellHeight: shell.clientHeight, shellContentHeight: shell.scrollHeight,
          shellOverflow: getComputedStyle(shell).overflowY, formBottom: form.getBoundingClientRect().bottom + scrollY,
          navOverflow: getComputedStyle(nav).overflowY }
      })
      assert(metrics.documentHeight > height, `${label}: document must scroll at ${width}px`)
      assert(metrics.shellContentHeight <= metrics.shellHeight + 1, `${label}: nested main scrollbar at ${width}px: ${JSON.stringify(metrics)}`)
      assert(metrics.formBottom <= metrics.documentHeight + 1, `${label}: form extends past document at ${width}px`)
      if (metrics.documentWidth > width) {
        const offenders = await page.evaluate(() => [...document.querySelectorAll('main *')].map(element => {
          const rect = element.getBoundingClientRect(), style = getComputedStyle(element)
          return { tag: element.tagName, className: typeof element.className === 'string' ? element.className : '',
            text: element.textContent?.trim().slice(0, 55), left: Math.round(rect.left), right: Math.round(rect.right),
            width: Math.round(rect.width), minWidth: style.minWidth, padding: style.padding, display: style.display,
            overflowX: style.overflowX, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth }
        }).filter(value => value.right > innerWidth + 1).sort((a, b) => b.right - a.right).slice(0, 15))
        console.log('TESTER_PACK_OVERFLOW_DIAGNOSTIC ' + JSON.stringify({ label, width, documentWidth: metrics.documentWidth, offenders }))
      }
      assert(metrics.documentWidth <= width, `${label}: horizontal overflow at ${width}px`)
      assert.equal(metrics.shellOverflow, 'visible')
      assert.equal(metrics.navOverflow, 'auto', 'sidebar retains independent scrolling')
      assert.equal(await page.getByAltText('Media preview').count(), 5, `${label}: all image previews remain rendered at ${width}px`)
      assert.equal(await page.getByText('Fixture 5 ml Tester', { exact: true }).isVisible(), true, `${label}: selected tester remains visible at ${width}px`)
      if (label.startsWith('fixed')) {
        assert.equal(await page.getByLabel('Regular pack price').isVisible(), true)
        assert.equal(await page.getByLabel('Sale start (ISO timestamp with UTC offset)').isVisible(), true)
      } else assert.equal(await page.getByRole('spinbutton', { name:/^Minimum tester units/ }).isVisible(), true)
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
      await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button', { name: /^(Create Pack|Save Changes)$/ }).focus()
      await page.keyboard.press('Shift+Tab')
      await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Cancel' && Math.round(document.activeElement.getBoundingClientRect().top) >= 0 && Math.round(document.activeElement.getBoundingClientRect().bottom) <= innerHeight)
      const focused = await page.evaluate(() => ({ scroll: scrollY, top: document.querySelector('.rf-admin header').getBoundingClientRect().top,
        button: document.activeElement?.textContent?.trim(), bottom: Math.round(document.activeElement?.getBoundingClientRect().bottom ?? Infinity) }))
      assert(focused.button === 'Cancel' && focused.bottom <= height, `${label}: Cancel is not reachable by keyboard at ${width}px: ${JSON.stringify(focused)}`)
      assert.equal(focused.top, 0, `${label}: sticky admin header moved at ${width}px`)
    }
  }
  for (const mode of ['fixed', 'configurable']) {
    await page.getByRole('button', { name: 'Create pack' }).click()
    await page.getByLabel('Product name', { exact: true }).fill(`${mode} discovery`)
    await page.getByLabel('URL slug', { exact: true }).fill(`${mode}-discovery`)
    await page.getByLabel('SKU', { exact: true }).fill(`RF-${mode}`)
    await page.getByLabel('Pack mode').selectOption(mode)
    if (mode === 'fixed') await page.getByLabel('Regular pack price').fill('3100')
    else await page.getByRole('spinbutton', { name:/^Minimum tester units/ }).fill('5')
    await page.getByLabel('Choose Image to Upload').setInputFiles(png(`${mode}-main.png`))
    await page.getByRole('region',{name:'Product Media',exact:true}).locator('input[type="file"][multiple]').setInputFiles([png('1.png'), png('2.png'), png('3.png'), png('4.png')])
    await page.getByAltText('Media preview').nth(4).waitFor()
    await page.getByRole('combobox',{name:'Select a tester',exact:true}).selectOption(tester.testerVariantId)
    await page.getByRole('button',{name:'Add Tester',exact:true}).click()
    await checkLayout(`${mode} create`)
    await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button', { name: /^(Create Pack|Save Changes)$/ }).click()
    await page.getByRole('button', { name: 'Cancel', exact: true }).waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: 'Edit' }).last().click()
    await page.getByAltText('Media preview').nth(4).waitFor()
    await checkLayout(`${mode} edit`)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  }
  assert.equal(writes.length, 2, 'only mocked pack saves should occur')
})
