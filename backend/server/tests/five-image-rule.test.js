import assert from 'node:assert/strict'
import test from 'node:test'
import { createProductSchema } from '../schemas/productAdmin.js'
import { createPackSchema } from '../schemas/testerCatalog.js'
import { fiveImageCollectionError, imageFieldsChanged } from '../utils/fiveImageCollection.js'
import { ProductAdminService } from '../services/productAdminService.js'
import { TesterCatalogService } from '../services/testerCatalogService.js'

const urls = ['main', 'one', 'two', 'three', 'four', 'five'].map(name => `/images/${name}.webp`)

test('one main and four distinct gallery images are the tester and pack limit', () => {
  assert.equal(fiveImageCollectionError(urls[0], []), null)
  assert.equal(fiveImageCollectionError(urls[0], urls.slice(1, 5)), null)
  assert.match(fiveImageCollectionError(urls[0], urls.slice(1)), /at most four/)
  assert.match(fiveImageCollectionError(urls[0], [urls[0]]), /distinct/)
  assert.match(fiveImageCollectionError(urls[0], [urls[1], urls[1]]), /distinct/)
  assert.equal(createProductSchema.safeParse({commerceKind:'tester',name:'Tester',slug:'tester',sku:'T-1',price:100,scentFamily:'Floral',image:urls[0],gallery:urls.slice(1,5)}).success,true)
  assert.equal(createProductSchema.safeParse({commerceKind:'tester',name:'Tester',slug:'tester',sku:'T-1',price:100,scentFamily:'Floral',image:urls[0],gallery:urls.slice(1)}).success,false)
  for (const mode of ['fixed', 'configurable']) {
    const definition = mode === 'fixed' ? {mode,fixedRegularPrice:500} : {mode,minimumUnits:2}
    const product = {name:'Pack',slug:'pack',sku:'P-1',image:urls[0],gallery:urls.slice(1,5),scentFamily:'Floral'}
    assert.equal(createPackSchema.safeParse({product,definition}).success,true)
    assert.equal(createPackSchema.safeParse({product:{...product,gallery:urls.slice(1)},definition}).success,false)
  }
})

test('unchanged legacy images may accompany metadata edits; image changes require validation', () => {
  const existing = {image:urls[0],gallery:urls.slice(1)}
  assert.equal(imageFieldsChanged({name:'New name'},existing),false)
  assert.equal(imageFieldsChanged({gallery:urls.slice(1,5)},existing),true)
})

test('both revisioned save services reject a sixth image before a database write', async () => {
  const scheduling = { assertAllowed: async () => {} }
  const existing = { image: urls[0], gallery: urls.slice(1, 5), catalogRevision: '2', definitionRevision: '3' }
  const actor = { userId: 'fixture', requestId: 'fixture' }
  const product = new ProductAdminService(null, console, { saleScheduling: scheduling })
  await assert.rejects(() => product.saveTester('fixture', { gallery: urls.slice(1) }, actor, existing), error => error.code === 'INVALID_TESTER_IMAGES')
  const packs = new TesterCatalogService(null, console, { saleScheduling: scheduling })
  packs.get = async () => existing
  await assert.rejects(() => packs.save('fixture', {
    product: { gallery: urls.slice(1) }, definition: {}, expectedRevision: '2', expectedDefinitionRevision: '3',
  }, actor), error => error.code === 'INVALID_PACK_IMAGES')
})
