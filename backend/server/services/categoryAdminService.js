import { toCategoryColumns, toCategoryDto } from '../mappers/categoryAdminMapper.js'
import { isCoreCategory } from '../utils/categorySafety.js'
import { CollectionAdminService, CollectionApiError } from './collectionAdminService.js'

export class CategoryApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export class CategoryAdminService {
  constructor(client, logger = console) {
    this.client = client
    this.logger = logger
  }

  requireClient() {
    if (!this.client) throw new CategoryApiError(503, 'CATEGORY_SERVICE_UNAVAILABLE', 'Category service is unavailable.')
    return this.client
  }

  async list({ search, status, active, includeSummary } = {}) {
    const client = this.requireClient()
    let query = client.from('categories').select('*', { count: 'exact' })
    if (status && status !== 'All') query = query.eq('status', status)
    if (active !== undefined && active !== 'all') {
      const activeBool = typeof active === 'boolean' ? active : active === 'true'
      query = query.eq('active', activeBool)
    }
    if (search) {
      if (!/^[\p{L}\p{N} _-]+$/u.test(search)) {
        throw new CategoryApiError(400, 'INVALID_REQUEST', 'Search contains unsupported characters.')
      }
      query = query.or(`name.ilike.%${search}%,slug.ilike.%${search}%`)
    }
    query=query.order('display_order',{ascending:true}).order('name',{ascending:true}).order('id',{ascending:true})
    const rows=[]
    let total=0
    for(let offset=0;;offset+=500){
      const {data,count,error}=await query.range(offset,offset+499)
      if(error)throw databaseError(error)
      total=count??0;rows.push(...data??[])
      if(!data||data.length<500)break
    }
    let items=rows.map(toCategoryDto)
    if(includeSummary!=='true')return {items,total}
    const summary=await this.catalogueSummary()
    items=items.map(item=>({...item,productCount:summary.memberships.get(item.id)?.size??0,
      primaryProductCount:summary.primaryIndividuals.get(item.id)?.size??0,
      packProductCount:summary.packMemberships.get(item.id)?.size??0}))
    return {items,total,summary:{totalCategories:summary.totalCategories,publishedCategories:summary.publishedCategories,assignedProducts:summary.assignedProducts}}
  }

  async catalogueSummary() {
    const client=this.requireClient()
    const exact=async query=>{const {count,error}=await query;if(error)throw databaseError(error);if(count==null)throw new CategoryApiError(503,'CATEGORY_COUNTS_UNAVAILABLE','Category counts are unavailable.');return count}
    const readAll=async(table,columns,order)=>{
      const rows=[]
      for(let offset=0;;offset+=500){
        let query=client.from(table).select(columns)
        for(const column of order)query=query.order(column,{ascending:true})
        const {data,error}=await query.range(offset,offset+499)
        if(error)throw databaseError(error)
        rows.push(...data??[]);if(!data||data.length<500)return rows
      }
    }
    const [totalCategories,publishedCategories,products,secondary]=await Promise.all([
      exact(client.from('categories').select('id',{count:'exact',head:true})),
      exact(client.from('categories').select('id',{count:'exact',head:true}).eq('status','Published')),
      readAll('products','id,category_id,commerce_kind',['id']),
      readAll('product_categories','product_id,category_id',['product_id','category_id']),
    ])
    const memberships=new Map(),primaryIndividuals=new Map(),packMemberships=new Map(),assigned=new Set()
    const byId=new Map(products.map(product=>[product.id,product]))
    const add=(map,categoryId,productId)=>{if(!map.has(categoryId))map.set(categoryId,new Set());map.get(categoryId).add(productId)}
    const assign=(categoryId,product)=>{
      if(!categoryId||!product)return
      add(memberships,categoryId,product.id);assigned.add(product.id)
      if(product.commerce_kind==='tester_pack')add(packMemberships,categoryId,product.id)
    }
    for(const product of products){assign(product.category_id,product);if(product.category_id&&['standard','tester'].includes(product.commerce_kind))add(primaryIndividuals,product.category_id,product.id)}
    for(const membership of secondary)assign(membership.category_id,byId.get(membership.product_id))
    return {totalCategories,publishedCategories,assignedProducts:assigned.size,memberships,primaryIndividuals,packMemberships}
  }

  async imageOptions(productId) {
    try{return await new CollectionAdminService(this.requireClient(),this.logger).bannerOptions(productId)}
    catch(error){if(error instanceof CollectionApiError)throw new CategoryApiError(error.status,'CATEGORY_IMAGE_LOOKUP_FAILED',error.message);throw error}
  }

