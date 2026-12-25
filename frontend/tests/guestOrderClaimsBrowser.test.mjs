import assert from 'node:assert/strict'
import test from 'node:test'
import {pageFixture,origin} from './support/variantBrowserHarness.mjs'
const id='c1000000-0000-4000-8000-000000000001',orderId='c1000000-0000-4000-8000-000000000002',token='c'.repeat(64)
const profile={id,name:'Claim Fixture',email:'guest@example.invalid',phone:'00000000000',address:'',city:'',province:''}
const order={id:orderId,orderNumber:'RF-CLAIM-TEST',createdAt:'2026-12-07T00:00:00Z',status:'Pending',paymentStatus:'Unpaid',paymentMethod:'Cash on Delivery',total:3100,currency:'PKR',itemCount:1,courier:null,trackingNumber:null}
async function fixture(t,enabled=true){
 const {page}=await pageFixture(t),state={authenticated:false,claimed:false,posts:0,code:null,gate:null,enabled},urls=[]
 await page.context().route('**/api/v1/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;urls.push(req.url())
  const send=data=>route.fulfill({json:{data}})
  if(path.endsWith('/auth/session'))return send({authenticated:state.authenticated,csrfToken:'fixture',...(state.authenticated?{identity:{id,email:profile.email,emailVerified:true}}:{})})
  if(path.endsWith('/auth/signin')){state.authenticated=true;return send({authenticated:true})}
  if(path.endsWith('/customer/profile'))return send(profile)
  if(path.endsWith('/customer/orders'))return send({items:state.claimed?[order]:[],page:1,pageSize:5,total:state.claimed?1:0,totalPages:state.claimed?1:0})
  if(path.endsWith('/customer/order-claims')){
   if(req.method()==='GET')return send({enabled:state.enabled})
   state.posts++;assert.equal(req.postDataJSON().claimToken,token);assert.equal(req.headers()['x-rf-csrf'],'fixture')
   if(state.gate)await state.gate
   if(state.code)return route.fulfill({status:state.code==='CLAIM_EXPIRED'?410:503,json:{error:{code:state.code,message:'Static safe error'}}})
   state.claimed=true;return send({claimed:true,order})
  }
  return route.fulfill({status:404,json:{error:{code:'NOT_FOUND'}}})
 })
 await page.goto(origin);await page.getByRole('button',{name:'Account',exact:true}).click()
 const account=page.getByLabel('Customer account')
 await account.getByLabel(/^Email address/).fill(profile.email);await account.getByLabel(/^Password/).fill('FixturePass1!')
 await account.locator('form').getByRole('button',{name:'Sign In',exact:true}).click()
 const availability=page.waitForResponse(r=>r.url().endsWith('/customer/order-claims')&&r.request().method()==='GET')
 await account.getByRole('button',{name:'My Orders',exact:true}).click();await (await availability).finished()
 return {page,account,state,urls}
}
test('My Orders claim stays memory-only, suppresses double submits, refreshes owned history and clears on tab/unmount', {timeout:90000},async t=>{
 const {page,account,state,urls}=await fixture(t),input=account.getByLabel('One-time claim code')
 await input.fill(token)
 await account.getByRole('button',{name:'Profile',exact:true}).click();await account.getByRole('button',{name:'My Orders',exact:true}).click()
 assert.equal(await input.inputValue(),'')
 await input.fill(token);let release;state.gate=new Promise(r=>{release=r})
 await account.getByRole('button',{name:'Add to My Orders',exact:true}).evaluate(button=>{button.click();button.click()})
 await account.getByRole('button',{name:'Adding order…'}).waitFor();assert.equal(await input.inputValue(),'')
 release();await account.getByText('Order added to My Orders.').waitFor();await account.getByText(order.orderNumber,{exact:true}).waitFor()
 assert.equal(state.posts,1);assert(!urls.some(u=>u.includes(token)))
 assert.equal(await page.evaluate(token=>[...Object.values(localStorage),...Object.values(sessionStorage)].some(value=>value.includes(token)),token),false)
 assert.equal(await page.locator(`a[href*="${token}"]`).count(),0)
 await page.setViewportSize({width:390,height:844});assert.equal(await input.getAttribute('type'),'password')
 assert(await account.evaluate(e=>e.scrollWidth<=e.clientWidth+1))
})
test('expired and ambiguous claims clear private input, show safe feedback and never retry automatically',{timeout:90000},async t=>{
 const {account,state}=await fixture(t),input=account.getByLabel('One-time claim code')
 state.code='CLAIM_EXPIRED';await input.fill(token);await account.getByRole('button',{name:'Add to My Orders',exact:true}).click()
 await account.getByText('This claim code has expired.').waitFor();assert.equal(await input.inputValue(),'');assert.equal(state.posts,1)
 state.code='CLAIM_OUTCOME_UNCERTAIN';await input.fill(token);await account.getByRole('button',{name:'Add to My Orders',exact:true}).click()
 await account.getByText('The result could not be confirmed. Check My Orders before trying again.').waitFor();assert.equal(state.posts,2)
})


test('disabled guest claiming hides private-code entry while preserving support fallback', {timeout:90000},async t=>{
 const {account,state}=await fixture(t,false)
 await account.getByRole('region',{name:'Order status help'}).waitFor()
 // The API response is observed before asserting absence; no timing-based wait.
 assert.equal(state.enabled,false)
 assert.equal(await account.getByLabel('One-time claim code').count(),0)
 assert.equal(state.posts,0)
 assert.equal(await account.getByRole('link',{name:/Missing or expired code/}).getAttribute('href'),'/contact?topic=order-tracking')
})
