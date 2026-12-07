import { toCollectionColumns, toCollectionDto } from '../mappers/collectionAdminMapper.js'

export class CollectionApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export class CollectionAdminService {
  constructor(client, logger = console) {
    this.client = client
    this.logger = logger
  }

  requireClient() {
    if (!this.client) {
      throw new CollectionApiError(503, 'COLLECTION_SERVICE_UNAVAILABLE', 'Collection service is unavailable.')
    }
    return this.client
  }

  async list({ search, active, featured, status, includeSummary } = {}) {
    const client = this.requireClient()
    let query = client.from('collections').select('*,product_collections(count)', { count: 'exact' })

    if (status && status !== 'All') {
      if (status === 'Archived') query = query.eq('active', false)
      else if (status === 'Published') query = query.eq('active', true)
    } else if (active !== undefined && active !== 'all') {
      const activeBool = typeof active === 'boolean' ? active : active === 'true'
      query = query.eq('active', activeBool)
    }

    if (featured !== undefined && featured !== 'all') {
      const featBool = typeof featured === 'boolean' ? featured : featured === 'true'
      query = query.eq('featured', featBool)
    }

    if (search) {
      if (!/^[\p{L}\p{N} _-]+$/u.test(search)) {
        throw new CollectionApiError(400, 'INVALID_REQUEST', 'Search contains unsupported characters.')
      }
      query = query.or(`name.ilike.%${search}%,slug.ilike.%${search}%`)
    }

    query=query.order('display_order',{ascending:true}).order('name',{ascending:true}).order('id',{ascending:true})
    const rows=[]
    let total=0
    for(let offset=0;;offset+=500){
      const {data,count,error}=await query.range(offset,offset+499)
      if(error)throw databaseError(error)
      rows.push(...data??[]);total=count??rows.length
      if(!data||data.length<500)break
    }
    const items=rows.map(toCollectionDto)
    if(includeSummary!=='true')return {items,total}
    const exact=async query=>{const {count,error}=await query;if(error)throw databaseError(error);if(count==null)throw new CollectionApiError(503,'COLLECTION_COUNTS_UNAVAILABLE','Collection summary counts are unavailable.');return count}
    const [totalCollections,publishedCollections,productAssignments,featuredCollections]=await Promise.all([
      exact(client.from('collections').select('id',{count:'exact',head:true})),
      exact(client.from('collections').select('id',{count:'exact',head:true}).eq('active',true)),
      exact(client.from('product_collections').select('collection_id',{count:'exact',head:true})),
      exact(client.from('collections').select('id',{count:'exact',head:true}).eq('featured',true)),
    ])
    return {items,total,summary:{totalCollections,publishedCollections,productAssignments,featuredCollections}}
  }

  async get(id) {
    const { data, error } = await this.requireClient()
      .from('collections')
      .select('*,product_collections(count)')
      .eq('id', id)
      .maybeSingle()

    if (error) throw databaseError(error)
    if (!data) throw notFound()
    return toCollectionDto(data)
  }

  async create(input, actor) {
    const client = this.requireClient()
    await this.assertReusableBanner(input)
    const columns = toCollectionColumns(input)
    const { data, error } = await client.from('collections').insert(columns).select('*').single()
    if (error) throw databaseError(error)
    await this.audit('collection.create', data.id, actor)
    return toCollectionDto(data)
  }

  async update(id, input, actor) {
    const client = this.requireClient()
    const existing = await this.get(id)
    await this.assertReusableBanner(input, existing)
    const columns = toCollectionColumns(input)

    if (input.status === 'Archived') {
      columns.active = false
    } else if (input.status === 'Published' && columns.active === undefined && !existing.active) {
      columns.active = true
    }

    const { data, error } = await client
      .from('collections')
      .update(columns)
      .eq('id', id)
      .select('*')
      .maybeSingle()

    if (error) throw databaseError(error)
    if (!data) throw notFound()

    const action = columns.active === false ? 'collection.archive' : 'collection.update'
    await this.audit(action, id, actor)
    return toCollectionDto(data)
  }

