import assert from 'node:assert/strict'
import test from 'node:test'
import { fiveImageCollectionError } from '../src/services/fiveImageCollection.ts'
import { toPackPayload } from '../src/services/testerPackContract.ts'

const images = ['main', 'one', 'two', 'three', 'four', 'five'].map(name => `/images/${name}.webp`)
const draft = mode => ({id:null,name:'Pack',slug:'pack',sku:'P-1',image:images[0],gallery:'',description:'',shortDescription:'',scentFamily:'Floral',categoryId:'',status:'Draft',mode,regular:'500',sale:'',minimum:'2',maximum:'',manualAvailable:true,members:[]})

test('five-image cap and duplicate checks apply to fixed and configurable packs', () => {
  assert.equal(fiveImageCollectionError(images[0], []), null)
  assert.equal(fiveImageCollectionError(images[0], images.slice(1,5)), null)
  assert.match(fiveImageCollectionError(images[0], images.slice(1)), /at most four/)
  assert.match(fiveImageCollectionError(images[0], [images[0]]), /distinct/)
  assert.match(fiveImageCollectionError(images[0], [images[1],images[1]]), /distinct/)
  for (const mode of ['fixed','configurable']) {
    assert.deepEqual(toPackPayload({...draft(mode),gallery:images.slice(1,5).join('\n')}).product.gallery,images.slice(1,5))
    assert.throws(() => toPackPayload({...draft(mode),gallery:images.slice(1).join('\n')}), /at most four/)
  }
})

test('legacy over-limit galleries remain intact for metadata edits but changes require correction', () => {
  const current = {...draft('fixed'),id:'existing',originalImage:images[0],originalGallery:images.slice(1),gallery:images.slice(1).join('\n')}
  assert.deepEqual(toPackPayload({...current,name:'Renamed'}).product.gallery,images.slice(1))
  assert.throws(() => toPackPayload({...current,gallery:images.slice(1).reverse().join('\n')}),/at most four/)
})
