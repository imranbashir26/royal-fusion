import { batchSalePrices } from './catalogPricingService.js'

export class FinderApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

const columns = 'id,key,label,descriptors,copy,icon_key,product_id,active,display_order,created_at,updated_at'
const publicColumns = 'key,label,descriptors,copy,icon_key,product_id,display_order'
const productColumns = 'id,name,sku,bottle_size,scent_family,main_image_url,status,active,commerce_kind,is_attar,catalog_revision'

export class FragranceFinderService {
  constructor(client, logger = console) {
    this.client = client
    this.logger = logger
  }

  requireClient() {
    if (!this.client) throw new FinderApiError(503, 'FINDER_SERVICE_UNAVAILABLE', 'Finder service is unavailable.')
    return this.client
  }

  async listAdmin() {
    const { data, error } = await this.requireClient().from('fragrance_finder_preferences')
      .select(columns).order('display_order', { ascending: true })
    if (error) throw databaseError()
    const ids = [...new Set((data ?? []).map(row => row.product_id).filter(Boolean))]
    const products = ids.length ? await this.requireClient().from('products').select(productColumns).in('id', ids) : { data: [] }
    if (products.error) throw databaseError()
    const details = await this.presentProducts(products.data ?? [])
    return (data ?? []).map(row => ({ ...adminDto(row), assignedProduct: details.get(row.product_id) ?? null }))
  }

  async eligibleProducts(filters) {
    let query = this.requireClient().from('products')
      .select(filters ? productColumns : 'id,name', { count: 'exact' }).in('commerce_kind', ['standard','tester']).eq('status', 'Published').eq('active', true)
    if (filters?.type === 'tester') query = query.eq('commerce_kind', 'tester')
    if (['perfume', 'attar'].includes(filters?.type)) query = query.eq('commerce_kind', 'standard')
    if (filters?.type === 'attar') query = query.eq('is_attar', true)
    if (filters?.type === 'perfume') query = query.not('is_attar', 'is', true)
    if (filters?.search) {
      const term = filters.search.replaceAll('_', '\\_')
      query = query.or(`name.ilike.%${term}%,sku.ilike.%${term}%`)
    }
    query = query.order('name', { ascending: true }).order('id', { ascending: true })
    if (filters) query = query.range((filters.page - 1) * filters.pageSize, filters.page * filters.pageSize - 1)
    const { data, count, error } = await query
    if (error) throw databaseError()
    if (!filters) return (data ?? []).map((product) => ({ id: product.id, name: product.name }))
    const details = await this.presentProducts(data ?? [])
    return { items: [...details.values()], total: count ?? 0, page: filters.page, pageSize: filters.pageSize }
  }

  async presentProducts(products) {
    if (!products.length) return new Map()
    const client = this.requireClient(), ids = products.map(product => product.id)
    const result = new Map(products.map(product => [product.id, {
      id: product.id, name: product.name, sku: product.sku ?? '', size: product.bottle_size ?? '', scentFamily: product.scent_family ?? '', image: product.main_image_url ?? '',
      type: product.commerce_kind === 'tester' ? 'tester' : product.commerce_kind === 'standard' ? product.is_attar ? 'attar' : 'perfume' : 'unsupported',
      status: product.status, active: product.active,
      assignmentEligible: ['standard', 'tester'].includes(product.commerce_kind) && product.status === 'Published' && product.active === true,
      effectivePrice: null, pricingAt: null, validUntil: null, availability: 'unknown',
    }]))
    try {
      const variants = []
      for (let page = 0; ; page++) {
        const read = await client.from('product_variants').select('id,product_id,option_value,regular_price,stock_quantity,active,available,display_order')
          .in('product_id', ids).order('product_id', { ascending: true }).order('display_order', { ascending: true }).order('id', { ascending: true }).range(page * 500, page * 500 + 499)
        if (read.error) throw read.error
        variants.push(...(read.data ?? [])); if ((read.data ?? []).length < 500) break
      }
      const pricing = await batchSalePrices(client, variants.map(variant => variant.id))
      const revisions = await client.from('products').select('id,catalog_revision').in('id', ids)
      if (revisions.error) throw revisions.error
      for (const product of products) {
        if (!revisions.data?.some(row => row.id === product.id && String(row.catalog_revision ?? 0) === String(product.catalog_revision ?? 0))) continue
        const active = variants.filter(variant => variant.product_id === product.id && variant.active === true)
          .sort((a, b) => a.display_order - b.display_order || a.id.localeCompare(b.id))
        // Match the storefront's first available, in-stock canonical size; never
        // compute a sale from legacy product prices or a browser clock.
        const available = active.find(variant => variant.available === true && variant.stock_quantity > 0)
        const variant = available ?? active[0], price = variant && pricing.variants.get(variant.id)
        if (!price || price.regularPrice !== Number(variant.regular_price) || !Number.isFinite(price.effectivePrice)) continue
        Object.assign(result.get(product.id), { effectivePrice: price.effectivePrice, pricingAt: price.pricingAt, validUntil: price.validUntil,
          size: variant.option_value || product.bottle_size || '', availability: !result.get(product.id).assignmentEligible ? 'unavailable' : available ? 'available' : active.every(row => row.stock_quantity === 0) ? 'out_of_stock' : 'unavailable' })
      }
    } catch {
      // Keep configuration manageable when catalog/pricing reads fail. Unknown
      // prices and availability must not be inferred from stale parent fields.
      this.logger.warn?.({ event: 'finder.product_presentation_unavailable' })
    }
    return result
  }

