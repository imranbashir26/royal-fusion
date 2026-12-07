const TIME_ZONE = 'Asia/Karachi'
const PAKISTAN_OFFSET_MS = 5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_ROWS = 10000
export const orderStatuses = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned', 'Refunded']
export function toPaisa(value) {
  if (value === null || value === undefined || !/^\d+(?:\.\d{1,2})?$/.test(String(value))) throw new Error('REPORT_DATA_INVALID')
  const [whole, fraction = ''] = String(value).split('.')
  const paisa = Number(BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0')))
  if (!Number.isSafeInteger(paisa)) throw new Error('REPORT_DATA_INVALID')
  return paisa
}
const plus = (a, b) => { const result = a + b; if (!Number.isSafeInteger(result)) throw new Error('REPORT_DATA_INVALID'); return result }
const rupees = value => value / 100
const money = value => rupees(toPaisa(value))
const dateKey = date => date.toISOString().slice(0, 10)
const localDate = instant => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant)
  const part = type => Number(parts.find(item => item.type === type)?.value)
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day')))
}
const day = (date, delta) => new Date(date.getTime() + delta * DAY_MS)
const month = (date, delta) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1))
const year = (date, delta) => new Date(Date.UTC(date.getUTCFullYear() + delta, 0, 1))
const boundary = date => new Date(date.getTime() - PAKISTAN_OFFSET_MS).toISOString()

export function reportPeriod({ period = 'monthly', offset = 0, from, to } = {}, now = new Date()) {
  if (!['weekly', 'monthly', 'yearly', 'custom'].includes(period) || !Number.isInteger(offset) || offset > 0 || offset < -120) throw new Error('INVALID_REPORT_PERIOD')
  const today = localDate(now)
  let start, end
  if (period === 'weekly') {
    const monday = day(today, -(today.getUTCDay() + 6) % 7)
    start = day(monday, offset * 7); end = day(start, 7)
  } else if (period === 'monthly') {
    start = month(today, offset); end = month(start, 1)
  } else if (period === 'yearly') {
    start = year(today, offset); end = year(start, 1)
  } else {
    if (offset !== 0 || !/^\d{4}-\d{2}-\d{2}$/.test(from ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(to ?? '')) throw new Error('INVALID_REPORT_PERIOD')
    start = new Date(`${from}T00:00:00.000Z`); end = day(new Date(`${to}T00:00:00.000Z`), 1)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || dateKey(start) !== from || dateKey(day(end, -1)) !== to || end <= start || (end - start) / DAY_MS > 366) throw new Error('INVALID_REPORT_PERIOD')
  }
  return { period, offset, from: dateKey(start), to: dateKey(day(end, -1)), start: boundary(start), end: boundary(end), startDay: start, endDay: end, timeZone: TIME_ZONE }
}

