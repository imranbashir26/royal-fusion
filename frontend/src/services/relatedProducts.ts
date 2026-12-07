import type { Product } from '../types'
import { catalogRouteCategory } from './catalogFacets.ts'

function fragranceName(name: string): string {
  return name.toLowerCase().replace(/\s+(tester|attar)$/i, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

function formatOf(product: Product): 'perfume' | 'tester' | 'attar' | 'other' {
  if (product.commerceKind === 'tester') return 'tester'
  if (product.isAttar || catalogRouteCategory(product.category) === 'attars') return 'attar'
  return catalogRouteCategory(product.category) === 'perfumes' ? 'perfume' : 'other'
}

function relevance(opened: Product, candidate: Product): number {
  const openedNotes = new Set([...opened.notes.top, ...opened.notes.middle, ...opened.notes.base].map((note) => note.toLowerCase()))
  const sharedNotes = [...candidate.notes.top, ...candidate.notes.middle, ...candidate.notes.base]
    .filter((note) => openedNotes.has(note.toLowerCase())).length
  const sharedOccasions = candidate.occasion.filter((occasion) => opened.occasion.includes(occasion)).length
  return (fragranceName(candidate.name) === fragranceName(opened.name) ? 1000 : 0)
    + (candidate.scentFamily === opened.scentFamily ? 100 : 0)
    + (candidate.gender === opened.gender ? 30 : 0)
    + sharedNotes * 10
    + sharedOccasions * 8
    + (candidate.isBestSeller ? 2 : 0)
    + (candidate.isFeatured ? 1 : 0)
}

/** Prefer the same fragrance across formats, then rank alternatives by catalog details. */
export function relatedProductsFor(opened: Product, products: Product[]): Product[] {
  const candidates = products.filter((candidate) => candidate.id !== opened.id)
  const rank = (format: ReturnType<typeof formatOf>) => candidates
    .filter((candidate) => formatOf(candidate) === format)
    .sort((a, b) => relevance(opened, b) - relevance(opened, a) || a.name.localeCompare(b.name))

  if (formatOf(opened) !== 'perfume') return candidates
    .sort((a, b) => relevance(opened, b) - relevance(opened, a) || a.name.localeCompare(b.name))
    .slice(0, 4)

  const selected = [...rank('perfume').slice(0, 2), ...rank('tester').slice(0, 1), ...rank('attar').slice(0, 1)]
  if (selected.length === 4) return selected
  const used = new Set(selected.map((candidate) => candidate.id))
  return [...selected, ...candidates
    .filter((candidate) => !used.has(candidate.id))
    .sort((a, b) => relevance(opened, b) - relevance(opened, a) || a.name.localeCompare(b.name))
    .slice(0, 4 - selected.length)]
}
