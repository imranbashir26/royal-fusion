import { CollectionAdminService } from './collectionAdminService.js'
import { promotionPlacements, promotionValidity, instantMicros, createPromotionSchema } from '../schemas/promotions.js'
import { promotionColumns, promotionColumnsFor, promotionDto, publicPromotionDto } from '../mappers/promotionMapper.js'

export class PromotionError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code }
}
const unavailable = () => new PromotionError(503, 'PROMOTIONS_UNAVAILABLE', 'Campaign service is temporarily unavailable.')
const current = (query, at) => query.or(`starts_at.is.null,starts_at.lte.${at}`).or(`ends_at.is.null,ends_at.gte.${at}`)
export class PromotionsService {
  constructor(client, logger = console, now = () => new Date().toISOString()) { this.client = client; this.logger = logger; this.now = now }
  source() { if (!this.client) throw unavailable(); return this.client }
  async run(query) {
    let result
    try { result = await query } catch { throw unavailable() }
    if (result.error?.code === '23505') throw new PromotionError(409, 'PROMOTION_SLUG_CONFLICT', 'This campaign slug already exists.')
    if (result.error) throw unavailable()
    return result
  }
  async summary() {
    const at = this.now(), base = () => this.source().from('promotions').select('id', { count: 'exact', head: true })
    const count = async query => { const result = await this.run(query); if (result.count == null) throw unavailable(); return result.count }
    const [total, live, scheduled, inactive, expired] = await Promise.all([
      count(base()), count(current(base().eq('active', true), at)), count(base().eq('active', true).gt('starts_at', at).or(`ends_at.is.null,ends_at.gte.${at}`)),
      count(base().eq('active', false)), count(base().eq('active', true).lt('ends_at', at)),
    ])
    return { total, live, scheduled, inactive, expired, asOf: at }
  }
  async list(filters) {
    const at = this.now()
    let query = this.source().from('promotions').select(promotionColumns, { count: 'exact' })
    if (filters.search) { const pattern = JSON.stringify(`%${filters.search.replace(/[\\%_]/g, '\\$&')}%`); query = query.or(`name.ilike.${pattern},slug.ilike.${pattern}`) }
    if (filters.placement !== 'All') query = query.eq('placement', filters.placement)
    if (filters.activation !== 'All') query = query.eq('active', filters.activation === 'Active')
    if (filters.validity === 'Current') query = current(query, at)
    if (filters.validity === 'Scheduled') query = query.gt('starts_at', at).or(`ends_at.is.null,ends_at.gte.${at}`)
    if (filters.validity === 'Expired') query = query.lt('ends_at', at)
    if (filters.validity === 'Unscheduled') query = query.is('starts_at', null).is('ends_at', null)
    const { data, count } = await this.run(query.order('display_order', { ascending: true }).order('created_at', { ascending: false }).order('id', { ascending: true }).range((filters.page - 1) * filters.pageSize, filters.page * filters.pageSize - 1))
    return { items: (data ?? []).map(row => promotionDto(row, at)), total: count ?? 0, page: filters.page, pageSize: filters.pageSize, asOf: at }
  }
  async get(id) {
    const { data } = await this.run(this.source().from('promotions').select(promotionColumns).eq('id', id).maybeSingle())
    if (!data) throw new PromotionError(404, 'PROMOTION_NOT_FOUND', 'Campaign not found.')
    return promotionDto(data, this.now())
  }
  async imageOptions(productId) {
    try { return await new CollectionAdminService(this.source(), this.logger).bannerOptions(productId) }
    catch { throw new PromotionError(503, 'PROMOTION_IMAGES_UNAVAILABLE', 'Authorized product photography could not be loaded. Choose a published active product and try again.') }
  }
  async assertImage(input, existing) {
    // Retain references when a product later retires its original media row.
    if (existing && input.imageUrl === existing.imageUrl && input.imagePublicId === existing.imagePublicId) return
    if (!input.imageUrl && !input.imagePublicId) return
    try { await new CollectionAdminService(this.source(), this.logger).assertReusableBanner({ bannerSecureUrl: input.imageUrl, bannerCloudinaryPublicId: input.imagePublicId }) }
    catch { throw new PromotionError(400, 'INVALID_PROMOTION_IMAGE', 'Choose an image with a saved media identity that is still referenced by a published active product.') }
  }
  async save(id, input, actor) {
    const existing = id ? await this.get(id) : null
    if (existing && existing.updatedAt !== input.expectedUpdatedAt) throw new PromotionError(409, 'PROMOTION_REVISION_CONFLICT', 'This campaign changed. Close and reopen it before saving.')
    await this.assertImage(input, existing)
    let query = this.source().from('promotions')
    const columns = promotionColumnsFor(input)
    if (existing) {
      // Advance the existing timestamp revision even if the deployed trigger is absent.
      const previous = instantMicros(existing.updatedAt), clock = instantMicros(this.now()), next = clock > previous ? clock : previous + 1n
      columns.updated_at = new Date(Number(next / 1000n)).toISOString().replace(/Z$/, `${String(next % 1000n).padStart(3, '0')}Z`)
    }
    query = id ? query.update(columns).eq('id', id).eq('updated_at', input.expectedUpdatedAt) : query.insert(columns)
    const { data } = await this.run(query.select(promotionColumns).maybeSingle())
    if (!data) throw new PromotionError(409, 'PROMOTION_REVISION_CONFLICT', 'This campaign changed. Close and reopen it before saving.')
    try {
      const audit = await this.source().from('admin_audit_logs').insert({ admin_id: actor.userId, permission_key: 'homepage.manage', resource: 'promotions', resource_id: data.id,
        action: id ? 'promotion.update' : 'promotion.create', request_id: actor.requestId, metadata: {} })
      if (audit.error) throw audit.error
    } catch { this.logger.warn?.({ event: 'promotion.audit_failed', resourceId: data.id, requestId: actor.requestId }) }
    return promotionDto(data, this.now())
  }
  async publicList() {
    const at = this.now(), base = () => this.source().from('promotions').select(promotionColumns).eq('active', true).in('placement', promotionPlacements)
    // Fetch every live row with bounded pages, without exposing future/admin content.
    const rows = []
    for (let offset = 0;; offset += 200) {
      const { data } = await this.run(current(base(), at).order('display_order', { ascending: true }).order('id', { ascending: true }).range(offset, offset + 199))
      rows.push(...(data ?? [])); if (!data || data.length < 200) break
    }
    const future = await this.run(base().gt('starts_at', at).order('starts_at', { ascending: true }).range(0, 0))
    const nextStart = future.data?.[0]?.starts_at
    const boundaries = [...rows.map(row => row.ends_at).filter(Boolean).map(value => Number(instantMicros(value) / 1000n) + 1), ...(nextStart ? [Math.ceil(Number(instantMicros(nextStart)) / 1000)] : [])]
    const validRows = rows.filter(row => {
      const dto = promotionDto(row, at)
      return promotionValidity(row, at) === 'Current' && createPromotionSchema.safeParse(Object.fromEntries(Object.keys(createPromotionSchema.shape).map(key => [key, dto[key]]))).success
    })
    return { items: validRows.map(publicPromotionDto), asOf: at,
      refreshAt: new Date(Math.min(Date.parse(at) + 30000, ...boundaries)).toISOString() }
  }
}