const activeOrder = order => !['Cancelled', 'Returned', 'Refunded'].includes(order.status) && order.payment_status !== 'Refunded'
export function summarizeOrders(orders, period) {
  const useMonths = period.period === 'yearly' || (period.endDay - period.startDay) / DAY_MS > 62
  const buckets = []
  for (let cursor = period.startDay; cursor < period.endDay; cursor = useMonths ? month(cursor, 1) : day(cursor, 1)) {
    const next = useMonths ? month(cursor, 1) : day(cursor, 1)
    buckets.push({ label: useMonths ? cursor.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) : dateKey(cursor).slice(5), from: dateKey(cursor), to: dateKey(new Date(Math.min(next, period.endDay))), orderValue: 0, orders: 0 })
  }
  const payments = new Map(), coupons = new Map(), customers = new Set(), statuses = new Map(orderStatuses.map(status => [status, 0]))
  let orderValue = 0, recordedOrderValue = 0, paidOrderValue = 0, discounts = 0, merchandiseSubtotal = 0, shipping = 0, activeOrders = 0, cancelled = 0, returned = 0, guestOrders = 0
  for (const order of orders) {
    const total = toPaisa(order.total), discount = toPaisa(order.discount), subtotal = toPaisa(order.subtotal), freight = toPaisa(order.shipping_fee)
    if (plus(subtotal, freight) - discount !== total || !statuses.has(order.status)) throw new Error('REPORT_DATA_INVALID')
    recordedOrderValue = plus(recordedOrderValue, total)
    statuses.set(order.status, statuses.get(order.status) + 1)
    if (order.status === 'Cancelled') cancelled++
    if (['Returned', 'Refunded'].includes(order.status) || order.payment_status === 'Refunded') returned++
    if (order.customer_id) customers.add(order.customer_id); else guestOrders++
    const method = order.payment_method || 'Unspecified'
    const payment = payments.get(method) ?? { method, orders: 0, eligibleOrders: 0, orderValue: 0, paidOrders: 0, paidOrderValue: 0 }
    payment.orders++; payments.set(method, payment)
    if (!activeOrder(order)) continue
    activeOrders++; payment.eligibleOrders++
    payment.orderValue = plus(payment.orderValue, total)
    orderValue = plus(orderValue, total); discounts = plus(discounts, discount)
    merchandiseSubtotal = plus(merchandiseSubtotal, subtotal); shipping = plus(shipping, freight)
    if (order.payment_status === 'Paid') { paidOrderValue = plus(paidOrderValue, total); payment.paidOrders++; payment.paidOrderValue = plus(payment.paidOrderValue, total) }
    const local = dateKey(new Date(Date.parse(order.created_at) + PAKISTAN_OFFSET_MS))
    const bucket = buckets.find(item => local >= item.from && local < item.to)
    if (!bucket) throw new Error('REPORT_DATA_INVALID')
    bucket.orders++; bucket.orderValue = plus(bucket.orderValue, total)
    if (order.coupon_code?.trim()) {
      const code = order.coupon_code.trim().toUpperCase(), coupon = coupons.get(code) ?? { code, orders: 0, discount: 0 }
      coupon.orders++; coupon.discount = plus(coupon.discount, discount); coupons.set(code, coupon)
    }
  }
  const averageOrderValue = activeOrders ? rupees(Number((BigInt(orderValue) + BigInt(Math.floor(activeOrders / 2))) / BigInt(activeOrders))) : null
  return { orders: orders.length, activeOrders, recordedOrderValue: rupees(recordedOrderValue), orderValue: rupees(orderValue), paidOrderValue: rupees(paidOrderValue), merchandiseSubtotal: rupees(merchandiseSubtotal), shipping: rupees(shipping), discounts: rupees(discounts), averageOrderValue, cancelled, returned, registeredCustomers: customers.size, guestOrders,
    statusBreakdown: [...statuses].map(([status, orders]) => ({ status, orders })),
    trend: buckets.map(row => ({ ...row, orderValue: rupees(row.orderValue) })),
    paymentMethods: [...payments.values()].map(row => ({ ...row, orderValue: rupees(row.orderValue), paidOrderValue: rupees(row.paidOrderValue) })).sort((a,b) => b.orders-a.orders || a.method.localeCompare(b.method)),
    coupons: [...coupons.values()].map(row => ({ ...row, discount: rupees(row.discount) })).sort((a,b) => b.discount-a.discount || a.code.localeCompare(b.code)) }
}

