import type { Product } from '../types'

export type HighlightFilter = 'none' | 'best' | 'new' | 'rating'

export function highlightFilterFromParams(params: URLSearchParams): HighlightFilter {
  if (params.get('best') === 'true') return 'best'
  if (params.get('new') === 'true') return 'new'
  if (params.get('rating') === '4.8') return 'rating'
  return 'none'
}

export function catalogRouteCategory(value: string | null): string {
  const category = value?.trim().toLowerCase().replace(/[\s_]+/g, '-') ?? ''
  if (['all', 'perfume', 'perfumes', 'eau-de-parfum', 'extrait-de-parfum'].includes(category)) return 'perfumes'
  if (['attar', 'attars'].includes(category)) return 'attars'
  if (['tester', 'testers'].includes(category)) return 'testers'
  if (['gift-set', 'gift-sets'].includes(category)) return 'gift-sets'
  return category || 'perfumes'
}

export function matchesCatalogFacets(product: Product, options: {
  category: string
  gender: string
  highlight: HighlightFilter
  attarsOnly: boolean
}): boolean {
  const category = catalogRouteCategory(options.category)
  const productCategory = catalogRouteCategory(product.category)
  const matchesCategory = category === 'testers'
    ? product.commerceKind === 'tester'
    : product.commerceKind !== 'tester' && category === productCategory
  return matchesCategory
    && (options.gender === 'All' || product.gender === options.gender)
    && (options.highlight !== 'best' || product.isBestSeller)
    && (options.highlight !== 'new' || product.isNewArrival === true)
    && (options.highlight !== 'rating' || product.rating !== null && product.rating >= 4.8)
    && (!options.attarsOnly || product.isAttar)
}

export function compareNewArrivals(a: Product, b: Product): number {
  return Number(b.isNewArrival === true) - Number(a.isNewArrival === true) || b.id.localeCompare(a.id)
}
