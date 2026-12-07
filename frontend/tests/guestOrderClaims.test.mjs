import assert from 'node:assert/strict'
import test from 'node:test'
import {createCustomerOrderClaimsClient} from '../src/services/customerOrderClaimsClient.ts'
const id='c1000000-0000-4000-8000-000000000001',orderId='c1000000-0000-4000-8000-000000000002',token='a'.repeat(64)
const session={authenticated:true,csrfToken:'fixture-csrf',identity:{id,emailVerified:true}}
const order={id:orderId,orderNumber:'RF-CLAIM-TEST',createdAt:'2026-12-07T00:00:00Z',status:'Pending',paymentStatus:'Unpaid',paymentMethod:'Cash on Delivery',total:3100,currency:'PKR',itemCount:1,courier:null,trackingNumber:null}
const json=(data,status=200)=>new Response(JSON.stringify({data}),{status})
test('claim uses verified current session, cookie/CSRF and body-only proof, then returns a validated owned summary',async()=>{
 const calls=[];const c=createCustomerOrderClaimsClient(async(url,options)=>{calls.push({url,options});return url.endsWith('/session')?json(session):json({claimed:true,order})},'/api')
 assert.deepEqual(await c.claim(token,id),order);assert.equal(calls.length,2)
 assert(!calls.some(c=>c.url.includes(token)));assert.equal(calls[1].options.headers['X-RF-CSRF'],'fixture-csrf');assert.equal(calls[1].options.credentials,'include')
 assert.deepEqual(JSON.parse(calls[1].options.body),{claimToken:token});assert.equal(calls[1].options.redirect,'error')
})
for(const s of [{authenticated:false}, {...session,administrator:{}},{...session,identity:{id:orderId,emailVerified:true}},{...session,identity:{id,emailVerified:false}}])test('session/identity mismatch never submits or persists claim proof: '+JSON.stringify(s),async()=>{
 let calls=0;const c=createCustomerOrderClaimsClient(async()=>{calls++;return json(s)},'/api')
 await assert.rejects(c.claim(token,id),{code:'AUTH_REQUIRED'});assert.equal(calls,1)
})
test('unknown POST outcome and malformed success never retry a mutation',async()=>{
 for(const mode of ['network','malformed']){
  let posts=0;const c=createCustomerOrderClaimsClient(async url=>{if(url.endsWith('/session'))return json(session);posts++;if(mode==='network')throw Error('PRIVATE');return json({claimed:true,order:{id:orderId}})},'/api')
  await assert.rejects(c.claim(token,id),{code:'CLAIM_OUTCOME_UNCERTAIN'});assert.equal(posts,1)
 }
})
test('error content is not trusted; expiry/replay/disabled messages remain specific and credentials never echoed',async()=>{
 for(const [code,status] of [['CLAIM_EXPIRED',410],['CLAIM_ALREADY_USED',409],['CLAIM_DISABLED',503],['CLAIM_INVALID',400],[token,500]]){
  const c=createCustomerOrderClaimsClient(async url=>url.endsWith('/session')?json(session):new Response(JSON.stringify({error:{code,message:'PRIVATE '+token}}),{status}),'/api')
  await assert.rejects(c.claim(token,id),e=>!e.message.includes(token)&&!e.message.includes('PRIVATE')&&e.code!==token)
 }
})
test('disabled/unavailable capability fails closed without sending a mutation',async()=>{
 let calls=0;const c=createCustomerOrderClaimsClient(async()=>{calls++;return json({enabled:false})},'/api');assert.equal(await c.available(),false);assert.equal(calls,1)
})
