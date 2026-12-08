import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import cookieParser from 'cookie-parser'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../auth/cookies.js'
import { authErrorHandler, requestContext } from '../middleware/authSecurity.js'
import { createAdminReportsV1Router } from '../routes/adminReportsV1.js'
import { AdminReportsService, reportPeriod, summarizeOrders, toPaisa } from '../services/adminReportsService.js'
import { orders, fixtureClient } from './support/reportsFixture.js'

const now = new Date('2026-11-16T12:00:00.000Z')
test('Pakistan calendar boundaries are exclusive and period navigation changes actual dates', () => {
  const weekly = reportPeriod({ period: 'weekly' }, now)
  assert.deepEqual([weekly.from, weekly.to, weekly.start], ['2026-11-16', '2026-11-22', '2026-11-15T19:00:00.000Z'])
  assert.equal(reportPeriod({ period: 'weekly', offset: -1 }, now).from, '2026-11-09')
  assert.equal(reportPeriod({ period: 'monthly' }, now).from, '2026-11-01')
  assert.equal(reportPeriod({ period: 'yearly' }, now).from, '2026-01-01')
  assert.equal(reportPeriod({ period: 'custom', from: '2026-11-15', to: '2026-11-16' }, now).end, '2026-11-16T19:00:00.000Z')
  assert.throws(() => reportPeriod({ period: 'custom', from: '2025-01-01', to: '2026-11-16' }, now), /INVALID_REPORT_PERIOD/)
})

test('order value excludes cancelled orders; payment share does not imply cash collection', () => {
  const summary = summarizeOrders(orders.slice(0, 3), reportPeriod({ period: 'monthly' }, now))
  assert.equal(summary.orders, 3)
  assert.equal(summary.activeOrders, 2)
  assert.equal(summary.orderValue, 8100)
  assert.equal(summary.paidOrderValue, 5000)
  assert.equal(summary.discounts, 500)
  assert.equal(summary.cancelled, 1)
  assert.equal(summary.registeredCustomers, 1)
  assert.equal(summary.guestOrders, 2)
  assert.equal(summary.paymentMethods.find(row => row.method === 'Cash on Delivery').orders, 2)
  assert.equal(summary.coupons[0].code, 'ROYAL10')
  assert.equal(summary.trend.find(row => row.from === '2026-11-16').orderValue, 3100)
})

test('read-only report uses order-item snapshots and canonical variant stock, omitting unauthorized inventory', async () => {
  const client = fixtureClient(), service = new AdminReportsService(client, { warn() {} })
  const report = await service.report({ period: 'monthly' }, ['*'], now)
  assert.equal(report.totals.totalOrders, 4)
  assert.equal(report.totals.pendingOrders, 1)
  assert.equal(report.selected.orderValue, 8100)
  assert.equal(report.summaries.weekly.orderValue, 3100)
  assert.equal(report.summaries.yearly.orderValue, 9100)
  assert.equal(report.inventory.count, 2)
  assert.deepEqual(report.topProducts.map(row => row.name), ['Discovery Pack', 'Baraan'])
  assert.equal(report.topProducts.reduce((sum, row) => sum + row.orderValue, 0), 8200)
  assert.equal(report.selected.merchandiseSubtotal, 8200)
  assert.equal(report.selected.shipping, 400)
  assert.equal(report.selected.averageOrderValue, 4050)
  assert.equal(client.reads.includes('order_item_components'), false)
  const withoutProducts = await service.report({ period: 'monthly' }, ['orders.read'], now)
  assert.equal(withoutProducts.inventory, null)
  assert.equal(client.reads.includes('payments'), false)
})