  async archive(id, actor) {
    const client = this.requireClient()
    await this.get(id)
    const { data, error } = await client
      .from('collections')
      .update({ active: false })
      .eq('id', id)
      .select('*')
      .maybeSingle()

    if (error) throw databaseError(error)
    if (!data) throw notFound()
    await this.audit('collection.archive', id, actor)
    return toCollectionDto(data)
  }

  async delete(id, actor) {
    const client = this.requireClient()
    await this.get(id)

    // Check references in relational table product_collections
    const { count: pcCount, error: pcErr } = await client
      .from('product_collections')
      .select('product_id', { count: 'exact' })
      .eq('collection_id', id)
    if (pcErr) throw databaseError(pcErr)

    const isReferenced = pcCount && pcCount > 0

    if (isReferenced) {
      const { data, error: updateErr } = await client
        .from('collections')
        .update({ active: false })
        .eq('id', id)
        .select('*')
        .maybeSingle()
      if (updateErr) throw databaseError(updateErr)
      await this.audit('collection.archive', id, actor)
      return {
        id,
        archived: true,
        deleted: false,
        collection: toCollectionDto(data),
        message: 'Collection is referenced by existing products and has been archived instead of deleted.',
      }
    }

    const { error } = await client.from('collections').delete().eq('id', id)
    if (error) throw databaseError(error)
    await this.audit('collection.delete', id, actor)
    return { id, archived: false, deleted: true }
  }

  async getProducts(collectionId) {
    const client = this.requireClient()
    await this.get(collectionId)

    const { data, error } = await client
      .from('product_collections')
      .select(`
        collection_id,
        display_order,
        products!inner (
          id,
          name,
          slug,
          price,
          commerce_kind,
          sku,
          bottle_size,
          main_image_url,
          active,
          status
        )
      `)
      .eq('collection_id', collectionId)
      .in('products.commerce_kind', ['standard','tester'])
      .order('display_order', { ascending: true })

    if (error) throw databaseError(error)

    return (data ?? []).filter(row => row.products && ['standard','tester'].includes(row.products.commerce_kind) && row.products.price != null && Number(row.products.price)>0).map((row) => ({
      collectionId: row.collection_id,
      displayOrder: row.display_order,
      product: row.products ? {
        id: row.products.id,
        name: row.products.name,
        slug: row.products.slug,
        price: row.products.price,
        mainImageUrl: row.products.main_image_url,
        sku: row.products.sku,
        bottleSize: row.products.bottle_size,
        active: row.products.active,
        status: row.products.status,
      } : null,
    }))
  }

  // Reference existing approved images; never claim, transfer or delete product media.
  async bannerOptions(productId) {
    const client = this.requireClient()
    const { data: product, error } = await client.from('products')
      .select('id,name,status,active,main_image_url,gallery_urls,card_image_url,card_hover_image_url')
      .eq('id', productId).maybeSingle()
    if (error) throw bannerLookupError()
    if (!product) throw new CollectionApiError(404, 'BANNER_SOURCE_NOT_FOUND', 'The selected product no longer exists. Choose another product for banner photography.')
    if (product.status !== 'Published' || !product.active) {
      throw new CollectionApiError(400, 'INVALID_BANNER_SOURCE', 'Choose a published, active product for banner photography.')
    }
    const candidates = [
      ['Main image', product.main_image_url], ['Card image', product.card_image_url],
      ['Hover / lifestyle image', product.card_hover_image_url],
      ...(product.gallery_urls ?? []).map((url, index) => [`Gallery image ${index + 1}`, url]),
    ].filter(([, url]) => typeof url === 'string' && url.startsWith('https://res.cloudinary.com/'))
    const urls = [...new Set(candidates.map(([, url]) => url))]
    if (!urls.length) return []
    const { data: media, error: mediaError } = await client.from('product_media')
      .select('id,product_id,cloudinary_public_id,secure_url,alt_text')
      .eq('media_type', 'image').in('secure_url', urls).order('id', { ascending: true })
    if (mediaError) throw bannerLookupError()
    return urls.flatMap(url => {
      const row = media?.find(item => item.secure_url === url && item.product_id === product.id)
        ?? media?.find(item => item.secure_url === url)
      if (!row?.cloudinary_public_id) return []
      return [{ mediaId: row.id, publicId: row.cloudinary_public_id, secureUrl: row.secure_url,
        ownerProductId: row.product_id, sourceProductId: product.id, sourceProductName: product.name,
        altText: row.alt_text ?? '', slots: candidates.filter(([, candidate]) => candidate === url).map(([slot]) => slot) }]
    })
  }

