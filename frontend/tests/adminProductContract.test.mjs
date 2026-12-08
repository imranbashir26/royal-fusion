import assert from 'node:assert/strict'
import test from 'node:test'
import { createProductSchema, updateProductSchema } from '../../backend/server/schemas/productAdmin.js'
import { productMetadataIssues } from '../../backend/server/schemas/productAdmin.js'
import { ProductAdminService } from '../../backend/server/services/productAdminService.js'
import { productErrorMessage, toProductPayload } from '../src/services/adminProductContract.ts'

test('existing product form maps to the production create contract and preserves card presentation', () => {
  const payload = toProductPayload({
    id: 'read-only-id', name: 'Royal Oud', slug: 'Royal Oud', sku: 'RF-101',
    price: 3500, salePrice: '', oldPrice: '', stockQuantity: 5,
    categoryId: '', category: 'Old prototype category',
    scentFamily: 'Oud', notes: { top: ['Saffron'], middle: ['Rose'], base: ['Oud'] },
    image: '', gallery: ['https://cdn.example.com/main.webp'],
    cardImage: '/cards/bottle.webp', cardHoverImage: 'https://cdn.example.com/hover.webp',
    cardBackgroundColor: '#6B2A3C', status: 'Draft',
    active: false, rating: 4.8, contactReceiverEmail: 'private@example.com',
  })
  assert.equal(payload.image, 'https://cdn.example.com/main.webp')
  assert.equal(payload.categoryId, null)
  assert.equal(payload.salePrice, null)
  assert.equal(payload.oldPrice, null)
  assert.equal(payload.cardImage, '/cards/bottle.webp')
  assert.equal(payload.cardHoverImage, 'https://cdn.example.com/hover.webp')
  assert.equal(payload.cardBackgroundColor, '#6B2A3C')
  assert.equal(Object.hasOwn(payload, 'id'), false)
  assert.equal(Object.hasOwn(payload, 'category'), false)
  assert.equal(Object.hasOwn(payload, 'rating'), false)
  assert.equal(Object.hasOwn(payload, 'contactReceiverEmail'), false)
  assert.equal(createProductSchema.safeParse(payload).success, true)
})

test('edited product DTO strips read-only columns while retaining valid update values', () => {
  const payload = toProductPayload({
    id: 'uuid-from-server', name: 'Updated Oud', price: 4100,
    stockQuantity: 0, status: 'Published', cardImage: '/cards/updated.webp',
    cardBackgroundColor: '#E7C78F', category: 'Attars',
    publishedAt: '2026-01-01', createdAt: '2026-01-01', updatedAt: '2026-01-01',
  })
  assert.equal(updateProductSchema.safeParse(payload).success, true)
  assert.equal(payload.stockQuantity, 0)
  assert.equal(Object.hasOwn(payload, 'publishedAt'), false)
  assert.equal(Object.hasOwn(payload, 'updatedAt'), false)
})

test('product errors explain duplicate identities, session and permission failures', () => {
  const failure = (status, code) => Object.assign(new Error('Server detail'), { status, code })
  assert.match(productErrorMessage(failure(409, 'PRODUCT_CONFLICT')), /slug or SKU already exists/i)
  assert.match(productErrorMessage(failure(401, 'AUTH_REQUIRED')), /sign in again/i)
  assert.match(productErrorMessage(failure(403, 'PERMISSION_DENIED')), /permission/i)
  assert.match(productErrorMessage(failure(403, 'CSRF_INVALID')), /refresh the page/i)
  assert.match(productErrorMessage(failure(404, 'PRODUCT_NOT_FOUND')), /no longer exists/i)
  assert.match(productErrorMessage(failure(400, 'INVALID_CATEGORY')), /category/i)
  assert.match(productErrorMessage(failure(500, 'PRODUCT_SERVICE_ERROR')), /unavailable/i)
})

test('new occasion and note values use Unicode character limits and preserve the existing array contract', () => {
  const base = { name: 'Royal Oud', slug: 'royal-oud', sku: 'RF-101', price: 3500,
    scentFamily: 'Oud', image: '/main.webp' }
  const thirty = '🌹'.repeat(30)
  const good = { ...base, occasion: [thirty], notes: { top: [thirty], middle: ['Rose'], base: ['Musk'] } }
  assert.equal(createProductSchema.safeParse(good).success, true)
  assert.equal(productMetadataIssues(good).length, 0)
  for (const invalid of ['🌹'.repeat(31), '', 'Rose, Jasmine', ' Rose ']) {
    assert.equal(createProductSchema.safeParse({ ...base, occasion: [invalid] }).success, false, invalid)
    assert.equal(createProductSchema.safeParse({ ...base, notes: { top: [invalid], middle: [], base: [] } }).success, false, invalid)
  }
  assert.equal(createProductSchema.safeParse({ ...base, occasion: ['Rose', 'rose'] }).success, false)
  assert.equal(createProductSchema.safeParse({ ...base, notes: { top: [], middle: ['Rose', 'rose'], base: [] } }).success, false)
  assert.equal(createProductSchema.safeParse({ ...base, occasion: Array.from({length: 31}, (_, i) => `Day ${i}`) }).success, false)
})

test('unchanged long saved metadata survives update validation; changed long and duplicate values are rejected before persistence', async () => {
  const legacy = `  ${'L'.repeat(81)}  `
  const existing = { commerceKind: 'standard', catalogRevision: '7', notes: {top: [legacy], middle: [], base: []}, occasion: [legacy] }
  const calls = []
  const service = new ProductAdminService({rpc: async (...args) => { calls.push(args); return {data: null, error: null} }}, console,
    {saleScheduling: {assertAllowed: async () => {}}})
  service.get = async () => existing
  const unchanged = {expectedRevision: '7', name: 'Edited name', notes: {top: [legacy], middle: [], base: []}, occasion: [legacy]}
  assert.equal(updateProductSchema.safeParse(unchanged).success, true)
  assert.deepEqual(productMetadataIssues(unchanged, existing), [])
  await assert.rejects(() => service.update('fixture-product', unchanged, {}), {code: 'PRODUCT_NOT_FOUND'})
  assert.equal(calls.length, 1, 'unrelated metadata update reaches the existing persistence path')
  for (const changed of [
    {...unchanged, occasion: ['X'.repeat(31)]},
    {...unchanged, notes: {top: [legacy, 'N'.repeat(31)], middle: [], base: []}},
    {...unchanged, notes: {top: [legacy], middle: ['Rose', 'rose'], base: []}},
  ]) {
    assert.equal(updateProductSchema.safeParse(changed).success, true)
    await assert.rejects(() => service.update('fixture-product', changed, {}), {code: 'INVALID_PRODUCT_METADATA'})
  }
  assert.equal(calls.length, 1, 'invalid new values never reach persistence')
})
