import type { Product, ProductVideo, Category, Collection } from '../types'
import type { StorefrontData } from '../types/admin'
import {
  attachCollectionMembership,
  mapCategory,
  mapCollection,
  mapProduct,
  type SupabaseCategoryRow,
  type SupabaseCollectionRow,
} from './productionMappers'
import { mapPublicSettingsRows, type PublicSettingsRow } from './publicSettingsMapper'
import { getSupabaseClient } from './supabaseClient'
import { loadNormalProductRows } from './normalCatalog'
import { loadPublicVariants } from './storefrontVariants'
import {defaultVariant, variantPrice} from './productVariants'
import { mapPublicSeoRows, staticSeoPaths } from './storefrontSeo'

export const supabaseStorefrontService = {
  async getSeo() {
    const client = getSupabaseClient()
    if (!client) return []
    const { data, error } = await client.from('seo_settings')
      .select('route_path,title,description,canonical_url,robots,og_title,og_description,og_image_secure_url,active')
      .eq('active', true).in('route_path', staticSeoPaths).order('route_path', { ascending: true }).range(0, 19)
    if (error) throw new Error('Public metadata unavailable.')
    return mapPublicSeoRows(data ?? [])
  },
  async getProducts(): Promise<Product[] | null> {
    const client = getSupabaseClient()
    if (!client) return null

    const products = (await loadNormalProductRows(client)).map(mapProduct)
    const variants = await loadPublicVariants(client, products.map((product) => product.id))
    const videoRows: Array<{id:string;product_id:string;secure_url:string;alt_text:string;display_order:number}> = []
    if (products.length) {
      for (let offset = 0; offset < products.length; offset += 100) {
        const { data, error } = await client.from('product_media')
          .select('id,product_id,secure_url,alt_text,display_order')
          .eq('media_type', 'video').in('product_id', products.slice(offset, offset + 100).map((product) => product.id))
          .order('display_order', { ascending: true })
        if (error) throw new Error('Product media is temporarily unavailable.')
        videoRows.push(...(data ?? []))
      }
    }
    const videosByProduct = new Map<string, ProductVideo[]>()
    for (const row of videoRows) {
      if (!/^https:\/\/res\.cloudinary\.com\/.*\/video\/upload\/.*\.mp4(?:\?.*)?$/i.test(row.secure_url)) continue
      const current = videosByProduct.get(row.product_id) ?? []
      current.push({ id: row.id, url: row.secure_url, altText: row.alt_text,
        displayOrder: row.display_order, posterUrl: row.secure_url.replace(/\.mp4(?:\?.*)?$/i, '.jpg') })
      videosByProduct.set(row.product_id, current)
    }
    const byProduct = new Map<string, typeof variants>()
    for (const variant of variants) {
      const list = byProduct.get(variant.productId) ?? []
      list.push(variant)
      byProduct.set(variant.productId, list)
    }
    return products.map((product) => {
      const result = {...product, variants: byProduct.get(product.id) ?? [],
        videos: videosByProduct.get(product.id) ?? [], variantIdentityScope: 'public' as const}
      const variant = defaultVariant(result)
      return {...result, ...(variant ? {price:variantPrice(variant), oldPrice:variant.regularPrice} : {oldPrice:undefined})}
    })
  },

  async getCategories(): Promise<Category[] | null> {
    const client = getSupabaseClient()
    if (!client) return null

    const { data, error } = await client
      .from('categories')
      .select('*')
      .eq('status', 'Published')
      .order('display_order', { ascending: true })

    if (error) throw error
    return (data as SupabaseCategoryRow[]).map(mapCategory)
  },

  async getCollections(): Promise<Collection[] | null> {
    const client = getSupabaseClient()
    if (!client) return null

    const { data, error } = await client
      .from('collections')
      .select('*')
      .eq('active', true)
      .order('display_order', { ascending: true })

    if (error) throw error
    const collections = (data as SupabaseCollectionRow[]).map(mapCollection)
    if (collections.length === 0) return []

    const { data: links, error: membershipError } = await client
      .from('product_collections')
      .select('collection_id,product_id,display_order')
      .in('collection_id', collections.map((collection) => collection.id))
      .order('display_order', { ascending: true })

    if (membershipError) throw membershipError
    return attachCollectionMembership(collections, links as Array<{ collection_id: string; product_id: string }>)
  },

  async getSettings(): Promise<Partial<StorefrontData> | null> {
    const client = getSupabaseClient()
    if (!client) return null

    const { data, error } = await client
      .from('public_site_settings')
      .select('key,value')
      .in('key', ['branding', 'contact', 'commerce', 'settings', 'shipping', 'payments', 'homepage'])
      .eq('active', true)

    if (error) throw error
    return mapPublicSettingsRows(data as PublicSettingsRow[])
  },

  async getStorefrontData(): Promise<Partial<StorefrontData> | null> {
    const client = getSupabaseClient()
    if (!client) return null

    const [products, categories, collections] = await Promise.all([
      this.getProducts(),
      this.getCategories(),
      this.getCollections(),
    ])

    return {
      products: products ?? [],
      categories: categories ?? [],
      collections: collections ?? [],
    }
  },
}
