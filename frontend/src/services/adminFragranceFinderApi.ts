import type { FinderPreference, FinderPreferenceKey } from '../types'
import { adminAuthClient } from './adminAuthClient'

export interface AdminFinderPreference extends FinderPreference {
  id: string
  active: boolean
  createdAt: string
  updatedAt: string
  assignedProduct?: FinderProduct | null
}
export interface FinderProduct {
  id: string; name: string; sku: string; size: string; scentFamily: string; image: string;
  type: 'perfume' | 'attar' | 'tester' | 'unsupported'; status: string; active: boolean; assignmentEligible: boolean;
  effectivePrice: number | null; pricingAt: string | null; validUntil: string | null;
  availability: 'available' | 'out_of_stock' | 'unavailable' | 'unknown';
}
export interface FinderProductPage { items: FinderProduct[]; total: number; page: number; pageSize: number }
export interface FinderProductFilters { search: string; type: 'perfume' | 'attar' | 'tester' | 'all'; page: number; pageSize: number }

const basePath = '/v1/admin/fragrance-finder'

export const adminFragranceFinderApi = {
  list(signal?: AbortSignal) {
    return adminAuthClient.protectedRequest<AdminFinderPreference[]>(basePath, { signal })
  },
  eligibleProducts() {
    return adminAuthClient.protectedRequest<Array<{ id: string; name: string }>>(`${basePath}/products`)
  },
  searchProducts(filters: FinderProductFilters, signal?: AbortSignal) {
    return adminAuthClient.protectedRequest<FinderProductPage>(`${basePath}/products?${new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, String(value)]))}`, { signal })
  },
  update(key: FinderPreferenceKey, productId: string | null, active: boolean, expectedUpdatedAt?: string) {
    return adminAuthClient.protectedRequest<AdminFinderPreference>(`${basePath}/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ productId, active, ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}) }),
    })
  },
}
