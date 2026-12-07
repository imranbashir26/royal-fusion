import { toProductColumns, toProductDto } from '../mappers/productAdminMapper.js'
import {productMetadataIssues} from '../schemas/productAdmin.js'
import {fiveImageCollectionError,imageFieldsChanged} from '../utils/fiveImageCollection.js'
import { productImageLimitError } from '../utils/productMediaLimits.js'
import { toCatalogVariants } from '../schemas/catalogVariants.js'
import {scheduledWriteRequested,toSaleTimestamp} from '../schemas/saleSchedule.js'
import {batchSalePrices} from './catalogPricingService.js'
import {createSaleSchedulingPolicy} from './saleSchedulingPolicy.js'

export class ProductApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export class ProductAdminService {
  constructor(client, logger = console, {saleScheduling = createSaleSchedulingPolicy(client)} = {}) {
    this.client = client
    this.logger = logger
    this.saleScheduling = saleScheduling
  }

  requireClient() {
    if (!this.client) throw new ProductApiError(503, 'PRODUCT_SERVICE_UNAVAILABLE', 'Product service is unavailable.')
    return this.client
  }

  async list({ page, pageSize, search, status, categoryId, productType, stock, sortBy='updated', sortDirection='desc', includeSummary }) {
    const client = this.requireClient()
    let query = client.from('products').select('*', { count: 'exact' }).in('commerce_kind', ['standard','tester'])
    if (status) query = query.eq('status', status)
    if (categoryId) query = query.eq('category_id', categoryId)
    if (productType === 'tester') query = query.eq('commerce_kind', 'tester')
    if (['perfume','attar','fragrance'].includes(productType)) query = query.eq('commerce_kind', 'standard')
    if (productType === 'attar') query = query.eq('is_attar', true)
    if (productType === 'perfume') query = query.not('is_attar', 'is', true)
    if (stock === 'in_stock') query = query.gt('stock_quantity', 0)
    if (stock === 'low_stock') query = query.gt('stock_quantity', 0).lte('stock_quantity', 5)
    if (stock === 'out_of_stock') query = query.eq('stock_quantity', 0)
    if (search) {
      if (!/^[\p{L}\p{N} _-]+$/u.test(search)) {
        throw new ProductApiError(400, 'INVALID_REQUEST', 'Search contains unsupported characters.')
      }
      query = query.or(`name.ilike.%${search}%,slug.ilike.%${search}%,sku.ilike.%${search}%`)
    }
    const { data, count, error } = await query
      .order(({name:'name',price:'price',stock:'stock_quantity',created:'created_at',updated:'updated_at'})[sortBy] ?? 'updated_at', { ascending: sortDirection === 'asc' })
      .order('id', { ascending: true })
      .range((page - 1) * pageSize, page * pageSize - 1)
    if (error) throw databaseError(error)
    const total = count ?? 0
    let summary
    if (includeSummary === 'true') {
      const countProducts = async (refine = query => query) => {
        const result = await refine(client.from('products').select('id', { count:'exact', head:true }))
        if (result.error) throw databaseError(result.error)
        if (result.count == null) throw new ProductApiError(503,'PRODUCT_SERVICE_UNAVAILABLE','Catalogue counts are unavailable.')
        return result.count
      }
      const [total,perfumes,attars,testers,discoveryPacks] = await Promise.all([
        countProducts(),
        countProducts(q => q.eq('commerce_kind','standard').not('is_attar','is',true)),
        countProducts(q => q.eq('commerce_kind','standard').eq('is_attar',true)),
        countProducts(q => q.eq('commerce_kind','tester')),
        countProducts(q => q.eq('commerce_kind','tester_pack')),
      ])
      summary = {total,perfumes,attars,testers,discoveryPacks}
    }
    return { items: (data ?? []).map(toProductDto), page, pageSize, total, totalPages: Math.ceil(total / pageSize), ...(summary ? {summary} : {}) }
  }

