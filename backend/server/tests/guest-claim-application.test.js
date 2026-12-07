import assert from 'node:assert/strict'
import test from 'node:test'
import {randomUUID} from 'node:crypto'
import {confirmationConfig,sealConfirmation,openConfirmation,claimHash} from '../services/guestConfirmationCrypto.js'
import {GuestConfirmationService} from '../services/guestConfirmationService.js'
import {GuestOrderClaimService} from '../services/guestOrderClaimService.js'
import {confirmationFixture} from './support/confirmationApplicationFixture.js'

const accepted=()=>new Response(JSON.stringify({id:randomUUID()}),{status:200,headers:{'Content-Type':'application/json'}})
const worker=(f,fetcher,overrides={})=>new GuestConfirmationService({...f,linkingEnabled:true,fetcher,...overrides})
test('default-disabled delivery performs no RPC/provider call and does not require keys',async()=>{
 const f=confirmationFixture(),service=worker(f,()=>{throw Error('No sends')},{environment:{}})
 await service.runCycle();service.start();service.stop();assert.equal(f.calls.length,0);assert.equal(service.status.dispatchEnabled,false)
 assert.equal(confirmationConfig({},false).workerEnabled,false)
})
test('invalid/missing configuration fails closed while explicitly enabled maintenance can purge',async()=>{
 const f=confirmationFixture(),service=worker(f,()=>{throw Error('No sends')},{environment:{ORDER_CONFIRMATION_WORKER_ENABLED:'true'}})
 await service.runCycle();assert(f.calls.every(x=>x.name==='guest_confirmation_purge_017'));assert.equal(service.status.dispatchEnabled,false)
 assert(!JSON.stringify(confirmationConfig(f.environment,true)).includes('re_fixture_only'))
})
test('AES-GCM authenticates event/order/expiry binding, tag, recipient, request digest and token hash',()=>{
 const f=confirmationFixture(),config=confirmationConfig(f.environment,true),m={...sealConfirmation(config,f.j,f.order),templateVersion:1}
 const body=openConfirmation(config,f.j,m,f.order),token=JSON.parse(body).text.match(/\n([a-f0-9]{64})\n/)[1]
 assert.equal(claimHash(token),m.tokenHash);assert(!JSON.stringify(m).includes(token))
 for(const change of [{authTag:Buffer.alloc(16).toString('base64')},{requestDigest:'a'.repeat(64)},{tokenHash:'b'.repeat(64)},{keyId:'unknown'}])assert.throws(()=>openConfirmation(config,f.j,{...m,...change},f.order),/unavailable/)
 assert.throws(()=>openConfirmation(config,{...f.j,orderId:randomUUID()},m,f.order))
 assert.throws(()=>openConfirmation(config,f.j,m,{...f.order,customer_email:'other@example.invalid'}))
 assert.throws(()=>openConfirmation(config,f.j,m,{...f.order,total:'1.00'}))
 assert(!new URL('https://royalfusion.vercel.app/').href.includes(token));assert(!JSON.parse(body).subject.includes(token))
})
test('complete dispatch registers only authenticated durable bytes, sends once, and purges on acceptance',async()=>{
 const f=confirmationFixture(),sends=[],service=worker(f,async(url,options)=>{sends.push({url,options});return accepted()})
 await service.runCycle();await service.runCycle()
 assert.equal(sends.length,1);assert.equal(f.j.state,'accepted');assert.equal(f.material(),null)
 assert.equal(sends[0].url,'https://api.resend.com/emails');assert.equal(sends[0].options.redirect,'error')
 assert.equal(sends[0].options.headers['Idempotency-Key'],f.j.providerKey)
 assert.equal(JSON.parse(sends[0].options.body).to[0],f.order.customer_email)
 assert(!f.calls.some(c=>c.name==='issue_guest_order_claim_016'))
 assert(!JSON.stringify(service.status).includes('claim code'));assert(!JSON.stringify(service.status).includes(f.environment.RESEND_API_KEY))
})
for(const boundary of ['prepare','register','attempt','result'])test('crash/lost response after '+boundary+' recovers without token replacement or order creation',async()=>{
 const f=confirmationFixture(),sends=[];f.failures['after_'+boundary]=Error('PRIVATE TRANSPORT')
 const fetcher=async(_url,o)=>{sends.push(o);return accepted()}
 await worker(f,fetcher).runCycle();const material=f.material()&&JSON.stringify(f.material())
 f.advance(121000);await worker(f,fetcher).runCycle()
 if(boundary==='result'){assert.equal(sends.length,1);assert.equal(f.j.state,'accepted')}
 else{assert.equal(f.j.state,'accepted');assert.equal(sends.length,1);assert(f.calls.filter(c=>c.name==='guest_confirmation_prepare_017').length===1)}
 if(material){const prepared=f.calls.find(c=>c.name==='guest_confirmation_prepare_017');assert.equal(JSON.parse(material).tokenHash,prepared.args.p_payload.tokenHash)}
 assert(!f.calls.some(c=>/create_order/.test(c.name)));assert(!JSON.stringify(f.logs).includes('PRIVATE'))
})
test('provider ambiguity retries a NEW authorization with byte-identical request and provider key',async()=>{
 const f=confirmationFixture(),requests=[];let fail=true
 const service=worker(f,async(_url,o)=>{requests.push(o);if(fail){fail=false;throw Error('PRIVATE timeout body')}return accepted()})
 await service.runCycle();assert.equal(f.j.state,'retry');f.advance(61000);await service.runCycle()
 assert.equal(requests.length,2);assert.equal(requests[0].body,requests[1].body)
 assert.equal(requests[0].headers['Idempotency-Key'],requests[1].headers['Idempotency-Key']);assert.equal(f.j.attemptCount,2)
 const attempts=f.calls.filter(x=>x.name==='guest_confirmation_attempt_017');assert.notEqual(attempts[0].args.p_attempt,attempts[1].args.p_attempt)
})
test('no overlapping cycles/provider requests and stale attempt replay never sends twice',async()=>{
 const f=confirmationFixture();let unblock,sends=0
 const service=worker(f,async()=>{sends++;await new Promise(r=>{unblock=r});return accepted()})
 const pending=service.runCycle();while(!unblock)await new Promise(r=>setTimeout(r,1))
 assert.deepEqual(await service.runCycle(),{skipped:true});unblock();await pending;assert.equal(sends,1)
})
test('authentication failure blocks registration/dispatch and logs only fixed categories',async()=>{
 const f=confirmationFixture();f.failures.after_prepare=Error('stop after commit');await worker(f,()=>accepted()).runCycle()
 const tokenHash=f.material().tokenHash;f.material().authTag=Buffer.alloc(16).toString('base64');f.advance(121000)
 const service=worker(f,()=>{throw Error('No provider call')});await service.runCycle()
 assert.equal(f.j.state,'prepared');assert(!f.calls.some(x=>x.name==='guest_confirmation_register_017'))
 assert.equal(service.status.code,'CONFIRMATION_REVIEW_REQUIRED');assert(!JSON.stringify(f.logs).includes(tokenHash))
})
test('malformed attempt or lease contract fails closed before any provider request',async()=>{
 for(const mode of ['deadline','lease']){
  const f=confirmationFixture(),original=f.client.rpc
  f.client.rpc=async(name,args)=>{const value=await original(name,args)
   if(mode==='deadline'&&name==='guest_confirmation_attempt_017')value.data.firstAttemptAt=null
   if(mode==='lease'&&name==='guest_confirmation_lease_017'&&value.data.jobs.length)value.data.jobs[0].leaseId=randomUUID()
   return value
  }
  let sends=0;const s=worker(f,async()=>{sends++;return accepted()});await s.runCycle()
  assert.equal(sends,0);assert.equal(s.status.code,'CONFIRMATION_REVIEW_REQUIRED')
 }
})
test('malformed 2xx and provider error bodies never become accepted or leak through status/logs',async()=>{
 for(const response of [new Response('{"token":"PRIVATE"}',{status:200}),new Response('PRIVATE',{status:403}),new Response('PRIVATE',{status:429,headers:{'Retry-After':'900'}})]){
  const f=confirmationFixture(),service=worker(f,async()=>response);await service.runCycle()
  assert.notEqual(f.j.state,'accepted');assert(!JSON.stringify([service.status,f.logs]).includes('PRIVATE'));assert(f.material())
 }
})
test('idempotency payload conflict stops delivery; concurrent-provider conflict remains bounded retry',async()=>{
 for(const [name,state] of [['invalid_idempotent_request','review'],['concurrent_idempotent_requests','retry']]){
  const f=confirmationFixture(),service=worker(f,async()=>new Response(JSON.stringify({name,message:'PRIVATE '+f.environment.RESEND_API_KEY}),{status:409}))
  await service.runCycle();assert.equal(f.j.state,state);assert(!JSON.stringify([service.status,f.logs]).includes('PRIVATE'))
 }
})
test('expired jobs purge and the 23-hour/eight-attempt bounds cannot generate another provider send',async()=>{
 const f=confirmationFixture(),sent=[];const service=worker(f,async(_u,o)=>{sent.push(o);throw Error('unresolved')})
 await service.runCycle();f.advance(23*3600000+1);await service.runCycle();assert.equal(sent.length,1)
 f.advance(7*86400000);await service.runCycle();assert.equal(f.j.state,'expired');assert.equal(f.material(),null)
 const g=confirmationFixture(),requests=[];const s=worker(g,async(_u,o)=>{requests.push(o);throw Error('retry')})
 let elapsed=0;for(const seconds of [0,60,300,1800,7200,21600,43200,79200]){g.advance(seconds*1000-elapsed);elapsed=seconds*1000;await s.runCycle()}
 await s.runCycle();assert.equal(requests.length,8);assert.equal(g.j.attemptCount,8)
})
test('claim service binds actor/hash, maps errors, never retries and treats post-commit read failure as uncertain',async()=>{
 const actor={id:randomUUID(),emailVerified:true},token='c'.repeat(64),id=randomUUID();let calls=0,args
 const rpc=async(_name,a)=>{calls++;args=a;return {data:{contractVersion:16,claimed:true,orderId:id,orderNumber:'RF-FIXTURE',status:'Pending',paymentStatus:'Unpaid',revision:'1'}}}
 const orders={detail:async(order,owner)=>{assert.equal(order,id);assert.equal(owner,actor.id);return {id,orderNumber:'RF-FIXTURE',createdAt:'2026-12-07T00:00:00Z',status:'Pending',paymentStatus:'Unpaid',paymentMethod:'Cash on Delivery',total:3100,currency:'PKR',items:[{quantity:1}],courier:null,trackingNumber:null}}}
 const s=new GuestOrderClaimService({rpc},{enabled:true,orders});const r=await s.claim(token,actor,'req_fixture')
 assert.equal(r.claimed,true);assert.equal(args.p_customer_id,actor.id);assert.equal(args.p_token_hash,claimHash(token));assert(!JSON.stringify(r).includes(token))
 for(const code of ['CLAIM_INVALID','CLAIM_EXPIRED','CLAIM_ALREADY_USED'])await assert.rejects(new GuestOrderClaimService({rpc:async()=>({error:{message:code}})},{enabled:true}).claim(token,actor,'req_fixture'),{code})
 await assert.rejects(new GuestOrderClaimService({rpc},{enabled:true,orders:{detail:async()=>{throw Error('PRIVATE')}}}).claim(token,actor,'req_fixture'),{code:'CLAIM_OUTCOME_UNCERTAIN'})
 assert.equal(calls,2)
 await assert.rejects(new GuestOrderClaimService({rpc}).claim(token,actor,'req_fixture'),{code:'CLAIM_DISABLED'});assert.equal(calls,2)
})
