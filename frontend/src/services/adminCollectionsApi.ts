import { adminAuthClient } from './adminAuthClient'
import { toCollectionPayload } from './adminCollectionContract'
export { collectionErrorMessage, collectionBannerErrorMessage } from './adminCollectionContract'

export interface AdminCollection extends Record<string, unknown> {
  id: string
  name: string
  slug: string
  description: string
  bannerSecureUrl: string
  bannerCloudinaryPublicId?: string
  bannerAltText?: string
  image?: string
  imageUrl?: string
  displayOrder: number
  featured: boolean
  active: boolean
  status: 'Published' | 'Draft' | 'Unpublished' | 'Archived'
  productCount?: number
  seoTitle?: string
  seoDescription?: string
  createdAt?: string
  updatedAt?: string
}

export interface AdminCollectionListResponse {
  items: AdminCollection[]
  total: number
  summary?: {totalCollections:number;publishedCollections:number;productAssignments:number;featuredCollections:number}
}

export interface AdminCollectionDeleteResponse {
  id: string
  archived?: boolean
  deleted?: boolean
  collection?: AdminCollection
  message?: string
}

export interface CollectionListOptions {
  search?: string
  status?: string
  active?: 'true' | 'false' | 'all' | boolean
  featured?: 'true' | 'false' | 'all' | boolean
  includeSummary?: boolean
}

const basePath = '/v1/admin/collections'

export interface CollectionBannerOption {
  mediaId: string
  publicId: string
  secureUrl: string
  ownerProductId: string
  sourceProductId: string
  sourceProductName: string
  altText: string
  slots: string[]
}

export interface CollectionProductMembership {
  collectionId: string
  displayOrder: number
  product: { id: string; name: string; slug: string; status: string; active: boolean; mainImageUrl: string; sku?:string; bottleSize?:string } | null
}

async function readCollections(options:CollectionListOptions={}) {
  const params=new URLSearchParams()
  if(options.search?.trim())params.set('search',options.search.trim())
  if(options.status&&options.status!=='All')params.set('status',options.status)
  if(options.active!==undefined)params.set('active',String(options.active))
  if(options.featured!==undefined)params.set('featured',String(options.featured))
  if(options.includeSummary)params.set('includeSummary','true')
  return adminAuthClient.protectedRequest<AdminCollectionListResponse>(`${basePath}${params.size?`?${params}`:''}`)
}

export const adminCollectionsApi = {
  async list(options: CollectionListOptions = {}) {
    const response = await readCollections(options)
    return response.items ?? []
  },
  listWithSummary(options:CollectionListOptions={}) {return readCollections({...options,includeSummary:true})},
  get(id: string) {
    return adminAuthClient.protectedRequest<AdminCollection>(`${basePath}/${encodeURIComponent(id)}`)
  },
  create(form: Record<string, unknown>) {
    return adminAuthClient.protectedRequest<AdminCollection>(basePath, {
      method: 'POST',
      body: JSON.stringify(toCollectionPayload(form)),
    })
  },
  update(id: string, form: Record<string, unknown>) {
    return adminAuthClient.protectedRequest<AdminCollection>(`${basePath}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(toCollectionPayload(form)),
    })
  },
  delete(id: string) {
    return adminAuthClient.protectedRequest<AdminCollectionDeleteResponse>(`${basePath}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
  getProducts(id: string) {
    return adminAuthClient.protectedRequest<CollectionProductMembership[]>(
      `${basePath}/${encodeURIComponent(id)}/products`
    )
  },
  async bannerOptions(productId: string): Promise<CollectionBannerOption[]> {
    const data = await adminAuthClient.protectedRequest<CollectionBannerOption[]>(
      `${basePath}/banner-options?${new URLSearchParams({ productId })}`, { method: 'GET' }
    )
    if (!Array.isArray(data) || data.some(image => !image ||
      typeof image.secureUrl !== 'string' || !image.secureUrl.startsWith('https://res.cloudinary.com/') ||
      typeof image.publicId !== 'string' || !image.publicId.trim() ||
      typeof image.mediaId !== 'string' || typeof image.ownerProductId !== 'string' || image.sourceProductId !== productId ||
      typeof image.sourceProductName !== 'string' || typeof image.altText !== 'string' ||
      !Array.isArray(image.slots) || image.slots.some(slot => typeof slot !== 'string'))) {
      throw new Error('The banner selector returned incomplete media references. Ensure the updated Collections API is running, then select the product again.')
    }
    return data
  },
  assignProducts(id: string, productIds: string[]) {
    return adminAuthClient.protectedRequest<{ success: boolean; count: number }>(
      `${basePath}/${encodeURIComponent(id)}/products`,
      {
        method: 'PUT',
        body: JSON.stringify({ productIds }),
      }
    )
  },
}