  async update(key, input, actor) {
    const client = this.requireClient()
    const { data: existing, error: readError } = await client.from('fragrance_finder_preferences')
      .select(columns).eq('key', key).maybeSingle()
    if (readError) throw databaseError()
    if (!existing) throw new FinderApiError(404, 'FINDER_PREFERENCE_NOT_FOUND', 'Finder preference does not exist.')

    if (input.productId) {
      const { data: product, error: productError } = await client.from('products')
        .select('id,status,active').in('commerce_kind', ['standard','tester']).eq('id', input.productId).maybeSingle()
      if (productError) throw databaseError()
      if (!product || product.status !== 'Published' || product.active !== true) {
        throw new FinderApiError(400, 'INVALID_FINDER_PRODUCT', 'Choose a published, active product.')
      }
    }

    let query = client.from('fragrance_finder_preferences')
      .update({ product_id: input.productId, active: input.active })
      .eq('key', key)
    if (input.expectedUpdatedAt) query = query.eq('updated_at', input.expectedUpdatedAt)
    const { data, error } = await query.select(columns).maybeSingle()
    if (error) throw databaseError()
    if (!data) throw new FinderApiError(input.expectedUpdatedAt ? 409 : 404, input.expectedUpdatedAt ? 'FINDER_CHANGED' : 'FINDER_PREFERENCE_NOT_FOUND', input.expectedUpdatedAt ? 'This preference changed. Cancel to reload its saved configuration before trying again.' : 'Finder preference does not exist.')
    await this.audit(data.id, key, input.productId, actor)
    return adminDto(data)
  }

  async listPublic() {
    const client = this.requireClient()
    const { data, error } = await client.from('fragrance_finder_preferences')
      .select(publicColumns).eq('active', true).order('display_order', { ascending: true })
    if (error) throw databaseError()
    const rows = data ?? []
    const ids = [...new Set(rows.map((row) => row.product_id).filter(Boolean))]
    let validIds = new Set()
    if (ids.length > 0) {
      const { data: products, error: productsError } = await client.from('products')
        .select('id').in('id', ids).in('commerce_kind', ['standard','tester']).eq('status', 'Published').eq('active', true)
      if (productsError) throw databaseError()
      validIds = new Set((products ?? []).map((product) => product.id))
    }
    return rows.map((row) => ({
      key: row.key,
      label: row.label,
      descriptors: row.descriptors,
      copy: row.copy,
      iconKey: row.icon_key,
      productId: validIds.has(row.product_id) ? row.product_id : null,
      displayOrder: row.display_order,
    }))
  }

  async audit(id, key, productId, actor) {
    try {
      const { error } = await this.requireClient().from('admin_audit_logs').insert({
        admin_id: actor.userId,
        action: 'fragrance_finder.update',
        resource: 'fragrance_finder_preferences',
        resource_id: id,
        permission_key: 'homepage.manage',
        request_id: actor.requestId,
        metadata: { key, productId },
      })
      if (error) throw error
    } catch {
      this.logger.warn?.({ event: 'finder.audit_failed', key, requestId: actor.requestId })
    }
  }
}

function adminDto(row) {
  return {
    id: row.id,
    key: row.key,
    label: row.label,
    descriptors: row.descriptors,
    copy: row.copy,
    iconKey: row.icon_key,
    productId: row.product_id,
    active: row.active,
    displayOrder: row.display_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function databaseError() {
  return new FinderApiError(500, 'FINDER_SERVICE_ERROR', 'Finder request could not be completed.')
}
