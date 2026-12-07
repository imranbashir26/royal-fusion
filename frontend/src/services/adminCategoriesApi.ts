import { adminAuthClient } from './adminAuthClient'
import { toCategoryPayload } from './adminCategoryContract'
import type { CollectionBannerOption } from './adminCollectionsApi'
export { categoryErrorMessage } from './adminCategoryContract'

export interface AdminCategory extends Record<string, unknown> {
  id: string
  name: string
  slug: string
  description: string
  image: string
  imageUrl: string
  displayOrder: number
  showOnHomepage: boolean
  status: 'Published' | 'Draft' | 'Unpublished' | 'Archived'
  active: boolean
  seoTitle: string
  seoDescription: string
  createdAt?: string
  updatedAt?: string
  isCore?: boolean
  slugLocked?: boolean
  canDelete?: boolean
  productCount?: number
  primaryProductCount?: number
  packProductCount?: number
}

export interface AdminCategoryListResponse {
  items: AdminCategory[]
  total: number
  summary?: {totalCategories:number;publishedCategories:number;assignedProducts:number}
}

export interface AdminCategoryDeleteResponse {
  id: string
  archived?: boolean
  deleted?: boolean
  category?: AdminCategory
  message?: string
}

export interface CategoryListOptions {
  search?: string
  status?: string
  active?: 'true' | 'false' | 'all' | boolean
  includeSummary?: boolean
}

const basePath = '/v1/admin/categories'

async function readCategories(options:CategoryListOptions={}) {
  const params=new URLSearchParams()
  if(options.search?.trim())params.set('search',options.search.trim())
  if(options.status&&options.status!=='All')params.set('status',options.status)
  if(options.active!==undefined)params.set('active',String(options.active))
  if(options.includeSummary)params.set('includeSummary','true')
  return adminAuthClient.protectedRequest<AdminCategoryListResponse>(`${basePath}${params.size?`?${params}`:''}`)
}

export const adminCategoriesApi = {
  async list(options: CategoryListOptions = {}) {
    const response = await readCategories(options)
    return response.items ?? []
  },
  listWithSummary(options:CategoryListOptions={}) {return readCategories({...options,includeSummary:true})},
  imageOptions(productId:string) {return adminAuthClient.protectedRequest<CollectionBannerOption[]>(`${basePath}/image-options?${new URLSearchParams({productId})}`)},
  get(id: string) {
    return adminAuthClient.protectedRequest<AdminCategory>(`${basePath}/${encodeURIComponent(id)}`)
  },
  create(form: Record<string, unknown>) {
    return adminAuthClient.protectedRequest<AdminCategory>(basePath, {
      method: 'POST',
      body: JSON.stringify(toCategoryPayload(form)),
    })
  },
  update(id: string, form: Record<string, unknown>) {
    return adminAuthClient.protectedRequest<AdminCategory>(`${basePath}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(toCategoryPayload(form)),
    })
  },
  delete(id: string) {
    return adminAuthClient.protectedRequest<AdminCategoryDeleteResponse>(`${basePath}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
}