test('report HTTP route requires an administrator with orders.read and rejects invalid ranges', async t => {
  const client = fixtureClient()
  const config = createAuthConfig({ NODE_ENV: 'test', CLIENT_ORIGIN: 'http://localhost:5173', AUTH_CSRF_SECRET: 'report-fixture-secret-at-least-32-characters' })
  const names = getAuthCookieNames(config)
  const runtime = {
    config, repository: { client },
    adminAuthorization: { async resolve(id) { return { userId: id, permissions: id === 'owner' ? ['*'] : id === 'orders-reader' ? ['orders.read'] : id === 'inventory-reader' ? ['orders.read','products.read'] : ['dashboard.read'] } } },
    sessionService: { async restore(cookies) { return { identity: { id: cookies.sessionHandle }, record: { sessionClass: cookies.sessionHandle === 'customer' ? 'customer' : 'administrator' } } } },
  }
  const app = express()
  app.use(requestContext, cookieParser())
  app.use('/reports', createAdminReportsV1Router(runtime, { client, logger: { warn() {} } }))
  app.use(authErrorHandler(config))
  const server = app.listen(0, '127.0.0.1')
  await new Promise(resolve => server.once('listening', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  async function request(path, actor) {
    const headers = {}
    if (actor) {
      const token = getSessionCsrfToken(actor, config)
      const jwt = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.sig`
      headers.Cookie = `${names.access}=${jwt}; ${names.refresh}=fixture; ${names.session}=${actor}; ${names.csrf}=${token}`
    }
    const response = await fetch(`http://127.0.0.1:${server.address().port}/reports${path}`, { headers })
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() }
  }
  assert.notEqual((await request('?period=monthly', null)).status, 200)
  assert.notEqual((await request('?period=monthly', 'customer')).status, 200)
  assert.equal((await request('?period=monthly', 'editor')).status, 403)
  assert.equal((await request('?period=custom&from=2026-11-20&to=2026-11-01', 'owner')).status, 400)
  const report = await request('?period=monthly', 'owner')
  assert.equal(report.status, 200)
  assert.equal(report.cache, 'no-store')
  assert.equal(report.body.data.period.timeZone, 'Asia/Karachi')
  assert.equal(client.reads.includes('orders'), true)
  for (const actor of [null, 'customer', 'editor', 'orders-reader']) assert.notEqual((await request('/inventory?export=true', actor)).status, 200)
  const inventory = await request('/inventory?stock=low&pageSize=1&export=true', 'inventory-reader')
  assert.equal(inventory.status, 200); assert.equal(inventory.cache, 'no-store')
  assert.equal(inventory.body.data.exported, true); assert.equal(inventory.body.data.items.length, inventory.body.data.total)
  assert.equal((await request('/inventory?stock=unsafe', 'owner')).status, 400)
})
test('integer-paisa reconciliation, AOV and payment totals share exclusions including paid cancellations and refunds', () => {
  const base = { ...orders[0], created_at: '2026-11-16T01:00:00Z', coupon_code: 'FIXTURE' }
  const sample = [
    { ...base, id:'decimal1', subtotal:'10.10', discount:'0.10', shipping_fee:'0.20', total:'10.20' },
    { ...base, id:'decimal2', customer_id:'same', status:'Delivered', payment_status:'Paid', subtotal:'20.20', discount:'0.20', shipping_fee:'0.30', total:'20.30' },
    ...['Cancelled','Returned','Refunded'].map((status,i)=>({...base,id:`excluded${i}`,status,payment_status:'Paid'})),
    { ...base, id:'payment-refund', status:'Delivered', payment_status:'Refunded' },
  ]
  const s=summarizeOrders(sample,reportPeriod({period:'monthly'},now))
  assert.equal(s.orders,6);assert.equal(s.activeOrders,2);assert.equal(s.orderValue,30.5);assert.equal(s.paidOrderValue,20.3)
  assert.equal(s.merchandiseSubtotal,30.3);assert.equal(s.discounts,0.3);assert.equal(s.shipping,0.5);assert.equal(s.averageOrderValue,15.25)
  assert.equal(s.paymentMethods[0].orders,6);assert.equal(s.paymentMethods[0].eligibleOrders,2)
  assert.equal(s.paymentMethods[0].orderValue,s.orderValue);assert.equal(s.paymentMethods[0].paidOrderValue,s.paidOrderValue)
  assert.equal(s.paymentMethods[0].paidOrders,1);assert.equal(s.coupons[0].discount,0.3)
  assert.equal(s.statusBreakdown.reduce((n,r)=>n+r.orders,0),6)
  assert.equal(summarizeOrders([],reportPeriod({},now)).averageOrderValue,null)
  const half=summarizeOrders([1,2].map((id,index)=>({...base,id,subtotal:index?'0.02':'0.01',shipping_fee:0,discount:0,total:index?'0.02':'0.01'})),reportPeriod({},now))
  assert.equal(half.averageOrderValue,0.02)
  assert.equal(toPaisa('0.29'),29);assert.equal(toPaisa(0.1),10)
  for(const invalid of [null,undefined,-1,'NaN','1.005'])assert.throws(()=>toPaisa(invalid),/REPORT_DATA_INVALID/)
  assert.throws(()=>summarizeOrders([{...base,total:1}],reportPeriod({},now)),/REPORT_DATA_INVALID/)
})

test('customer counts are distinct linked IDs, guest counts are orders and excluded statuses remain recorded',()=>{
 const sample=[{...orders[0],customer_id:'one'},{...orders[1],customer_id:'one'},orders[2],{...orders[2],id:'guest-two'}]
 const s=summarizeOrders(sample,reportPeriod({},now));assert.equal(s.registeredCustomers,1);assert.equal(s.guestOrders,2);assert.equal(s.cancelled,2)
})

test('Karachi day boundaries, leap dates and custom limit remain precise',()=>{
 const selected=reportPeriod({period:'custom',from:'2026-11-16',to:'2026-11-16'},now)
 assert.equal(selected.start,'2026-11-15T19:00:00.000Z');assert.equal(selected.end,'2026-11-16T19:00:00.000Z')
 assert.equal(reportPeriod({period:'yearly'},new Date('2026-12-31T19:00:00Z')).from,'2027-01-01')
 assert.equal(reportPeriod({period:'custom',from:'2024-01-01',to:'2024-12-31'},now).to,'2024-12-31')
 for(const range of [{from:'2026-02-29',to:'2026-03-01'},{from:'2026-01-01',to:'2027-01-02'}])assert.throws(()=>reportPeriod({period:'custom',...range},now),/INVALID_REPORT_PERIOD/)
})

test('an oversized unrelated current year does not block selected-period figures; selected-period cap stays enforced',async()=>{
 const many=Array.from({length:10001},(_,i)=>({...orders[0],id:`january-${i}`,created_at:'2026-01-01T00:00:00Z'}))
 const service=new AdminReportsService(fixtureClient({orders:[...many,orders[0]]}),{warn(){}})
 const report=await service.report({period:'monthly'},['*'],now)
 assert.equal(report.selected.orderValue,3100);assert.equal(report.summaries.yearly,null);assert.equal(report.summaryErrors.yearly,'REPORT_LIMIT_EXCEEDED')
 await assert.rejects(service.report({period:'yearly'},['*'],now),/REPORT_LIMIT_EXCEEDED/)
})

test('inventory pages and complete filtered export include only active physical variants, keeping parent visibility informational',async()=>{
 const client=fixtureClient({products:[
  {id:'perfume',name:'Fixture Perfume',commerce_kind:'standard',is_attar:false,status:'Published',active:true},
  {id:'attar',name:'Fixture Attar',commerce_kind:'standard',is_attar:true,status:'Draft',active:false},
  {id:'tester',name:'Fixture Tester',commerce_kind:'tester',status:'Published',active:true},
  {id:'pack',name:'Not physical',commerce_kind:'tester_pack',status:'Published',active:true}],
 product_variants:[
  {id:'one',product_id:'perfume',sku:'P-1',option_value:'50 ml',stock_quantity:0,active:true},
  {id:'two',product_id:'attar',sku:'A-1',option_value:'12 ml',stock_quantity:1,active:true},
  {id:'three',product_id:'tester',sku:'T-1',option_value:'5 ml',stock_quantity:5,active:true},
  {id:'inactive',product_id:'perfume',sku:'P-X',stock_quantity:0,active:false},
  {id:'pack-parent',product_id:'pack',sku:'PACK',stock_quantity:0,active:true},
  {id:'normal-stock',product_id:'perfume',sku:'P-2',stock_quantity:6,active:true}]})
 const service=new AdminReportsService(client)
 const first=await service.inventoryAlerts({page:1,pageSize:1})
 assert.equal(first.total,3);assert.equal(first.lowStock,2);assert.equal(first.outOfStock,1);assert.equal(first.items[0].stock,0)
 assert.equal((await service.inventoryAlerts({page:2,pageSize:1})).items[0].type,'Attar')
 const complete=await service.inventoryAlerts({stock:'low',export:true,page:2,pageSize:1})
 assert.equal(complete.items.length,2);assert.equal(complete.total,2);assert.equal(complete.exported,true)
 const filtered=await service.inventoryAlerts({search:'A-1',type:'Attar',export:true})
 assert.equal(filtered.items[0].productStatus,'Draft');assert.equal(filtered.items[0].productActive,false)
 assert.equal((await service.inventoryAlerts({stock:'out'})).total,1)
 assert.equal((await service.inventoryAlerts({search:'no match'})).total,0)
 assert.equal(client.reads.includes('order_item_components'),false)
})
