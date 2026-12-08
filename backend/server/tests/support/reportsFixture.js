// Read-only in-memory fixtures. No Supabase client or environment is loaded.
export const orders = [
  { id: 'one', order_number: 'RF-ONE', customer_id: null, customer_name: 'Guest', status: 'Pending', payment_method: 'Cash on Delivery', payment_status: 'Unpaid', total: 3100, discount: 0, coupon_code: '', created_at: '2026-11-15T19:15:00.000Z' },
  { id: 'two', order_number: 'RF-TWO', customer_id: 'customer', customer_name: 'Customer', status: 'Delivered', payment_method: 'Bank Transfer', payment_status: 'Paid', total: 5000, discount: 500, coupon_code: 'ROYAL10', created_at: '2026-11-15T07:00:00.000Z' },
  { id: 'three', order_number: 'RF-THREE', customer_id: null, customer_name: 'Guest', status: 'Cancelled', payment_method: 'Cash on Delivery', payment_status: 'Unpaid', total: 2000, discount: 0, coupon_code: '', created_at: '2026-11-10T07:00:00.000Z' },
  { id: 'old', order_number: 'RF-OLD', customer_id: null, customer_name: 'Older', status: 'Delivered', payment_method: 'Cash on Delivery', payment_status: 'Paid', total: 1000, discount: 0, coupon_code: '', created_at: '2026-10-15T07:00:00.000Z' },
]
orders.forEach(order => { order.shipping_fee = 200; order.subtotal = order.total + order.discount - order.shipping_fee })
const orderItems = [
  { id: 'i1', order_id: 'one', product_id: 'baraan', product_name: 'Baraan', quantity: 1, line_total: 2900, line_kind: 'normal_variant', pack_id: null },
  { id: 'i2', order_id: 'two', product_id: null, product_name: 'Discovery Pack', quantity: 1, line_total: 5300, line_kind: 'fixed_tester_pack', pack_id: 'pack' },
  { id: 'i3', order_id: 'three', product_id: 'baraan', product_name: 'Baraan', quantity: 1, line_total: 2000, line_kind: 'normal_variant', pack_id: null },
]
export function fixtureClient(overrides = {}) {
  const tables = {
    orders, order_items: orderItems,
    product_variants: [
      { id: 'v1', product_id: 'baraan', option_value: '50 ml', sku: 'B-50', stock_quantity: 3, active: true },
      { id: 'v2', product_id: 'baraan', option_value: '100 ml', sku: 'B-100', stock_quantity: 0, active: true },
      { id: 'v3', product_id: 'baraan', option_value: 'Tester', sku: 'B-T', stock_quantity: 12, active: true },
    ],
    products: [{ id: 'baraan', name: 'Baraan', commerce_kind: 'standard', is_attar: false, status: 'Published', active: true }],
    ...overrides,
  }
  const reads = []
  class Query {
    constructor(table) { this.table = table; this.filters = []; this.sorts = []; this.start = 0; this.end = Infinity; this.options = {} }
    select(_columns, options = {}) { this.options = options; return this }
    eq(column, value) { this.filters.push(row => row[column] === value); return this }
    gte(column, value) { this.filters.push(row => row[column] >= value); return this }
    lt(column, value) { this.filters.push(row => row[column] < value); return this }
    lte(column, value) { this.filters.push(row => row[column] <= value); return this }
    in(column, values) { this.filters.push(row => values.includes(column.split('.').reduce((value,key)=>value?.[key],row))); return this }
    order(column, { ascending = true } = {}) { this.sorts.push({ column, ascending }); return this }
    range(start, end) { this.start = start; this.end = end; return this }
    then(resolve, reject) {
      reads.push(this.table)
      const source = this.table === 'product_variants' ? tables[this.table].map(row => ({ ...row, products: tables.products.find(product => product.id === row.product_id) })) : tables[this.table]
      const rows = source.filter(row => this.filters.every(filter => filter(row)))
      rows.sort((a, b) => { for (const { column, ascending } of this.sorts) { if (a[column] < b[column]) return ascending ? -1 : 1; if (a[column] > b[column]) return ascending ? 1 : -1 } return 0 })
      return Promise.resolve({ data: this.options.head ? null : rows.slice(this.start, this.end + 1), count: this.options.count === 'exact' ? rows.length : null, error: null }).then(resolve, reject)
    }
  }
  return { reads, from: table => new Query(table) }
}