export class AdminReportsService {
  constructor(client, logger = console) { this.client = client; this.logger = logger }
  async read(query, operation) {
    if (!this.client) throw new Error('REPORT_UNAVAILABLE')
    try { const result = await query; if (result.error) throw result.error; return result }
    catch (error) { this.logger.warn?.({ event: 'admin_report.read_failed', operation, category: error?.code ?? 'TRANSPORT_FAILURE' }); throw new Error('REPORT_UNAVAILABLE') }
  }
  async bounded(select, operation) {
    const first = await this.read(select().range(0,499), operation)
    if (first.count == null || first.count > MAX_ROWS) throw new Error('REPORT_LIMIT_EXCEEDED')
    const rows = [...(first.data ?? [])]
    for (let offset=500; offset<first.count; offset+=500) rows.push(...((await this.read(select().range(offset,offset+499),operation)).data ?? []))
    if (rows.length !== first.count || new Set(rows.map(row=>row.id)).size !== rows.length) throw new Error('REPORT_UNAVAILABLE')
    return rows
  }
  async orderRows(period) {
    const columns = 'id,order_number,customer_id,customer_name,status,payment_method,payment_status,subtotal,shipping_fee,total,discount,coupon_code,created_at'
    return this.bounded(() => this.client.from('orders').select(columns,{count:'exact'}).gte('created_at',period.start).lt('created_at',period.end).order('created_at',{ascending:false}).order('id',{ascending:false}), 'orders')
  }
  async countOrders(status) {
    let query=this.client.from('orders').select('id',{count:'exact',head:true})
    if(status)query=query.eq('status',status)
    const result=await this.read(query,'order_count');if(result.count==null)throw new Error('REPORT_UNAVAILABLE');return result.count
  }
  async inventoryRows() {
    const rows = await this.bounded(() => this.client.from('product_variants').select('id,product_id,option_value,sku,stock_quantity,active,products!inner(id,name,commerce_kind,is_attar,status,active)',{count:'exact'})
      .eq('active',true).lte('stock_quantity',5).in('products.commerce_kind',['standard','tester']).order('stock_quantity',{ascending:true}).order('id',{ascending:true}), 'inventory')
    return rows.map(row => {
      const product=row.products
      if(!product || product.commerce_kind==='tester_pack' || !Number.isInteger(row.stock_quantity) || row.stock_quantity<0)throw new Error('REPORT_DATA_INVALID')
      return { id:row.id,productId:row.product_id,product:product.name,variant:row.option_value,sku:row.sku,stock:row.stock_quantity,type:product.commerce_kind==='tester'?'Tester':product.is_attar?'Attar':'Perfume',productStatus:product.status,productActive:product.active,variantActive:row.active }
    })
  }
  async inventoryAlerts({page=1,pageSize=20,search='',stock='all',type='all',export:full=false}={}) {
    const all=await this.inventoryRows(), term=search.toLocaleLowerCase()
    const filtered=all.filter(row => (!term||`${row.product} ${row.sku} ${row.variant}`.toLocaleLowerCase().includes(term)) && (stock==='all'||(stock==='out' ? row.stock===0 : row.stock>0)) && (type==='all'||row.type===type))
    return { items:full?filtered:filtered.slice((page-1)*pageSize,page*pageSize),total:filtered.length,page,pageSize,count:all.length,lowStock:all.filter(row=>row.stock>0).length,outOfStock:all.filter(row=>row.stock===0).length,exported:full,asOf:new Date().toISOString() }
  }
  async lowStock() {
    const result=await this.inventoryAlerts();return {count:result.count,lowStock:result.lowStock,outOfStock:result.outOfStock,items:result.items,asOf:result.asOf}
  }
  async topProducts(orders) {
    const ids=orders.filter(activeOrder).map(order=>order.id), products=new Map();let totalRows=0
    for(let i=0;i<ids.length;i+=100)for(let offset=0;;offset+=500){
      const result=await this.read(this.client.from('order_items').select('id,order_id,product_id,product_name,quantity,line_total,line_kind,pack_id').in('order_id',ids.slice(i,i+100)).order('id',{ascending:true}).range(offset,offset+499),'product_performance')
      const rows=result.data??[];totalRows+=rows.length;if(totalRows>MAX_ROWS)throw new Error('REPORT_LIMIT_EXCEEDED')
      for(const item of rows){
        const kind=item.line_kind??'normal_variant'
        if(!['normal_variant','fixed_tester_pack','configurable_tester_pack'].includes(kind)||!Number.isSafeInteger(Number(item.quantity))||Number(item.quantity)<=0)throw new Error('REPORT_DATA_INVALID')
        const key=kind==='normal_variant'?`product:${item.product_id??item.product_name}`:`pack:${item.pack_id??item.product_name}`
        const row=products.get(key)??{key,name:item.product_name,kind,units:0,orderValue:0}
        row.units=plus(row.units,Number(item.quantity));row.orderValue=plus(row.orderValue,toPaisa(item.line_total));products.set(key,row)
      }
      if(rows.length<500)break
    }
    return [...products.values()].sort((a,b)=>b.orderValue-a.orderValue||a.key.localeCompare(b.key)).slice(0,10).map(row=>({...row,orderValue:rupees(row.orderValue)}))
  }
  async optional(work) {
    try{return {value:await work(),error:null}}
    catch(error){if(!['REPORT_LIMIT_EXCEEDED','REPORT_UNAVAILABLE'].includes(error.message))throw error;return {value:null,error:error.message}}
  }
  async report(input, permissions, now = new Date()) {
    const selected=reportPeriod(input,now),chosen=await this.orderRows(selected),selectedSummary=summarizeOrders(chosen,selected)
    const summaries={},summaryErrors={}
    for(const kind of ['weekly','monthly','yearly']){
      const period=reportPeriod({period:kind},now)
      const result=await this.optional(async()=>{
        const value=period.start===selected.start&&period.end===selected.end?selectedSummary:summarizeOrders(await this.orderRows(period),period)
        return {orders:value.orders,orderValue:value.orderValue,paidOrderValue:value.paidOrderValue}
      });summaries[kind]=result.value;if(result.error)summaryErrors[kind]=result.error
    }
    const [totalOrders,pendingOrders,inventory,performance]=await Promise.all([this.countOrders(),this.countOrders('Pending'),permissions.includes('*')||permissions.includes('products.read')?this.optional(()=>this.lowStock()):{value:null,error:null},this.optional(()=>this.topProducts(chosen))])
    return { period:{kind:selected.period,offset:selected.offset,from:selected.from,to:selected.to,start:selected.start,end:selected.end,timeZone:TIME_ZONE},totals:{totalOrders,pendingOrders},selected:selectedSummary,summaries,summaryErrors,
      recentOrders:chosen.slice(0,6).map(order=>({id:order.id,orderNumber:order.order_number,customer:order.customer_name,total:money(order.total),status:order.status,paymentStatus:order.payment_status,createdAt:order.created_at})),
      inventory:inventory.value,inventoryError:inventory.error,topProducts:performance.value??[],topProductsError:performance.error,
      basis:'Eligible order value excludes Cancelled, Returned and Refunded orders and payment-status Refunded orders. Paid order value uses payment status Paid and is attributed to order creation date, not payment date; it is not reconciled cash receipts.' }
  }
}
