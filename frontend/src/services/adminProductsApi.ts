import { adminAuthClient } from './adminAuthClient'
import { toProductPayload } from './adminProductContract'
import {bulkSaleRequestOptions} from './bulkSaleContract.ts'
import type {ProductId, ProductSalePayload} from './bulkSaleContract'
export { productErrorMessage } from './adminProductContract'

export interface AdminProduct extends Record<string, unknown> {
  id: string
  name: string
  categoryId: string | null
  category: string
  image: string
  status: 'Draft' | 'Published' | 'Unpublished' | 'Archived'
  cardImage: string
  cardHoverImage: string
  cardBackgroundColor: string
}

export interface AdminProductPage {
  items: AdminProduct[]
  page: number
  pageSize: number
  total: number
  totalPages: number
  summary?: {total:number;perfumes:number;attars:number;testers:number;discoveryPacks:number}
}

export interface ProductListOptions {
  page: number
  pageSize: number
  search: string
  status: string
  categoryId?: string
  productType?: 'perfume' | 'attar' | 'tester' | 'fragrance'
  stock?: 'in_stock' | 'low_stock' | 'out_of_stock'
  sortBy?: 'name' | 'price' | 'stock' | 'created' | 'updated'
  sortDirection?: 'asc' | 'desc'
  includeSummary?: boolean
}

const basePath = '/v1/admin/products'

export const adminProductsApi = {
  list({ page, pageSize, search, status, categoryId, productType, stock, sortBy, sortDirection, includeSummary }: ProductListOptions, options?: {signal?: AbortSignal}) {
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
    if (search.trim()) params.set('search', search.trim())
    if (status !== 'All') params.set('status', status)
    for (const [key,value] of Object.entries({categoryId,productType,stock,sortBy,sortDirection})) if (value) params.set(key,value)
    if (includeSummary) params.set('includeSummary','true')
    return adminAuthClient.protectedRequest<AdminProductPage>(`${basePath}?${params}`, options)
  },
  get(id: string, options?: {signal?: AbortSignal}) {
    return adminAuthClient.protectedRequest<AdminProduct>(`${basePath}/${encodeURIComponent(id)}`, options)
  },
  create(form: Record<string, unknown>) {
    return adminAuthClient.protectedRequest<AdminProduct>(basePath, {
      method: 'POST', body: JSON.stringify(toProductPayload(form)),
    })
  },
  update(id: string, form: Record<string, unknown>) {
    return adminAuthClient.protectedRequest<AdminProduct>(`${basePath}/${encodeURIComponent(id)}`, {
      method: 'PUT', body: JSON.stringify(toProductPayload(form)),
    })
  },
  updateSaleVariants(id: ProductId, body: ProductSalePayload, options?: {requestId?: string; signal?: AbortSignal}) {
    return adminAuthClient.protectedRequest<AdminProduct>(`${basePath}/${encodeURIComponent(id)}`, {
      ...bulkSaleRequestOptions(options), method: 'PUT',
      body: JSON.stringify({variants: body.variants, expectedRevision: body.expectedRevision}),
    })
  },
  archive(id: string) {
    return adminAuthClient.protectedRequest<AdminProduct>(`${basePath}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
}