  async assertReusableBanner(input, existing) {
    const url = input.bannerSecureUrl ?? existing?.bannerSecureUrl ?? ''
    const publicId = input.bannerCloudinaryPublicId ?? existing?.bannerCloudinaryPublicId ?? ''
    if (existing && url === existing.bannerSecureUrl && publicId === (existing.bannerCloudinaryPublicId ?? '')) return
    if (!url && !publicId) return
    if (!url || !publicId) throw new CollectionApiError(400, 'INVALID_BANNER_REFERENCE', 'Select a saved banner image with its recorded Cloudinary identity.')
    const client = this.requireClient()
    const { data: media, error } = await client.from('product_media').select('id')
      .eq('cloudinary_public_id', publicId).eq('secure_url', url).eq('media_type', 'image').maybeSingle()
    if (error) throw databaseError(error)
    if (!media) throw new CollectionApiError(400, 'INVALID_BANNER_REFERENCE', 'The selected image no longer has a matching saved media record. Select it again.')
    // A legacy shared URL can be referenced by a product other than the media owner.
    for (const column of ['main_image_url', 'card_image_url', 'card_hover_image_url', 'gallery_urls']) {
      let query = client.from('products').select('id').eq('status', 'Published').eq('active', true)
      query = column === 'gallery_urls' ? query.contains(column, [url]) : query.eq(column, url)
      const { data, error: referenceError } = await query.limit(1)
      if (referenceError) throw databaseError(referenceError)
      if (data?.length) return
    }
    throw new CollectionApiError(400, 'INVALID_BANNER_REFERENCE', 'The selected image is no longer referenced by a published product. Select another image.')
  }

  async assignProducts(collectionId, productIds, actor) {
    const client = this.requireClient()
    await this.get(collectionId)

    const { data, error } = await client.rpc('save_normal_collection_products', {
      p_collection_id:collectionId,p_product_ids:productIds,p_actor_id:actor.userId,p_request_id:actor.requestId,
    })
    if (error) throw databaseError(error)
    return data
  }

  async audit(action, id, actor, metadata = {}) {
    try {
      const { error } = await this.requireClient().from('admin_audit_logs').insert({
        admin_id: actor.userId,
        action,
        resource: 'collections',
        resource_id: id,
        permission_key: 'collections.manage',
        request_id: actor.requestId,
        metadata,
      })
      if (error) throw error
    } catch {
      this.logger.warn?.({ event: 'collection.audit_failed', action, resourceId: id, requestId: actor.requestId })
    }
  }
}

function notFound() {
  return new CollectionApiError(404, 'COLLECTION_NOT_FOUND', 'Collection not found.')
}

function bannerLookupError() {
  return new CollectionApiError(503, 'BANNER_LOOKUP_UNAVAILABLE', 'Saved product photography could not be loaded. Check that the updated Collections API is running, then try the banner selector again.')
}

function databaseError(error) {
  if (error.code === '42501' && error.message === 'TESTER_PERMISSION_DENIED') return new CollectionApiError(403,'PERMISSION_DENIED','Collection access denied.')
  if (error.message?.startsWith('TESTER_')) return new CollectionApiError(400,'INVALID_REQUEST','Choose valid normal products.')
  if (error.code === '23505') return new CollectionApiError(409, 'COLLECTION_CONFLICT', 'Collection slug already exists.')
  if (error.code === '23503') return new CollectionApiError(400, 'INVALID_REFERENCE', 'Referenced entity does not exist.')
  if (error.code === '23514' || error.code === '22P02') {
    return new CollectionApiError(400, 'INVALID_REQUEST', 'Collection data violates a database constraint.')
  }
  return new CollectionApiError(500, 'COLLECTION_SERVICE_ERROR', 'The collection request could not be completed.')
}