  async assertImageReference(input, existing) {
    const url=input.imageUrl
    if(url===undefined||url===(existing?.imageUrl??'')||!url)return
    const relative=/^\/(?!\/)/.test(url)&&!url.includes('\\')
    let parsed
    try{parsed=new URL(url)}catch{/* Root-relative paths remain supported. */}
    if(!relative&&(!parsed||parsed.protocol!=='https:'||parsed.username||parsed.password))throw new CategoryApiError(400,'INVALID_CATEGORY_IMAGE','Use a valid HTTPS image URL or a root-relative image path.')
    if(parsed?.hostname!=='res.cloudinary.com')return
    const {data,error}=await this.requireClient().from('product_media').select('cloudinary_public_id').eq('secure_url',url).eq('media_type','image').order('id',{ascending:true}).limit(1)
    if(error)throw databaseError(error)
    if(!data?.[0]?.cloudinary_public_id)throw new CategoryApiError(400,'INVALID_CATEGORY_IMAGE','Choose an existing image with a saved, authorized Cloudinary media reference.')
    try{await new CollectionAdminService(this.requireClient(),this.logger).assertReusableBanner({bannerSecureUrl:url,bannerCloudinaryPublicId:data[0].cloudinary_public_id})}
    catch(error){if(error instanceof CollectionApiError)throw new CategoryApiError(error.status,'INVALID_CATEGORY_IMAGE',error.message);throw error}
  }

  async get(id) {
    const { data, error } = await this.requireClient().from('categories').select('*').eq('id', id).maybeSingle()
    if (error) throw databaseError(error)
    if (!data) throw notFound()
    return toCategoryDto(data)
  }

  async create(input, actor) {
    const client = this.requireClient()
    await this.assertImageReference(input)
    const columns = toCategoryColumns(input)
    const { data, error } = await client.from('categories').insert(columns).select('*').single()
    if (error) throw databaseError(error)
    await this.audit('category.create', data.id, actor)
    return toCategoryDto(data)
  }

  async update(id, input, actor) {
    const client = this.requireClient()
    const existing = await this.get(id)
    if(isCoreCategory(existing)&&((input.slug!==undefined&&input.slug!==existing.slug)||(input.name!==undefined&&input.name!==existing.name)))throw new CategoryApiError(409,'CORE_CATEGORY_PROTECTED','Core category names and slugs cannot be changed because storefront routing and product classification depend on them.')
    await this.assertImageReference(input,existing)
    const columns = toCategoryColumns(input)
    if (input.status === 'Archived') {
      columns.active = false
    } else if (input.status === 'Published' && columns.active === undefined && !existing.active) {
      columns.active = true
    }
    const { data, error } = await client.from('categories').update(columns).eq('id', id).eq('slug',existing.slug).select('*').maybeSingle()
    if (error) throw databaseError(error)
    if (!data) throw new CategoryApiError(409,'CATEGORY_CHANGED','The category changed. Reopen it before saving.')

    if (input.name && input.name !== existing.name) {
      try {
        const isAttar = /^\s*attars?\s*$/i.test(input.name)
        await client.from('products').update({
          category_name: input.name,
          is_attar: isAttar,
        }).eq('category_id', id)
      } catch (err) {
        this.logger.warn?.({ event: 'category.sync_products_failed', categoryId: id, error: err })
      }
    }

    const action = input.status === 'Archived' ? 'category.archive' : 'category.update'
    await this.audit(action, id, actor)
    return toCategoryDto(data)
  }

  async archive(id, actor) {
    const client = this.requireClient()
    await this.get(id)
    const { data, error } = await client.from('categories')
      .update({ status: 'Archived', active: false }).eq('id', id).select('*').maybeSingle()
    if (error) throw databaseError(error)
    if (!data) throw notFound()
    await this.audit('category.archive', id, actor)
    return toCategoryDto(data)
  }

  async delete(id, actor) {
    const existing=await this.get(id)
    if(isCoreCategory(existing))throw new CategoryApiError(409,'CORE_CATEGORY_PROTECTED','Core categories cannot be deleted.')
    // Existing FKs can SET NULL/CASCADE and coupons also retain UUID arrays.
    // A preflight lookup cannot prevent a concurrent dependency insertion.
    // Without a separately approved restrictive migration, do not delete or
    // implicitly archive anything through this endpoint.
    throw new CategoryApiError(409,'CATEGORY_DELETION_UNAVAILABLE','Category deletion is unavailable because dependency-safe deletion cannot be guaranteed by the existing constraints. Use the explicit visibility and publication controls instead.')
  }

  async audit(action, id, actor) {
    try {
      const { error } = await this.requireClient().from('admin_audit_logs').insert({
        admin_id: actor.userId,
        action,
        resource: 'categories',
        resource_id: id,
        permission_key: 'categories.manage',
        request_id: actor.requestId,
        metadata: {},
      })
      if (error) throw error
    } catch {
      this.logger.warn?.({ event: 'category.audit_failed', action, resourceId: id, requestId: actor.requestId })
    }
  }
}

function notFound() {
  return new CategoryApiError(404, 'CATEGORY_NOT_FOUND', 'Category not found.')
}

function databaseError(error) {
  if (error.code === '23505') return new CategoryApiError(409, 'CATEGORY_CONFLICT', 'Category slug already exists.')
  if (error.code === '23503') return new CategoryApiError(400, 'INVALID_REFERENCE', 'Referenced entity does not exist.')
  if (error.code === '23514' || error.code === '22P02') {
    return new CategoryApiError(400, 'INVALID_REQUEST', 'Category data violates a database constraint.')
  }
  return new CategoryApiError(500, 'CATEGORY_SERVICE_ERROR', 'The category request could not be completed.')
}
