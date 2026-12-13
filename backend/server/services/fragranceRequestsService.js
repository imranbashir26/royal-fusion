export class FragranceRequestError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code }
}
const unavailable = () => new FragranceRequestError(503, 'FRAGRANCE_REQUESTS_UNAVAILABLE', 'Fragrance requests are temporarily unavailable. Please try again later.')
const columns = 'id,product_type,fragrance_name,brand_name,customer_name,created_at'
const dto = row => ({ id: row.id, productType: row.product_type, fragranceName: row.fragrance_name,
  brandName: row.brand_name, customerName: row.customer_name, createdAt: row.created_at,
  ...(Object.hasOwn(row, 'email') ? { email: row.email, whatsapp: row.whatsapp } : {}) })
export class FragranceRequestsService {
  constructor(client) { this.client = client }
  db() { if (!this.client) throw unavailable(); return this.client }
  async submit({ submissionKey, ...payload }) {
    const { data, error } = await this.db().rpc('submit_fragrance_request_018', { p_submission_key: submissionKey, p_payload: payload })
    if (error?.message?.includes('RF_REQUEST018_REPLAY_CONFLICT')) throw new FragranceRequestError(409, 'FRAGRANCE_REQUEST_CONFLICT', 'The saved request differs from this submission. Please start a new request.')
    if (error) throw unavailable()
    if (!data || typeof data.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.id) || typeof data.createdAt !== 'string' || !Number.isFinite(Date.parse(data.createdAt))) throw unavailable()
    // No contact details, payload hashes or duplicate-email information in public DTOs.
    return { id: data.id, createdAt: data.createdAt }
  }
  async list({ page, pageSize, productType, search }) {
    let query = this.db().from('fragrance_requests').select(columns, { count: 'exact' })
    if (productType) query = query.eq('product_type', productType)
    if (search) {
      const term = search.replace(/[\\%_]/g, '\\$&').replace(/\\/g, '\\\\').replace(/"/g, '\\"')
      query = query.or(['fragrance_name', 'brand_name', 'customer_name'].map(c => `${c}.ilike."%${term}%"`).join(','))
    }
    const { data, error, count } = await query.order('created_at', { ascending: false }).order('id', { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1)
    if (error || count == null) throw unavailable()
    return { items: (data ?? []).map(dto), page, pageSize, total: count }
  }
  async get(id) {
    const { data, error } = await this.db().from('fragrance_requests').select(`${columns},email,whatsapp`).eq('id', id).maybeSingle()
    if (error) throw unavailable()
    if (!data) throw new FragranceRequestError(404, 'FRAGRANCE_REQUEST_NOT_FOUND', 'Fragrance request not found.')
    return dto(data)
  }
  async statistics() {
    const { data, error } = await this.db().rpc('fragrance_request_statistics_018')
    if (error || !data || !Number.isSafeInteger(data.total) || !Number.isSafeInteger(data.perfume) || !Number.isSafeInteger(data.attar) || !Array.isArray(data.fragrances) || !Array.isArray(data.brands)) throw unavailable()
    const count = value => Number.isSafeInteger(value) && value >= 0
    if (![data.total, data.perfume, data.attar].every(count) || data.perfume + data.attar !== data.total) throw unavailable()
    const demand = (rows, fragrances) => rows.map(row => {
      if (!row || typeof row.brand !== 'string' || !row.brand.trim() || fragrances && (typeof row.fragrance !== 'string' || !row.fragrance.trim()) || ![row.total, row.perfume, row.attar].every(count) || row.perfume + row.attar !== row.total) throw unavailable()
      return { brand: row.brand, ...(fragrances ? { fragrance: row.fragrance } : {}), total: row.total, perfume: row.perfume, attar: row.attar }
    })
    return { total: data.total, perfume: data.perfume, attar: data.attar, fragrances: demand(data.fragrances, true), brands: demand(data.brands, false) }
  }
}
