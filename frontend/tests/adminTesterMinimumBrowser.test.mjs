import assert from 'node:assert/strict'
import test from 'node:test'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'
import { createPackSchema, updatePackSchema } from '../../backend/server/schemas/testerCatalog.js'

const admin = permissions => ({ session: {
  authenticated: true, csrfToken: 'fixture-csrf',
  identity: { id: 'admin-fixture', email: 'admin@example.invalid', emailVerified: true },
  administrator: { userId: 'admin-fixture', name: 'Admin Fixture', role: 'Admin', roleKey: 'admin', permissions },
} })
const packId = '55555555-5555-4555-8555-555555555555'
const packDto = () => ({
  id: packId, name: 'Discovery', slug: 'discovery', sku: 'RF-DISCOVERY', image: '/discovery.webp', gallery: [],
  description: '', shortDescription: '', scentFamily: 'Discovery', categoryId: null, status: 'Draft', active: false,
  mode: 'configurable', catalogRevision: '1', definitionRevision: '1', minimumUnits: 2, maximumUnits: null,
  fixedRegularPrice: null, fixedSalePrice: null, fixedSaleStartsAt: null, fixedSaleEndsAt: null,
  manualAvailable: true, available: false, availablePackCount: null, components: [], allowedVariants: [],
  diagnostics: { structurallyComplete: false, hiddenOrInactiveCount: 0 },
})

async function setup(t, permissions = ['*']) {
  const {page} = await pageFixture(t, {admin: admin(permissions)})
  page.setDefaultTimeout(15000)
  let saved = null
  const writes = []
  await page.route('https://res.cloudinary.com/**', route => route.fulfill({status:200,contentType:'image/png',body:Buffer.from([137,80,78,71,13,10,26,10])}))
  await page.route('**/api/v1/admin/media**', route => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('/staged/claim') || path.endsWith('/staged')) return route.fulfill({json:{data:{success:true}}})
    return route.fulfill({status:201,json:{data:{secureUrl:'https://res.cloudinary.com/demo/image/upload/discovery.webp',uploadToken:'fixture-token',mediaType:'main',productId:null}}})
  })
  await page.route('**/api/v2/admin/tester-packs**', route => {
    const request = route.request(), path = new URL(request.url()).pathname
    if(path.endsWith('/tester-options')) return route.fulfill({json:{data:[]}})
    if(request.method()==='GET' && path.endsWith('/tester-packs')) return route.fulfill({json:{data:{items:saved?[saved]:[],totalPages:1}}})
    if(request.method()==='GET') return route.fulfill({json:{data:saved}})
    const body=request.postDataJSON()
    writes.push({method:request.method(),body,csrf:request.headers()['x-rf-csrf']})
    assert.equal((request.method()==='POST'?createPackSchema:updatePackSchema).safeParse(body).success,true)
    saved={...packDto(),...saved,...body.product,
      minimumUnits:body.definition.minimumUnits,maximumUnits:body.definition.maximumUnits,
      definitionRevision:String(Number(saved?.definitionRevision??0)+1)}
    return route.fulfill({json:{data:saved}})
  })
  return {page,writes,getSaved:()=>saved,setSaved:value=>{saved=value}}
}

test('admin creates, edits and reloads per-pack minimums with isolated API fixtures', {timeout:60000}, async t => {
  const {page,writes,getSaved,setSaved}=await setup(t)
  await page.goto(`${origin}/admin/tester-packs`)
  await page.getByRole('button',{name:'Create pack'}).click()
  await page.getByLabel('Pack mode').selectOption('configurable')
  const minimum=page.getByRole('spinbutton',{name:/^Minimum tester units/})
  assert.equal(await minimum.inputValue(),'2')
  await page.getByLabel('Product name',{exact:true}).fill('Discovery')
  await page.getByLabel('URL slug',{exact:true}).fill('discovery')
  await page.getByLabel('SKU',{exact:true}).fill('RF-DISCOVERY')
  await page.getByLabel('Choose Image to Upload').setInputFiles({name:'discovery.png',mimeType:'image/png',buffer:Buffer.from([137,80,78,71,13,10,26,10])})
  await page.getByAltText('Media preview').waitFor()
  await minimum.fill('')
  await page.getByText('Minimum tester units required must be a whole number of 2 or more.').waitFor()
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button',{name:/^(Create Pack|Save Changes)$/}).click()
  assert.equal(writes.length,0)
  await minimum.fill('2.5')
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button',{name:/^(Create Pack|Save Changes)$/}).click()
  assert.equal(writes.length,0)
  await minimum.fill('3')
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button',{name:/^(Create Pack|Save Changes)$/}).click()
  await page.getByRole('button',{name:'Edit'}).waitFor()
  assert.equal(writes.length,1)
  assert.equal(writes[0].body.definition.minimumUnits,3)
  assert.equal(writes[0].csrf,'fixture-csrf')
  assert.equal(getSaved().minimumUnits,3)

  await page.getByRole('button',{name:'Edit'}).click()
  assert.equal(await minimum.inputValue(),'3')
  await minimum.fill('5')
  await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button',{name:/^(Create Pack|Save Changes)$/}).click()
  await page.getByRole('button',{name:'Edit'}).waitFor()
  assert.equal(writes.length,2)
  assert.equal(writes[1].method,'PATCH')
  assert.equal(writes[1].body.definition.minimumUnits,5)
  assert.equal(writes[1].body.expectedDefinitionRevision,'1')
  assert.equal(getSaved().minimumUnits,5)
  await page.getByRole('button',{name:'Edit'}).click()
  assert.equal(await minimum.inputValue(),'5')
  await page.getByRole('button',{name:'Cancel'}).click()

  setSaved({...getSaved(),minimumUnits:null})
  await page.getByRole('button',{name:'Edit'}).click()
  assert.equal(await minimum.inputValue(),'2','legacy missing minimum loads as 2')
})

test('read-only administrator can view the minimum but cannot save it', {timeout:60000}, async t => {
  const {page,writes,setSaved}=await setup(t,['products.read'])
  setSaved({...packDto(),minimumUnits:5})
  await page.goto(`${origin}/admin/tester-packs`)
  assert.equal(await page.getByRole('button',{name:'Create pack'}).count(),0)
  await page.getByRole('button',{name:'View'}).click()
  assert.equal(await page.getByRole('spinbutton',{name:/^Minimum tester units/}).inputValue(),'5')
  assert.equal(await page.getByRole('spinbutton',{name:/^Minimum tester units/}).isDisabled(),true)
  assert.equal(await page.getByRole('form',{name:'Tester pack editor'}).getByRole('button',{name:/^(Create Pack|Save Changes)$/}).count(),0)
  assert.deepEqual(writes,[])
})
