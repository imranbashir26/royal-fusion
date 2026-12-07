import { ReviewApiError, ReviewsV1Service } from './reviewsV1Service.js'

const fields = 'id,product_id,name,city,rating,product,text,featured,status,created_at,updated_at'
const publicFields = 'id,product_id,name,city,rating,text,status,created_at'
const maximumCandidates = 5000, batchSize = 500
const unavailable = () => new ReviewApiError(503, 'TESTIMONIALS_UNAVAILABLE', 'Testimonials are temporarily unavailable.')

export class TestimonialsService extends ReviewsV1Service {
  async productsById(ids) {
    const unique = [...new Set(ids.filter(Boolean))], products = new Map()
    for (let offset = 0; offset < unique.length; offset += 200) {
      const { data, error } = await this.requireClient().from('products')
        .select('id,name,slug,main_image_url,card_image_url,card_hover_image_url,status,active')
        .in('id', unique.slice(offset, offset + 200))
      if (error) throw unavailable()
      for (const product of data ?? []) products.set(product.id, product)
    }
    return products
  }

  async readCandidates(publicOnly = false) {
    const rows = [], seen = new Set()
    let total
    do {
      let query = this.requireClient().from('reviews').select(publicOnly ? publicFields : fields, { count: 'exact' })
      query = publicOnly ? query.eq('status', 'Approved').eq('featured', true).not('product_id', 'is', null)
        : query.or('status.eq.Approved,featured.eq.true')
      const result = await query.order('created_at', { ascending: false }).order('id', { ascending: true })
        .range(rows.length, rows.length + batchSize - 1)
      if (result.error || !Number.isInteger(result.count)) throw unavailable()
      if (result.count > maximumCandidates) throw new ReviewApiError(422, 'TESTIMONIAL_LIMIT', 'The feedback selection exceeds the 5,000-record safety limit. No partial figures are shown.')
      if (total !== undefined && total !== result.count) throw unavailable()
      total = result.count
      if (!Array.isArray(result.data) || result.data.length !== Math.min(batchSize, total - rows.length)) throw unavailable()
      for (const row of result.data) {
        if (seen.has(row.id)) throw unavailable()
        seen.add(row.id); rows.push(row)
      }
    } while (rows.length < total)
    return rows
  }

  async snapshot() {
    const rows = await this.readCandidates(), products = await this.productsById(rows.map(row => row.product_id))
    return rows.map(row => dto(row, products.get(row.product_id))).filter(row => row.eligible || row.featured)
  }

  async list(filters) {
    const rows = await this.snapshot()
    const summary = { eligible: rows.filter(row => row.eligible).length,
      featured: rows.filter(row => row.featured).length,
      notFeatured: rows.filter(row => row.eligible && !row.featured).length,
      displayed: rows.filter(row => row.displayed).length }
    const search = filters.search.toLowerCase()
    const selected = rows.filter(row => (!search || `${row.name} ${row.product} ${row.text}`.toLowerCase().includes(search))
      && (!filters.productId || row.productId === filters.productId)
      && (!filters.rating || row.rating === filters.rating)
      && (filters.featured === 'all' || row.featured === (filters.featured === 'featured')))
    selected.sort((a, b) => {
      const rating = filters.sort.startsWith('rating_') ? (b.rating - a.rating) * (filters.sort === 'rating_low' ? -1 : 1) : 0
      const date = (Date.parse(b.createdAt) - Date.parse(a.createdAt)) * (filters.sort === 'oldest' ? -1 : 1)
      return rating || date || a.id.localeCompare(b.id)
    })
    return { items: selected.slice((filters.page - 1) * filters.pageSize, filters.page * filters.pageSize),
      total: selected.length, page: filters.page, pageSize: filters.pageSize, summary }
  }

  async getPreview(id) {
    const row = await this.get(id), result = previewDto(row)
    if (!result.eligible && !result.featured) throw new ReviewApiError(404, 'TESTIMONIAL_NOT_FOUND', 'This review is not available for testimonial curation.')
    return result
  }

  async curate(id, input, actor) {
    const existing = await this.getPreview(id)
    if (input.featured && !existing.eligible) throw new ReviewApiError(409, 'TESTIMONIAL_INELIGIBLE', 'Only an Approved review for an active, Published product can be featured.')
    let query = this.requireClient().from('reviews').update({ featured: input.featured })
      .eq('id', id).eq('updated_at', input.expectedUpdatedAt)
    if (input.featured) query = query.eq('status', 'Approved')
    const result = await query.select(fields).maybeSingle()
    if (result.error) throw unavailable()
    if (!result.data) throw new ReviewApiError(409, 'REVIEW_CHANGED', 'This review changed. Refresh it before changing its featured selection.')
    try {
      const audit = await this.requireClient().from('admin_audit_logs').insert({
        admin_id: actor.userId, permission_key: 'homepage.manage', resource: 'reviews', resource_id: id,
        action: input.featured ? 'testimonial.feature' : 'testimonial.unfeature', request_id: actor.requestId,
      })
      if (audit.error) throw unavailable()
    } catch { this.logger.warn?.({ event: 'testimonials.audit_failed', reviewId: id, requestId: actor.requestId }) }
    const products = await this.productsById([result.data.product_id])
    return dto(result.data, products.get(result.data.product_id))
  }

  async publicList() {
    const rows = await this.readCandidates(true), products = await this.productsById(rows.map(row => row.product_id))
    return rows.filter(row => eligibility(row, products.get(row.product_id)) === null).map(row => {
      const product = products.get(row.product_id)
      return { id: row.id, name: row.name, city: row.city || '', rating: row.rating, text: row.text,
        createdAt: row.created_at, product: product.name, productSlug: product.slug,
        productImage: product.card_hover_image_url || product.card_image_url || product.main_image_url || '',
        imageCover: Boolean(product.card_hover_image_url) }
    })
  }
}

function eligibility(row, product) {
  if (row.status !== 'Approved') return 'Review is not Approved.'
  if (!product) return 'Associated product is unavailable or deleted.'
  if (!product.active || product.status !== 'Published') return 'Associated product must be active and Published.'
  if (!row.name?.trim() || !row.text?.trim() || !Number.isInteger(row.rating) || row.rating < 1 || row.rating > 5) return 'Original feedback is incomplete.'
  return null
}
function dto(row, product) {
  const reason = eligibility(row, product)
  return { id: row.id, productId: row.product_id, product: product?.name || row.product || 'Product unavailable',
    productImage: product?.main_image_url || '', productStatus: product?.status || null, productActive: product?.active === true,
    name: row.name, city: row.city || '', rating: row.rating, text: row.text, status: row.status,
    featured: row.featured, eligible: reason === null, displayed: row.featured && reason === null, eligibilityReason: reason,
    createdAt: row.created_at, updatedAt: row.updated_at }
}
function previewDto(row) {
  const reason = eligibility(row, row.productStatus ? { status: row.productStatus, active: row.productActive } : null)
  return { ...row, eligible: reason === null, displayed: row.featured && reason === null, eligibilityReason: reason }
}
