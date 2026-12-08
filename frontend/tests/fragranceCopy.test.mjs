import assert from 'node:assert/strict'
import test from 'node:test'
import { applyFragranceCopy, eligibleFragrance, fragranceCopyFields, fragranceSourceLabel, planFragranceCopy } from '../src/services/fragranceCopyContract.ts'
import { toProductPayload } from '../src/services/adminProductContract.ts'
import { createProductSchema, productMetadataIssues } from '../../backend/server/schemas/productAdmin.js'

const id = '10000000-0000-4000-8000-000000000001'
const source = { id, commerceKind: 'standard', name: 'Baraan', sku: 'B-50', bottleSize: '50 ml',
  scentFamily: 'Woody', gender: 'Unisex', inspiredBy: 'Original impression',
  notes: { top: ['Bergamot'], middle: ['Rose'], base: ['Musk'] }, occasion: ['Daily / Office'],
  shortDescription: 'Source short', description: 'Source full', longevity: 'Source longevity', concentration: 'EDP',
  price: 9000, salePrice: 8000, stockQuantity: 99, image: '/source.webp' }
const destination = { commerceKind: 'standard', name: 'New Baraan', slug: 'new-baraan', sku: 'B-NEW',
  price: 1200, salePrice: null, stockQuantity: 4, bottleSize: '10 ml', image: '/new.webp', gallery: [],
  notes: { top: [], middle: ['Jasmine'], base: ['Amber'] }, occasion: [], gender: 'Men',
  scentFamily: '', description: 'Typed full', shortDescription: 'Typed short', longevity: 'Typed longevity', concentration: 'Oil',
  cardImage: '/card.webp', cardHoverImage: '/hover.webp', status: 'Draft', isFeatured: false, variations: [],
  seoTitle: 'New SEO', testerAvailable: false }
const defaults = fragranceCopyFields.filter(field => field.defaultSelected).map(field => field.path)
const all = fragranceCopyFields.map(field => field.path)

test('eligible sources use existing standard, tester and Attar representations; packs and non-fragrances are excluded', () => {
  for (const product of [source, { ...source, commerceKind: 'tester' }, { ...source, isAttar: true }, { ...source, category: 'Attars' }]) assert.equal(eligibleFragrance(product), true)
  for (const patch of [{ commerceKind: 'tester_pack' }, { commerceKind: 'gift' }, { scentFamily: '' }, { id: 'invalid' }]) assert.equal(eligibleFragrance({ ...source, ...patch }), false)
  assert.match(fragranceSourceLabel(source), /Baraan.*Perfume.*50 ml.*B-50/)
  assert.match(fragranceSourceLabel({ ...source, category: 'Attar' }), /Attar/)
  assert.match(fragranceSourceLabel({ ...source, commerceKind: 'tester' }), /Tester/)
})

test('the allowlist copies selected fields, deep copies notes, and preserves product identity, commerce and media', () => {
  const before = structuredClone(destination), original = structuredClone(source)
  const plan = planFragranceCopy(source, destination, ['notes.top', 'scentFamily', 'price', 'id', 'image', 'sourceProductId'])
  assert.deepEqual(plan.overwrites, [])
  const copied = applyFragranceCopy(destination, plan)
  assert.deepEqual(copied, { ...destination, scentFamily: 'Woody', notes: { ...destination.notes, top: ['Bergamot'] } })
  copied.notes.top.push('Lemon')
  assert.deepEqual(source, original)
  assert.deepEqual(destination, before)
  assert.deepEqual(productMetadataIssues(copied), [])
})

test('descriptions and formulation details require explicit selection and stay editable', () => {
  const copied = applyFragranceCopy(destination, planFragranceCopy(source, destination, defaults))
  for (const field of ['shortDescription', 'description', 'longevity', 'concentration']) assert.equal(copied[field], destination[field])
  const optional = applyFragranceCopy(destination, planFragranceCopy(source, destination, all))
  for (const field of ['shortDescription', 'description', 'longevity', 'concentration']) assert.equal(optional[field], source[field])
  optional.description = 'Reviewed for this formulation'
  assert.equal(source.description, 'Source full')
})

test('empty and identical source values never erase destination fields or require overwrite confirmation', () => {
  const plan = planFragranceCopy({ ...source, inspiredBy: '  ', gender: null, description: '', notes: { top: [], middle: ['Jasmine'] }, occasion: [] }, destination, all)
  assert.equal(plan.values.some(field => ['inspiredBy', 'gender', 'description', 'notes.top', 'notes.middle', 'occasion'].includes(field.path)), false)
  assert.equal(plan.overwrites.includes('Middle notes'), false)
})

