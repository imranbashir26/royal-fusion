import { randomUUID } from 'node:crypto'

/** In-memory PostgREST fixture; never initializes a remote database client. */
export function testimonialFixture() {
  const ids = { product: randomUUID(), inactive: randomUUID(), draft: randomUUID(), missing: randomUUID() }
  const db = { products: [
    { id: ids.product, name: 'Fixture perfume', slug: 'fixture-perfume', status: 'Published', active: true, main_image_url: 'https://example.invalid/photo.webp' },
    { id: ids.inactive, name: 'Inactive perfume', slug: 'inactive', status: 'Published', active: false },
    { id: ids.draft, name: 'Draft perfume', slug: 'draft', status: 'Draft', active: true },
  ], reviews: [], admin_audit_logs: [] }
  let version = 0
  const row = (values = {}) => ({ id: randomUUID(), product_id: ids.product, customer_id: 'PRIVATE_CUSTOMER_ID', name: 'Fixture Customer', city: 'Karachi', rating: 5,
    product: 'Fixture perfume', text: 'Original fixture feedback. Never rewrite this customer text.', status: 'Approved', featured: false,
    created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00.000Z', ...values })
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.orders = []; this.mode = 'read' }
    select(_fields, options) { this.count = options?.count; this.head = options?.head; return this }
    eq(key, value) { this.filters.push(row => row[key] === value); return this }
    in(key, values) { this.filters.push(row => values.includes(row[key])); return this }
    not(key, _op, value) { this.filters.push(row => row[key] !== value); return this }
    or(value) {
      if (value !== 'status.eq.Approved,featured.eq.true') throw new Error('Unexpected curation fixture expression')
      this.filters.push(row => row.status === 'Approved' || row.featured === true); return this
    }
    ilike(key, pattern) { this.filters.push(row => String(row[key]).toLowerCase().includes(pattern.replaceAll('%','').toLowerCase())); return this }
    order(key, options) { this.orders.push({ key, asc: options?.ascending }); return this }
    range(from, to) { this.from = from; this.to = to; return this }
    update(values) { this.mode = 'update'; this.values = values; return this }
    delete() { this.mode = 'delete'; return this }
    insert(values) { db[this.table].push({ id: randomUUID(), ...values }); return Promise.resolve({ error: null }) }
    maybeSingle() { const result = this.execute(); return Promise.resolve({ ...result, data: result.data[0] || null }) }
    then(resolve, reject) { return Promise.resolve(this.execute()).then(resolve, reject) }
    execute() {
      let rows = db[this.table].filter(row => this.filters.every(filter => filter(row))), count = rows.length
      if (this.mode === 'update') rows.forEach(row => Object.assign(row, this.values, { updated_at: new Date(Date.UTC(2026,11,3,0,0,0,++version)).toISOString() }))
      if (this.mode === 'delete') db[this.table] = db[this.table].filter(row => !rows.includes(row))
      rows = [...rows].sort((a,b) => {
        for (const order of this.orders) { const compared = typeof a[order.key] === 'number' ? a[order.key] - b[order.key] : String(a[order.key]).localeCompare(String(b[order.key])); if (compared) return compared * (order.asc ? 1 : -1) }
        return 0
      })
      if (this.from !== undefined) rows = rows.slice(this.from, this.to + 1)
      return { data: this.head ? null : structuredClone(rows), count: this.count ? count : null, error: null }
    }
  }
  return { db, ids, row, client: { from: table => new Query(table) } }
}
