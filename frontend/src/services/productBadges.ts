import type { Product } from '../types'

/** One badge per card: an explicit custom label takes priority over saved flags. */
export function primaryProductBadge(product: Product): string {
  const custom = product.badge.trim()
  if (custom && (custom.toLowerCase() !== 'featured' || product.isFeatured)) return custom
  if (product.isBestSeller) return 'Best Seller'
  if (product.isNewArrival) return 'New Arrival'
  return product.isFeatured ? 'Featured' : ''
}
