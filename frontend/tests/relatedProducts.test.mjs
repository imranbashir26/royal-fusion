import assert from 'node:assert/strict'
import test from 'node:test'
import { mapProduct } from '../src/services/productionMappers.ts'
import { relatedProductsFor } from '../src/services/relatedProducts.ts'

const base = {
  commerce_kind: 'standard', price: 2500, main_image_url: '/fragrance.webp',
  category_name: 'Perfumes', scent_family: 'Woody', gender: 'Unisex',
  top_notes: ['Bergamot'], middle_notes: ['Rose'], base_notes: ['Oud'],
  occasion: ['Evening'],
}

function product(id, name, overrides = {}) {
  return mapProduct({ ...base, id, slug: id, name, ...overrides })
}

test('perfume recommendations include two relevant perfumes and matching tester and attar', () => {
  const opened = product('opened', 'Baraan')
  const similar = product('similar', 'Royal Woods')
  const other = product('other', 'Citrus Sky', { scent_family: 'Citrus', gender: 'Men', top_notes: [], middle_notes: [], base_notes: [] })
  const secondSimilar = product('second', 'Oud Night', { top_notes: ['Bergamot'] })
  const tester = product('tester', 'Baraan Tester', { commerce_kind: 'tester', category_name: 'Testers' })
  const fallbackTester = product('tester-fallback', 'Other Tester', { commerce_kind: 'tester', category_name: 'Testers' })
  const attar = product('attar', 'Baraan Attar', { category_name: 'Attars' })
  const fallbackAttar = product('attar-fallback', 'Other Attar', { category_name: 'Attars' })
  const result = relatedProductsFor(opened, [other, fallbackAttar, tester, secondSimilar, opened, fallbackTester, similar, attar])
  assert.deepEqual(result.map((item) => item.id), ['second', 'similar', 'tester', 'attar'])
  assert.equal(new Set(result.map((item) => item.id)).size, 4)
})

test('missing same-fragrance formats use relevant alternatives without duplicates', () => {
  const opened = product('opened', 'Baraan')
  const result = relatedProductsFor(opened, [
    opened,
    product('p1', 'Woody One'), product('p2', 'Woody Two'),
    product('t1', 'Woody Tester', { commerce_kind: 'tester', category_name: 'Testers' }),
    product('a1', 'Woody Attar', { category_name: 'Attars' }),
  ])
  assert.deepEqual(result.map((item) => item.id).sort(), ['a1', 'p1', 'p2', 't1'])
})