  async get(id) {
    const { data, error } = await this.requireClient().from('products').select('*').eq('id', id).in('commerce_kind', ['standard','tester']).maybeSingle()
    if (error) throw databaseError(error)
    if (!data) throw notFound()
    const { data: variants, error: variantError } = await this.requireClient().from('product_variants')
      .select('*').eq('product_id', id).order('display_order', { ascending: true }).order('id', { ascending: true })
    if (variantError) throw databaseError(variantError)
    const result = catalogDto({ product: data, variants: variants ?? [] })
    if (data.commerce_kind === 'tester') {
      const { data: registry, error: registryError } = await this.requireClient().from('tester_variants').select('*').eq('tester_product_id', id).maybeSingle()
      if (registryError || !registry) throw databaseError(registryError)
      result.sourceProductId = registry.source_product_id
      result.testerAvailable = registry.manual_available
    }
    return result
  }

  // Only the authorized detail route needs this read-only pricing projection.
  // Keep internal reads and mutation DTOs compatible with their existing contracts.
  async getWithPricing(id) {
    const result = await this.get(id)
    const unavailable = () => new ProductApiError(503, 'CATALOG_PRICING_UNAVAILABLE', 'Catalog pricing is temporarily unavailable.')
    let prices
    try {
      prices = await batchSalePrices(this.requireClient(), result.variants.map(variant => variant.id))
    } catch {
      throw unavailable()
    }
    const variants = result.variants.map(variant => {
      const price = prices.variants.get(variant.id)
      if (!price || price.regularPrice !== variant.regularPrice || !Number.isFinite(price.effectivePrice)) throw unavailable()
      const {effectivePrice, saleActive, pricingAt, validUntil} = price
      return {...variant, effectivePrice, saleActive, pricingAt, validUntil}
    })
    // Canonical catalog writers advance this revision atomically. A mixed read
    // must be retried rather than pairing old configuration with newer prices.
    const {data, error} = await this.requireClient().from('products')
      .select('catalog_revision').eq('id', id).maybeSingle()
    if (error || !data || String(data.catalog_revision ?? 0) !== result.catalogRevision) throw unavailable()
    return {...result, variants}
  }

  async create(input, actor) {
    await this.saleScheduling.assertAllowed(input)
    const metadataIssue = productMetadataIssues(input)[0]
    if (metadataIssue) throw new ProductApiError(400, 'INVALID_PRODUCT_METADATA', metadataIssue.message)
    const imageLimitError = productImageLimitError(input.commerceKind, input)
    if (imageLimitError) throw new ProductApiError(400, 'PRODUCT_MEDIA_LIMIT', imageLimitError)
    const client = this.requireClient()
    if (input.commerceKind === 'tester') return this.saveTester(null, input, actor)
    let operation = 'product.map'
    try {
      const columns = toProductColumns(input)
      operation = 'category.resolve'
      await this.assignCategory(columns, input.categoryId, null, actor)
      if (input.status === 'Published') columns.published_at = new Date().toISOString()
      operation = 'catalog.save'
      const { data, error } = await client.rpc('save_catalog_product', {
        p_product_id: null, p_patch: columns, p_variants: normalizedVariants(input),
      })
      if (error) {
        const mapped = databaseError(error)
        if (mapped.status >= 500) this.logCreateDatabaseFailure(operation, error, actor)
        throw mapped
      }
      operation = 'product.audit'
      await this.audit('product.create', data.product.id, actor)
      operation = 'product.response'
      return catalogDto(data)
    } catch (error) {
      if (!(error instanceof ProductApiError)) {
        this.logger.error?.({
          event: 'product.create.failed',
          operation,
          code: diagnosticCode(error?.code ?? error?.name),
          requestId: actor?.requestId,
        })
      }
      throw error
    }
  }

