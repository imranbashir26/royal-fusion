import test from 'node:test'
import assert from 'node:assert/strict'
import {pageFixture,origin} from './support/variantBrowserHarness.mjs'

const token='d'.repeat(64),order={orderNumber:'RF-PRIVATE-FIXTURE',createdAt:'2026-10-01T12:00:00Z',status:'Shipped',paymentStatus:'Unpaid',paymentMethod:'Cash on Delivery',subtotal:3000,discount:100,shippingFee:200,total:3100,currency:'PKR',courier:'Fixture courier',trackingNumber:'TRACK-FIXTURE',items:[{name:'Saved fragrance <script>bad()</script>',size:'50 ml',quantity:2,unitPrice:1500,lineTotal:3000,components:[{name:'Saved component',size:'2 ml',quantityPerPack:2,totalPhysicalQuantity:4}]}]}
async function fixture(t,{enabled=true,recoveryEnabled=true,valid=true}={}){
 const f=await pageFixture(t),{page}=f,calls=[]
 await page.context().route('**/api/v1/public/order-view/**',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname.split('/').at(-1);calls.push({path,method:req.method(),url:req.url(),body:req.postData()})
  if(path==='capabilities')return route.fulfill({json:{data:{enabled,recoveryEnabled}}})
  if(path==='link-requests')return route.fulfill({status:202,json:{message:'If those details are eligible, a private link will be emailed.'}})
  if(!valid||!enabled)return route.fulfill({status:404,json:{error:{code:'VIEW_UNAVAILABLE'}}})
  if(path==='session')return route.fulfill({json:{data:{order,expiresAt:new Date(Date.now()+1800000).toISOString()}}})
  if(path==='order')return route.fulfill({json:{data:order}})
  return route.fulfill({status:404})
 })
 return {...f,calls}
}
test('private fragment is scrubbed before API use, scanners do not exchange, and explicit action renders only the safe DTO',async t=>{
 const {page,calls}=await fixture(t),seen=[]
 page.on('request',req=>seen.push(req.url()))
 await page.goto(origin+'/orders/view#token='+token)
 const button=page.getByRole('button',{name:'View order',exact:true})
 await page.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='View order');return b&&!b.disabled})
 assert.equal(page.url(),origin+'/orders/view');assert.equal(calls.filter(c=>c.path==='session').length,0)
 assert.equal(calls.filter(c=>c.path==='order').length,0)
 assert.equal(await page.getByLabel('Your saved order').count(),0)
 assert(!seen.some(url=>url.includes(token)))
 await button.click();await page.getByLabel('Your saved order').waitFor()
 assert.equal(calls.filter(c=>c.path==='session').length,1);assert.deepEqual(JSON.parse(calls.find(c=>c.path==='session').body),{token})
 await page.getByText(order.orderNumber,{exact:true}).waitFor();await page.getByText('Tracking number: TRACK-FIXTURE',{exact:true}).waitFor()
 assert.equal(await page.getByText(order.items[0].name,{exact:false}).count(),1)
 assert.equal(await page.locator('script').filter({hasText:'bad()'}).count(),0)
 assert.equal(await page.getByText('4 units',{exact:false}).count(),1)
 const stored=await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]))
 assert(!stored.includes(token));assert(!stored.includes(order.orderNumber))
 assert.equal(await page.getByRole('navigation',{name:'Primary navigation'}).count(),0)
 assert(!calls.some(c=>c.url.includes('customer/orders')))
 assert.equal(await page.locator('[data-order-customer-id]').count(),0)
})
test('invalid/expired link offers gated recovery and uniform response without storing an order/email pair',async t=>{
 const {page,calls}=await fixture(t,{valid:false})
 await page.goto(origin+'/orders/view#token='+token)
 await page.waitForFunction(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='View order');return b&&!b.disabled})
 await page.getByRole('button',{name:'View order',exact:true}).click()
 await page.getByText('This private link is unavailable. Request a fresh link or contact order support.',{exact:true}).waitFor()
 const form=page.getByRole('form',{name:'Request a private order link'})
 await form.getByLabel('Order number',{exact:true}).fill('RF-UNKNOWN')
 await form.getByLabel('Original checkout email',{exact:true}).fill('nobody@example.invalid')
 await form.getByRole('button',{name:'Email a private link'}).click()
 await form.getByRole('status').waitFor();assert((await form.getByRole('status').innerText()).startsWith('If those details are eligible'))
 const request=JSON.parse(calls.find(c=>c.path==='link-requests').body)
 assert.deepEqual(Object.keys(request).sort(),['email','id','orderNumber']);assert.equal(request.orderNumber,'RF-UNKNOWN');assert.match(request.id,/^[0-9a-f-]{36}$/)
 const stored=await page.evaluate(()=>JSON.stringify([Object.entries(localStorage),Object.entries(sessionStorage)]));assert(!stored.includes('nobody@example.invalid'));assert(!page.url().includes('UNKNOWN'))
 assert.equal(await page.getByLabel('Your saved order').count(),0)
 assert.equal(await page.getByRole('link',{name:/Missing, expired/}).getAttribute('href'),'/contact?topic=order-tracking')
})
test('disabled access/recovery stays hidden and strips malformed query/fragment proof without automatic exchange',async t=>{
 const {page,calls}=await fixture(t,{enabled:false,recoveryEnabled:false})
 await page.goto(origin+'/orders/view?token='+token+'#token='+token+'&other=value')
 await page.getByText('Private order viewing is currently unavailable.',{exact:true}).waitFor()
 assert.equal(page.url(),origin+'/orders/view');assert.equal(calls.filter(c=>c.method==='POST').length,0)
 assert.equal(await page.getByRole('form',{name:'Request a private order link'}).count(),0)
 assert.equal(await page.getByRole('button',{name:'View order',exact:true}).count(),0)
})
test('Track Your Order adds gated guest recovery without enabling historical claims or replacing registered My Orders',async t=>{
 const {page,calls}=await fixture(t)
 await page.context().route('**/api/v1/auth/session',route=>route.fulfill({json:{data:{authenticated:false,csrfToken:'fixture'}}}))
 await page.context().route('**/api/v1/customer/order-claims',route=>route.fulfill({json:{data:{enabled:false}}}))
 await page.goto(origin+'/?account=orders')
 const account=page.getByLabel('Customer account');await account.getByRole('heading',{name:'Sign in to Royal Fusion'}).waitFor()
 await account.getByRole('form',{name:'Request a private order link'}).waitFor()
 assert.equal(await account.getByText('Private confirmation code',{exact:true}).count(),0)
 assert.equal(calls.filter(c=>c.path==='session').length,0)
})
