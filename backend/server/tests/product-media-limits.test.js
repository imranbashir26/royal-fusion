import assert from 'node:assert/strict'
import test from 'node:test'
import { createProductSchema } from '../schemas/productAdmin.js'
import { distinctProductImages, productImageLimitError, productMediaLimits } from '../utils/productMediaLimits.js'

const url = (number) => `/images/${number}.webp`
const base = { name: 'Limit Test', slug: 'limit-test', sku: 'RF-LIMIT', price: 1000, scentFamily: 'Fresh' }

test('media allowances match all commerce kinds', () => {
  assert.deepEqual(productMediaLimits('standard'), { images: 10, videos: 2 })
  assert.deepEqual(productMediaLimits('tester'), { images: 5, videos: 1 })
  assert.deepEqual(productMediaLimits('tester_pack'), { images: 5, videos: 1 })
})

test('image references count distinct saved URLs across main, gallery, card and hover', () => {
  const media = { image: url(1), gallery: [url(1), url(2), url(3)], cardImage: url(2), cardHoverImage: url(4) }
  assert.equal(distinctProductImages(media).size, 4)
  assert.equal(productImageLimitError('tester_pack', media), null)
  assert.match(productImageLimitError('tester_pack', { ...media, cardHoverImage: url(6), gallery: [...media.gallery, url(5), url(7)] }), /at most 5 distinct images/)
})

test('standard product schema accepts ten distinct images and rejects eleven', () => {
  const exactlyTen = { ...base, image: url(1), gallery: Array.from({ length: 7 }, (_, index) => url(index + 2)), cardImage: url(9), cardHoverImage: url(10) }
  assert.equal(createProductSchema.safeParse(exactlyTen).success, true)
  assert.equal(createProductSchema.safeParse({ ...exactlyTen, gallery: [...exactlyTen.gallery, url(11)] }).success, false)
  assert.equal(createProductSchema.safeParse({ ...exactlyTen, cardImage: url(1) }).success, true)
})