  async update(id, input, actor) {
    await this.saleScheduling.assertAllowed(input)
    const client = this.requireClient()
    const existing = await this.get(id)
    assertReadRevision(input.expectedRevision, existing.catalogRevision)
    const metadataIssue = productMetadataIssues(input, existing)[0]
    if (metadataIssue) throw new ProductApiError(400, 'INVALID_PRODUCT_METADATA', metadataIssue.message)
    if (!scheduledWriteRequested(input)) await this.saleScheduling.assertAllowed(input,existing)
    if (input.commerceKind && input.commerceKind !== existing.commerceKind) throw new ProductApiError(400, 'INVALID_REQUEST', 'Product kind is immutable.')
    if (imageFieldsChanged(input, existing) || ['cardImage', 'cardHoverImage'].some((key) => Object.hasOwn(input, key) && input[key] !== existing[key])) {
      const imageLimitError = productImageLimitError(existing.commerceKind, { ...existing, ...input })
      if (imageLimitError) throw new ProductApiError(400, 'PRODUCT_MEDIA_LIMIT', imageLimitError)
    }
    if (existing.commerceKind === 'tester') return this.saveTester(id, input, actor, existing)
    const columns = toProductColumns(input)
    if (Object.hasOwn(input, 'categoryId')) {
      await this.assignCategory(columns, input.categoryId, existing.categoryId)
    } else if (Object.hasOwn(input, 'isAttar')) {
      columns.is_attar = existing.category ? isAttarCategory(existing.category) : Boolean(input.isAttar)
    }
    if (input.salePrice != null && input.salePrice !== 0 && input.salePrice >= (input.price ?? existing.price)) {
      throw new ProductApiError(400, 'INVALID_REQUEST', 'Sale price must be below price.')
    }
    if (input.price !== undefined && existing.salePrice != null && existing.salePrice !== 0 &&
      (input.salePrice === undefined ? existing.salePrice : input.salePrice) >= input.price) {
      throw new ProductApiError(400, 'INVALID_REQUEST', 'Sale price must be below price.')
    }
    if (input.status === 'Published') {
      columns.active = true
      if (!existing.publishedAt) columns.published_at = new Date().toISOString()
    } else if (input.status === 'Archived') {
      columns.active = false
    }
    const { data, error } = await client.rpc('save_catalog_product', {
      p_product_id: id, p_patch: columns, p_variants: normalizedVariants(input),
      // Pin legacy price-only writes too. Canonical/stock writes still require
      // the caller's revision; an omitted token must not become a stock override.
      p_expected_revision: input.expectedRevision ?? (input.variants || input.variations?.length || Object.hasOwn(input,'stockQuantity') ? null : existing.catalogRevision),
    })
    if (error) throw databaseError(error)
    if (!data) throw notFound()
    await this.audit(input.status === 'Archived' ? 'product.archive' : 'product.update', id, actor)
    return catalogDto(data)
  }

  async archive(id, actor) {
    const client = this.requireClient()
    await this.get(id)
    const { data, error } = await client.from('products')
      .update({ status: 'Archived', active: false }).eq('id', id).in('commerce_kind', ['standard','tester']).select('*').maybeSingle()
    if (error) throw databaseError(error)
    if (!data) throw notFound()
    await this.audit('product.archive', id, actor)
    return toProductDto(data)
  }