test('overwrite plans identify only nonempty changed selected fields; not applying a canceled plan preserves all data', () => {
  const before = structuredClone(destination)
  const plan = planFragranceCopy(source, destination, ['notes.middle', 'notes.top', 'description'])
  assert.deepEqual(plan.overwrites, ['Middle notes', 'Full description'])
  assert.deepEqual(destination, before)
})

test('invalid source metadata is skipped as a whole without truncation or loss of legacy destination values', () => {
  const legacy = 'Long legitimate legacy value beyond thirty characters'
  for (const invalid of [['🌹'.repeat(31)], [' Rose '], ['Rose, Jasmine'], ['Rose', 'rose'], [1], [''], Array.from({ length: 31 }, (_, i) => `N${i}`), 'Rose']) {
    const target = { ...destination, notes: { ...destination.notes, top: [legacy] } }
    const plan = planFragranceCopy({ ...source, notes: { top: invalid } }, target, ['notes.top', 'scentFamily'])
    assert.equal(plan.warnings.length, 1)
    assert.deepEqual(applyFragranceCopy(target, plan).notes.top, [legacy])
    assert.equal(applyFragranceCopy(target, plan).scentFamily, 'Woody')
  }
  const unicode = planFragranceCopy({ ...source, occasion: ['🌹'.repeat(30)] }, destination, ['occasion'])
  assert.equal(unicode.warnings.length, 0)
  assert.equal(unicode.values[0].value[0], '🌹'.repeat(30))
  for (const patch of [{ gender: 'Unknown' }, { description: 'a'.repeat(20001) }, { concentration: 'a'.repeat(81) }]) {
    const plan = planFragranceCopy({ ...source, ...patch }, destination, Object.keys(patch))
    assert.equal(plan.values.length, 0)
    assert.equal(plan.warnings.length, 1)
  }
})

test('tester linking is explicit, standard-only, independent of source inventory and never replaces an existing relationship', () => {
  const target = { ...destination, commerceKind: 'tester', bottleSize: '5 ml', sourceProductId: null }
  assert.equal(planFragranceCopy(source, target, defaults).sourceProductId, undefined)
  const plan = planFragranceCopy(source, target, defaults, true)
  assert.equal(plan.sourceProductId, id)
  const copied = applyFragranceCopy(target, plan)
  for (const key of ['sku', 'price', 'stockQuantity', 'image', 'bottleSize', 'testerAvailable']) assert.equal(copied[key], target[key])
  const priorId = '20000000-0000-4000-8000-000000000001'
  const existing = { ...target, sourceProductId: priorId }
  const preserved = planFragranceCopy(source, existing, defaults, true)
  assert.equal(preserved.sourceProductId, undefined)
  assert.match(preserved.warnings[0], /unchanged/)
  assert.equal(applyFragranceCopy(existing, plan).sourceProductId, priorId)
  assert.equal(planFragranceCopy({ ...source, commerceKind: 'tester', sourceProductId: priorId }, target, defaults, true).sourceProductId, undefined)
  for (const standard of [destination, { ...destination, isAttar: true }]) assert.equal(planFragranceCopy(source, standard, defaults, true).sourceProductId, undefined)
  assert.throws(() => planFragranceCopy(source, { ...target, id }, defaults, true), /different/)
  assert.throws(() => planFragranceCopy({ ...source, commerceKind: 'tester_pack' }, target, defaults), /eligible/)
})

test('copied perfume, tester and Attar forms retain the production create payload contract', () => {
  for (const target of [destination, { ...destination, commerceKind: 'tester', bottleSize: '5 ml', sourceProductId: null }, { ...destination, isAttar: true }]) {
    const copied = applyFragranceCopy(target, planFragranceCopy(source, target, all, true))
    const payload = toProductPayload(copied)
    const parsed = createProductSchema.safeParse(payload)
    assert.equal(parsed.success, true, JSON.stringify(parsed.error))
    assert.equal(payload.name, target.name)
    assert.equal(payload.sku, target.sku)
    assert.equal(payload.price, target.price)
    assert.equal(payload.stockQuantity, target.stockQuantity)
    assert.equal(payload.image, target.image)
    assert.equal(Object.hasOwn(payload, 'id'), false)
  }
})
