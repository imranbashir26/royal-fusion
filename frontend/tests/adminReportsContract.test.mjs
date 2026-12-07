import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { reportPeriod, summarizeOrders } from '../../backend/server/services/adminReportsService.js'

const period=reportPeriod({period:'monthly'},new Date('2026-12-02T00:00:00Z'))
const order={id:'fixture',status:'Pending',payment_status:'Unpaid',subtotal:'2900.10',shipping_fee:'200.20',discount:'0.30',total:'3100.00',created_at:'2026-12-01T01:00:00Z',customer_id:null,payment_method:'Cash on Delivery',coupon_code:'=FIXTURE'}
function fixture(){return {period:{kind:'monthly',offset:0,from:period.from,to:period.to,start:period.start,end:period.end,timeZone:'Asia/Karachi'},totals:{totalOrders:1,pendingOrders:1},selected:summarizeOrders([order],period),summaries:{weekly:{orders:1,orderValue:3100,paidOrderValue:0},monthly:{orders:1,orderValue:3100,paidOrderValue:0},yearly:null},summaryErrors:{yearly:'REPORT_LIMIT_EXCEEDED'},recentOrders:[],inventory:null,inventoryError:null,topProducts:[{key:'pack:fixture',name:'=Unsafe, "name"',kind:'configurable_tester_pack',units:1,orderValue:2900.10}],topProductsError:null,basis:'Eligible saved orders; paid value is not reconciled cash receipts.'}}
async function modules(t){const server=await createServer({configFile:false,envDir:false,server:{middlewareMode:true},appType:'custom',optimizeDeps:{noDiscovery:true}});t.after(()=>server.close());return {csv:await server.ssrLoadModule('/src/services/adminReportCsv.ts'),api:await server.ssrLoadModule('/src/services/adminReportsApi.ts')}}
test('report CSV follows integer-paisa financial values and explicitly scopes unavailable calendar and top-ten data',async t=>{
 const {csv}=await modules(t),report=fixture(),orders=csv.reportCsv(report,'orders')
 for(const row of [['Eligible merchandise subtotal (PKR)',2900.1],['Eligible recorded discounts (PKR)',0.3],['Eligible shipping (PKR)',200.2],['Eligible final order value (PKR)',3100],['Average eligible order value (PKR)',3100]])assert(orders.includes(row.map(csv.csvCell).join(',')))
 assert(orders.includes('Order creation date, not payment date'));assert(orders.includes('All recorded orders'))
 const overview=csv.reportCsv(report,'overview');assert(overview.includes('REPORT_LIMIT_EXCEEDED'));assert(overview.includes('Unavailable'))
 const products=csv.reportCsv(report,'products');assert(products.includes('maximum 10'));assert(products.includes('component values excluded'));assert(products.includes('Units ordered'))
 assert(products.includes(csv.csvCell(report.topProducts[0].name)))
 assert(csv.reportCsv(report,'customers').includes(csv.csvCell('=FIXTURE')))
 assert.throws(()=>csv.reportCsv({...report,topProductsError:'REPORT_LIMIT_EXCEEDED'},'products'),/incomplete/)
 const empty={...report,selected:summarizeOrders([],period)};assert(csv.reportCsv(empty,'orders').includes('"Average eligible order value (PKR)","N/A"'))
})
test('CSV quoting and spreadsheet formula protection cover customer-controlled labels',async t=>{
 const {csv}=await modules(t)
 for(const prefix of ['=','+','-','@',' \t=','\r\n='])assert(csv.csvCell(`${prefix}formula`).startsWith('"\''))
 assert.equal(csv.csvCell('a,"b"'),'"a,""b"""')
})
test('complete inventory exports reject partial pages, retain applied filters and never imply a sales period',async t=>{
 const {csv,api}=await modules(t),item={id:'v1',productId:'p1',product:'=Fixture',variant:'5 ml',sku:'TEST',stock:0,type:'Tester',productStatus:'Draft',productActive:false,variantActive:true}
 const data={items:[item],total:1,page:1,pageSize:20,count:1,lowStock:0,outOfStock:1,asOf:'2026-12-02T00:00:00Z',exported:true}
 const text=csv.inventoryCsv(data,{page:1,pageSize:20,search:'TEST',stock:'out',type:'Tester'})
 assert(text.includes('Complete filtered inventory alerts'));assert(text.includes('Live snapshot'));assert(text.includes('"Matching records","1"'));assert(text.includes('"TEST","out","Tester"'))
 assert.equal(api.validateInventory(data),data)
 assert.throws(()=>csv.inventoryCsv({...data,total:2},{page:1,pageSize:20}),/incomplete/)
 assert.throws(()=>api.validateInventory({...data,total:2}),/incomplete/)
})
test('strict report contracts allow explicit incomplete sections but reject fabricated zero summaries',async t=>{
 const {api}=await modules(t),report=fixture();assert.equal(api.validateAdminReport(report),report)
 assert.throws(()=>api.validateAdminReport({...report,summaryErrors:{}}),/unavailable/)
 assert.throws(()=>api.validateAdminReport({...report,selected:{...report.selected,averageOrderValue:undefined}}),/unavailable/)
})
test('report and complete inventory reads preserve cookie authorization, query scope and cancellation',async t=>{
 const old={fetch:globalThis.fetch,window:globalThis.window,document:globalThis.document};t.after(()=>Object.assign(globalThis,old))
 globalThis.window={location:{protocol:'http:'}};globalThis.document={cookie:''};const calls=[]
 globalThis.fetch=async(path,options)=>{calls.push({path,options});return new Response(JSON.stringify({data:path.includes('/inventory')?{items:[],total:0,page:1,pageSize:20,count:0,lowStock:0,outOfStock:0,asOf:'2026-12-02T00:00:00Z',exported:true}:fixture()}))}
 const {api}=await modules(t),controller=new AbortController()
 await api.adminReportsApi.get({period:'custom',from:'2026-12-01',to:'2026-12-02'},controller.signal)
 await api.adminReportsApi.inventory({page:1,pageSize:20,stock:'out',search:'TEST'},controller.signal,true)
 assert(calls[0].path.includes('from=2026-12-01'));assert(calls[0].path.includes('to=2026-12-02'));assert(calls[1].path.includes('export=true'));assert(calls[1].path.includes('stock=out'))
 assert(calls.every(c=>c.options.credentials==='include'&&c.options.signal===controller.signal&&!c.options.body))
})