  async saveTester(id, input, actor, existing = null) {
    await this.saleScheduling.assertAllowed(input)
    if (id) {
      existing ??= await this.get(id)
      assertReadRevision(input.expectedRevision,existing.catalogRevision)
      if (!scheduledWriteRequested(input)) await this.saleScheduling.assertAllowed(input,existing)
    }
    const mediaChanged = imageFieldsChanged(input, existing) ||
      ['cardImage', 'cardHoverImage'].some(key => Object.hasOwn(input, key) && input[key] !== existing?.[key])
    if (mediaChanged) {
      const main = input.image ?? existing?.image
      const gallery = input.gallery ?? existing?.gallery ?? []
      const imageError=fiveImageCollectionError(main,gallery)
      if (imageError) throw new ProductApiError(400,'INVALID_TESTER_IMAGES',imageError)
      const allowed = new Set([main, ...gallery])
      for (const key of ['cardImage', 'cardHoverImage']) {
        const url = input[key] ?? existing?.[key]
        if (url && !allowed.has(url)) throw new ProductApiError(400,'INVALID_TESTER_IMAGES','Tester card images must use the main image or one of the four gallery images.')
      }
    }
    if (input.variants?.some(variant => Object.hasOwn(variant, 'standardManualAvailable'))) {
      throw new ProductApiError(400, 'INVALID_REQUEST', 'Standard availability does not apply to testers.')
    }
    if (Buffer.byteLength(JSON.stringify(input),'utf8')>32768) throw new ProductApiError(413,'REQUEST_TOO_LARGE','Tester catalog request exceeds 32 KiB.')
    const columns = toProductColumns(input)
    await this.assignCategory(columns, Object.hasOwn(input, 'categoryId') ? input.categoryId : existing?.categoryId ?? null, existing?.categoryId ?? null)
    columns.bottle_size = '5 ml'
    if (columns.status === 'Published') columns.active = true
    if (columns.status === 'Archived') columns.active = false
    if (input.variations?.length || input.variants?.length > 1 || input.bottleSize && input.bottleSize !== '5 ml') throw new ProductApiError(400,'INVALID_REQUEST','Testers require one structured 5 ml variant.')
    const prior = existing?.variants?.[0]
    const variant = input.variants?.[0] ?? { ...(prior?.id ? { id: prior.id } : {}), optionName:'Size', optionValue:'5 ml',
      sku:input.sku ?? prior?.sku, regularPrice:input.price ?? prior?.regularPrice, salePrice:Object.hasOwn(input,'salePrice') ? input.salePrice || null : prior?.salePrice ?? null,
      stockQuantity:input.stockQuantity ?? prior?.stockQuantity ?? 0, active:prior?.active ?? true,
      displayOrder:0 }
    // Tester merchandising intent is independent of the variant's derived stock flag.
    const manualAvailable = input.testerAvailable ?? input.variants?.[0]?.available ?? existing?.testerAvailable ?? true
    const {data,error} = await this.requireClient().rpc('save_tester_product', { p_product_id:id,p_patch:columns,p_variant:{...variant,available:manualAvailable},
      p_source_product_id:Object.hasOwn(input,'sourceProductId') ? input.sourceProductId : existing?.sourceProductId ?? null,
      p_expected_revision:input.expectedRevision ?? null,p_actor_id:actor.userId,p_request_id:actor.requestId })
    if(error) throw databaseError(error)
    return { ...catalogDto(data), sourceProductId:data.tester.source_product_id }
  }

  async assignCategory(columns, categoryId, currentCategoryId = null, createActor = null) {
    if (categoryId == null) {
      columns.category_id = null
      columns.category_name = ''
      columns.is_attar = false
      return
    }
    const { data, error } = await this.requireClient().from('categories')
      .select('id,name,status,active').eq('id', categoryId).maybeSingle()
    if (error) {
      const mapped = databaseError(error)
      if (createActor && mapped.status >= 500) this.logCreateDatabaseFailure('category.resolve', error, createActor)
      throw mapped
    }
    if (!data || (categoryId !== currentCategoryId && (!data.active || data.status !== 'Published'))) {
      throw new ProductApiError(400, 'INVALID_CATEGORY', 'Category does not exist or is unavailable.')
    }
    columns.category_id = data.id
    columns.category_name = data.name
    columns.is_attar = isAttarCategory(data.name)
  }

  logCreateDatabaseFailure(operation, error, actor) {
    this.logger.error?.({
      event: 'product.database.failed',
      operation,
      resource: operation === 'category.resolve' ? 'categories' : 'products',
      code: diagnosticCode(error?.code),
      ...(safeIdentifier(error?.constraint) ? { constraint: error.constraint } : {}),
      requestId: actor?.requestId,
    })
  }

