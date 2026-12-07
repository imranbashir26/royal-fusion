import { adminAuthClient } from './adminAuthClient'
import type { AdminReview, ReviewProductPage } from './adminReviewsApi'

export interface CuratedReview extends AdminReview { eligible: boolean; displayed: boolean; eligibilityReason: string | null }
export interface TestimonialFilters {
  page: number; pageSize: number; search: string; productId?: string; rating?: number
  featured: 'all' | 'featured' | 'not_featured'; sort: 'newest' | 'oldest' | 'rating_high' | 'rating_low'
}
export interface TestimonialPage {
  items: CuratedReview[]; total: number; page: number; pageSize: number
  summary: { eligible: number; featured: number; notFeatured: number; displayed: number }
}
const base = '/v1/admin/testimonials'
export const adminTestimonialsApi = {
  list(filters: TestimonialFilters, signal?: AbortSignal) {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]))
    return adminAuthClient.protectedRequest<TestimonialPage>(`${base}?${query}`, { signal, cache: 'no-store' })
  },
  get(id: string, signal?: AbortSignal) { return adminAuthClient.protectedRequest<CuratedReview>(`${base}/${id}`, { signal, cache: 'no-store' }) },
  curate(review: CuratedReview) {
    return adminAuthClient.protectedRequest<CuratedReview>(`${base}/${review.id}`, { method: 'PATCH', body: JSON.stringify({ featured: !review.featured, expectedUpdatedAt: review.updatedAt }) })
  },
  searchProducts(search: string, page: number, signal?: AbortSignal) {
    return adminAuthClient.protectedRequest<ReviewProductPage>(`${base}/products?${new URLSearchParams({ search, page: String(page), pageSize: '10' })}`, { signal })
  },
}
