import { adminAuthClient } from './adminAuthClient'

export type ReviewStatus = 'Pending' | 'Approved' | 'Rejected'
export interface AdminReview {
  id: string
  productId: string | null
  product: string
  name: string
  city: string
  rating: number
  text: string
  featured: boolean
  status: ReviewStatus
  createdAt: string
  updatedAt: string
  productImage?: string
  productStatus?: string | null
  productActive?: boolean
  moderationHistory?: Array<{ action: string; createdAt: string }>
  moderationHistoryAvailable?: boolean
}
export interface ReviewSummary { total: number; pending: number; approved: number; rejected: number; averageRating: number | null }
export interface ReviewProductPage { items: Array<{ id: string; name: string }>; total: number; page: number; pageSize: number }
export interface ReviewFilters {
  page: number
  pageSize: number
  status?: ReviewStatus
  productId?: string
  rating?: number
  search?: string
  sort?: 'newest' | 'oldest' | 'rating_high' | 'rating_low'
}
export interface ReviewPage {
  items: AdminReview[]
  total: number
  page: number
  pageSize: number
}

const base = '/v1/admin/reviews'
export const adminReviewsApi = {
  list(filters: ReviewFilters, signal?: AbortSignal) {
    const query = new URLSearchParams({ page: String(filters.page), pageSize: String(filters.pageSize) })
    if (filters.status) query.set('status', filters.status)
    if (filters.productId) query.set('productId', filters.productId)
    if (filters.rating) query.set('rating', String(filters.rating))
    if (filters.search?.trim()) query.set('search', filters.search.trim())
    if (filters.sort) query.set('sort', filters.sort)
    return adminAuthClient.protectedRequest<ReviewPage>(`${base}?${query}`, { signal })
  },
  summary(signal?: AbortSignal) { return adminAuthClient.protectedRequest<ReviewSummary>(`${base}/summary`, { signal }) },
  products() { return adminAuthClient.protectedRequest<Array<{ id: string; name: string }>>(`${base}/products`) },
  searchProducts(search: string, page: number, signal?: AbortSignal) { return adminAuthClient.protectedRequest<ReviewProductPage>(`${base}/products?${new URLSearchParams({ search, page: String(page), pageSize: '10' })}`, { signal }) },
  get(id: string, signal?: AbortSignal) { return adminAuthClient.protectedRequest<AdminReview>(`${base}/${id}`, { signal }) },
  update(id: string, status: ReviewStatus, expectedUpdatedAt: string) {
    return adminAuthClient.protectedRequest<AdminReview>(`${base}/${id}`, {
      method: 'PUT', body: JSON.stringify({ status, expectedUpdatedAt }),
    })
  },
  remove(id: string) { return adminAuthClient.protectedRequest<{ id: string; removed: boolean }>(`${base}/${id}`, { method: 'DELETE' }) },
}