  async audit(action, id, actor) {
    try {
      const { error } = await this.requireClient().from('admin_audit_logs').insert({
        admin_id: actor.userId,
        action,
        resource: 'products',
        resource_id: id,
        permission_key: 'products.manage',
        request_id: actor.requestId,
        metadata: {},
      })
      if (error) throw error
    } catch {
      this.logger.warn?.({ event: 'product.audit_failed', action, resourceId: id, requestId: actor.requestId })
    }
  }
}

function notFound() {
  return new ProductApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.')
}

function assertReadRevision(expected, actual) {
  if (expected != null && expected !== actual) throw new ProductApiError(409,'CATALOG_STALE','Catalog changed. Reload the product before saving.')
}

function normalizedVariants(input) {
  try { return toCatalogVariants(input) } catch {
    throw new ProductApiError(400, 'INVALID_REQUEST', 'Variant configuration is invalid.')
  }
}

function catalogDto(data) {
  const tester = data.product.commerce_kind === 'tester' ? data.variants[0] : null
  return { ...toProductDto(data.product), ...(tester ? { stockQuantity:tester.stock_quantity, ...(data.tester ? {testerAvailable:data.tester.manual_available} : {}) } : {}), variants: data.variants.map((row) => ({
    id: row.id, optionName: row.option_name, optionValue: row.option_value,
    sku: row.sku, regularPrice: Number(row.regular_price),
    salePrice: row.sale_price == null ? null : Number(row.sale_price),
    saleStartsAt: toSaleTimestamp(row.sale_starts_at), saleEndsAt: toSaleTimestamp(row.sale_ends_at),
    stockQuantity: row.stock_quantity, active: row.active, available: row.available,
    ...(data.product.commerce_kind !== 'tester' && typeof row.standard_manual_available === 'boolean'
      ? { standardManualAvailable: row.standard_manual_available } : {}),
    displayOrder: row.display_order,
  })) }
}

function databaseError(error) {
  if (!error) return new ProductApiError(503,'PRODUCT_SERVICE_UNAVAILABLE','Product service is unavailable.')
  if (error.code === '42501' && error.message === 'TESTER_PERMISSION_DENIED') return new ProductApiError(403,'PERMISSION_DENIED','Product access denied.')
  if (error.message?.startsWith('TESTER_')) return new ProductApiError(400,'INVALID_REQUEST','Tester catalog fields are invalid.')
  if (error.message === 'CATALOG_STALE') return new ProductApiError(409, 'CATALOG_STALE', 'Catalog changed. Reload the product before saving stock.')
  if (error.code === 'P0002') return notFound()
  if (error.code === '22023') {
    const safeMessages = [
      'Published products require a size or explicit variants.',
      'Published products require an active variant.',
      'Stock requires a size or explicit variants.',
      'Multi-variant inventory requires explicit variants.',
    ]
    return new ProductApiError(400, 'INVALID_REQUEST', safeMessages.includes(error.message)
      ? error.message : 'Catalog variant configuration is invalid.')
  }
  if (error.code === '23505') return new ProductApiError(409, 'PRODUCT_CONFLICT', 'A product slug, SKU, or variant option already exists.')
  if (error.code === '23503') return new ProductApiError(400, 'INVALID_CATEGORY', 'Category reference is invalid.')
  if (error.code === '23514' || error.code === '22P02') {
    return new ProductApiError(400, 'INVALID_REQUEST', 'Product data violates a database constraint.')
  }
  return new ProductApiError(500, 'PRODUCT_SERVICE_ERROR', 'The product request could not be completed.')
}

export function assertSchedulingDisabled(input){
  if(scheduledWriteRequested(input))throw new ProductApiError(409,'SALE_SCHEDULING_DISABLED','Scheduled sale writes await coordinated storefront activation.')
}

function isAttarCategory(name) {
  return /^\s*attars?\s*$/i.test(name ?? '')
}

function diagnosticCode(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(value) ? value : 'unknown'
}

function safeIdentifier(value) {
  return typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(value)
}
