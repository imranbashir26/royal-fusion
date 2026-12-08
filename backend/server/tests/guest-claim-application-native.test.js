import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import cookieParser from 'cookie-parser'
import {randomUUID} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {checkedFixture} from './support/checkedV1Database.js'
import {apply009} from './support/scheduledSalesDatabase.js'
import {connection} from './support/release005NativeFixture.js'
import {normalLine,requestV2,orderV2} from './support/checkoutV2Database.js'
import {sessionSqlClient} from './support/singleAdminDatabase.js'
import {state014,mutate014} from './support/fulfillmentV2Database.js'
import {createAuthConfig} from '../auth/config.js'
import {createAuthRuntime} from '../auth/runtime.js'
import {SupabaseSessionRepository} from '../services/sessionRepository.js'
import {GuestConfirmationService} from '../services/guestConfirmationService.js'
import {GuestOrderClaimService} from '../services/guestOrderClaimService.js'
import {claimHash} from '../services/guestConfirmationCrypto.js'
import {createAuthV1Router} from '../routes/authV1.js'
import {createCustomerAccountV1Router} from '../routes/customerAccountV1.js'
import {claimBodyParser} from '../routes/guestOrderClaimsV1.js'
import {createGuestConfirmationOperationsV1Router} from '../routes/guestConfirmationOperationsV1.js'
import {requestContext,authErrorHandler,createRedactedRequestLogger} from '../middleware/authSecurity.js'

test('isolated confirmation delivery, authenticated claiming and recovery through installed 016/017 contracts',async t=>{
 const closes=[],f=await checkedFixture({after:fn=>closes.push(fn)}),{db,normal,admin}=f
 t.after(async()=>{for(const fn of closes)await fn()})
 await apply009(db)
 for(const name of ['010_coupon_sale_comparison.sql','011_configurable_tester_minimum.sql','013_fragrance_finder_preferences.sql','014_revision_aware_settings_writer.sql','015_guarded_seo_writer.sql'])await db.query(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8'))
 await db.query('alter table auth.users add column email_confirmed_at timestamptz')
 for(const name of ['016_atomic_guest_order_claims.sql','017_encrypted_guest_confirmations.sql'])await db.query(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8'))
 await db.query('update shipping_methods set base_fee=200,free_shipping_threshold=5000;update product_variants set stock_quantity=1000')
 const customer=randomUUID(),other=randomUUID(),racer=randomUUID()
 for(const [id,email] of [[customer,'guest@example.invalid'],[other,'other@example.invalid'],[racer,'racer@example.invalid']])await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,clock_timestamp())',[id,email])
 const base=sessionSqlClient(db),database=(await db.query('select current_database() n')).rows[0].n,calls=[],logs=[]
 const argumentsFor={lease:['p_lease','p_limit','p_request_id'],prepare:['p_id','p_lease','p_generation','p_payload','p_request_id'],
  register:['p_id','p_lease','p_generation','p_request_id'],attempt:['p_id','p_lease','p_generation','p_attempt','p_request_id'],
  snapshot:['p_id','p_lease','p_generation','p_attempt','p_request_id'],result:['p_id','p_lease','p_generation','p_attempt','p_result','p_provider_id','p_retry_after','p_request_id'],
  purge:['p_limit','p_request_id'],recover:['p_id','p_actor','p_revision','p_action','p_provider_id','p_request_id']}
 let lostAfter=null,corruptSnapshot=false
 const client={...base,async rpc(name,args){
  const op=name.match(/^guest_confirmation_(\w+)_017$/)?.[1]
  if(!op&&name!=='claim_guest_order_016')return base.rpc(name,args)
  calls.push({name,args:structuredClone(args)})
  const keys=op?argumentsFor[op]:['p_token_hash','p_customer_id','p_request_id'],c=await connection(database)
  try{await c.query("set role service_role;select set_config('request.jwt.claim.role','service_role',false)")
   const values=keys.map(k=>typeof args[k]==='object'&&args[k]!==null?JSON.stringify(args[k]):args[k])
   const r=(await c.query('select public.'+name+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') result',values)).rows[0].result
   if(lostAfter===op){lostAfter=null;throw Object.assign(Error('Fixture lost response'),{fixtureTransport:true})}
   if(corruptSnapshot&&op==='snapshot'&&r.material)r.material.authTag=Buffer.alloc(16).toString('base64')
   return {data:r,error:null}
  }catch(error){if(error.fixtureTransport)throw error;return {data:null,error:{code:error.code,message:error.message}}}finally{await c.end()}
 }}
 const environment={ORDER_CONFIRMATION_WORKER_ENABLED:'true',RESEND_API_KEY:'re_native_fixture',ORDER_CONFIRMATION_FROM:'Royal Fusion <orders@example.invalid>',
  ORDER_CONFIRMATION_REPLY_TO:'support@example.invalid',ORDER_CLAIM_ACTIVE_KEY_ID:'native',ORDER_CLAIM_ENCRYPTION_KEYRING_JSON:JSON.stringify({native:Buffer.alloc(32,7).toString('base64')})}
 let loseProviderResponse=false
 const emails=[],providerRequests=[],providerAccepted=new Map(),fetcher=async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails');const key=options.headers['Idempotency-Key'];providerRequests.push({body:options.body,key})
  let accepted=providerAccepted.get(key)
  if(accepted)assert.equal(accepted.body,options.body)
  else{accepted={id:randomUUID(),body:options.body,key};providerAccepted.set(key,accepted);emails.push(accepted)}
  if(loseProviderResponse){loseProviderResponse=false;throw Error('Synthetic lost provider response')}
  return new Response(JSON.stringify({id:accepted.id}),{status:200})
 }
 const worker=()=>new GuestConfirmationService({client,environment,linkingEnabled:true,fetcher,logger:{warn:value=>logs.push(value)}})
 const create=async()=>{const input=await requestV2(db,[normalLine(normal.variant)],{quote:{email:'guest@example.invalid'},order:{contact:{name:'Guest Fixture',email:'guest@example.invalid',phone:'00000000000'}}});return {input,order:await orderV2(db,input)}}
 const outbox=async id=>(await db.query('select * from guest_order_confirmations where order_id=$1',[id])).rows[0]
 const tokenFor=orderNumber=>JSON.parse(emails.find(e=>JSON.parse(e.body).text.includes(orderNumber)).body).text.match(/\n([0-9a-f]{64})\n/)[1]
 const claims=new GuestOrderClaimService(client,{enabled:true})
 const check=async(name,fn)=>{let error;await t.test(name,async()=>{try{await fn()}catch(e){error=e;throw e}});if(error)throw error}
 let verified=true
 const ownerEmail=(await db.query('select email from auth.users where id=$1',[admin])).rows[0].email
 const identities={customer:{id:customer,email:'guest@example.invalid',emailVerified:true,assuranceLevel:'aal1'},other:{id:other,email:'other@example.invalid',emailVerified:true,assuranceLevel:'aal1'},owner:{id:admin,email:ownerEmail,emailVerified:true,assuranceLevel:'aal2'}}
 const identityFor=email=>email===ownerEmail?identities.owner:email==='other@example.invalid'?identities.other:identities.customer
 const gateway={signIn:async({email})=>{const i=identityFor(email);return {identity:i,accessToken:i.id,refreshToken:'fixture_'+i.id,accessExpiresAt:new Date(Date.now()+3600000).toISOString()}},
  signInAdministrator:async({email})=>gateway.signIn({email}),verifyAccessToken:async token=>({identity:{...Object.values(identities).find(i=>i.id===token),emailVerified:verified}}),signOut:async()=>{}}
 const config=createAuthConfig({NODE_ENV:'test',CUSTOMER_AUTH_PROVIDER:'supabase',ADMIN_AUTH_PROVIDER:'supabase',ENABLE_GUEST_ORDER_LINKING:'true',
  CLIENT_ORIGIN:'http://localhost:5173',AUTH_CSRF_SECRET:'s'.repeat(40),AUTH_CALLBACK_URL:'http://localhost/api/v1/auth/verify/callback'})
 const runtime=createAuthRuntime({config,gateway,repository:new SupabaseSessionRepository(client)})
 const service=worker(),app=express();app.use(requestContext,createRedactedRequestLogger({info:entry=>logs.push(entry)}),cookieParser())
 app.use('/api/v1/customer/order-claims',...claimBodyParser());app.use(express.json())
 app.use('/api/v1/auth',createAuthV1Router(runtime));app.use('/api/v1/customer',createCustomerAccountV1Router(runtime))
 app.use('/api/v1/admin/order-confirmations',createGuestConfirmationOperationsV1Router(runtime,service));app.use(authErrorHandler(config))
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r))
 closes.unshift(()=>new Promise(r=>server.close(r)))
 const request=async(jar,path,method='GET',body,csrf,origin='http://localhost:5173')=>{
  const response=await fetch('http://127.0.0.1:'+server.address().port+path,{method,headers:{Origin:origin,Cookie:Object.entries(jar).map(([k,v])=>k+'='+v).join('; '),
   ...(body?{'Content-Type':'application/json'}:{}),...(csrf?{'X-RF-CSRF':csrf}:{})},...(body?{body:JSON.stringify(body)}:{})})
  for(const cookie of response.headers.getSetCookie()){const [k,v]=cookie.split(';')[0].split('=');if(v)jar[k]=v;else delete jar[k]}
  return {status:response.status,data:await response.json().catch(()=>null)}
 }
 const login=async(email,adminLogin=false)=>{const jar={},s=await request(jar,'/api/v1/auth/session'),r=await request(jar,adminLogin?'/api/v1/auth/admin/signin':'/api/v1/auth/signin','POST',{email,password:'FixturePass1!'},s.data.data.csrfToken)
  assert.equal(r.status,200);return {jar,csrf:(await request(jar,'/api/v1/auth/session')).data.data.csrfToken}}
 let order,token,session
 await check('real checkout creates an intent; application seals, registers, dispatches one fixture email and acknowledges purge',async()=>{
  const made=await create();order=made.order;const before=await state014(db);await service.runCycle();token=tokenFor(order.orderNumber)
  const j=await outbox(order.id);assert.equal(j.state,'accepted');assert.equal(j.ciphertext,null);assert.equal(j.attempt_count,1)
  assert.equal((await db.query('select claim_token_hash from guest_order_claims where order_id=$1',[order.id])).rows[0].claim_token_hash,claimHash(token))
  const after=await state014(db);delete before.audits;delete after.audits;assert.deepEqual(after,before)
  await service.runCycle();assert.equal(emails.length,1);assert.equal((await orderV2(db,made.input)).id,order.id)
 })
 await check('HTTP rejects anonymous, bad Origin/CSRF, unverified sessions, injected identity and another account',async()=>{
  assert.equal((await request({},'/api/v1/customer/order-claims','POST',{claimToken:token})).status,401)
  session=await login('guest@example.invalid');const {jar,csrf}=session
  assert.equal((await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:token},csrf,'https://evil.invalid')).status,403)
  assert.equal((await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:token})).status,403)
  assert.equal((await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:token,customerId:other},csrf)).status,400)
  await db.query("update profiles set status='Inactive' where id=$1",[customer])
  assert.equal((await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:token},csrf)).data.error.code,'CLAIM_INVALID')
  await db.query("update profiles set status='Active' where id=$1",[customer])
  verified=false;assert.equal((await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:token},csrf)).status,403);verified=true
  const wrong=await login('other@example.invalid');const rejected=await request(wrong.jar,'/api/v1/customer/order-claims','POST',{claimToken:token},wrong.csrf)
  assert.equal(rejected.data.error.code,'CLAIM_INVALID');assert(!JSON.stringify(rejected).includes(order.id))
 })
 await check('HTTP claim succeeds once, account history becomes visible only to its owner, and replay is rejected',async()=>{
  const {jar,csrf}=session,before=await state014(db),result=await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:token},csrf)
  assert.equal(result.status,200);assert.equal(result.data.data.order.id,order.id);assert(!JSON.stringify(result).includes(token))
  assert((await request(jar,'/api/v1/customer/orders')).data.data.items.some(i=>i.id===order.id))
  const wrong=await login('other@example.invalid');assert.equal((await request(wrong.jar,'/api/v1/customer/orders/'+order.id)).status,404)
  assert.equal((await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:token},csrf)).data.error.code,'CLAIM_ALREADY_USED')
  const after=await state014(db),financial=s=>({...s,orders:s.orders.map(o=>{const value={...o};if(o.id===order.id)for(const k of ['customer_id','revision','updated_at'])delete value[k];return value}),history:null,audits:null})
  assert.deepEqual(financial(after),financial(before));await db.query('select public.fulfillment_v2_snapshot_014($1)',[order.id])
  await mutate014(f,order.id,'cancel',{reason:'Isolated application claimed order'})
 })
 await check('lost preparation/registration/attempt/result responses recover across worker instances without proof replacement',async()=>{
  for(const boundary of ['prepare','register','attempt','result']){
   const made=await create();lostAfter=boundary;await worker().runCycle();const before=await outbox(made.order.id)
   await db.query("update guest_order_confirmations set lease_until=case when lease_until is null then null else clock_timestamp()-interval '1 second' end,next_attempt_at=clock_timestamp(),revision=revision+1 where order_id=$1",[made.order.id])
   await worker().runCycle();const after=await outbox(made.order.id)
   assert.equal(after.state,'accepted');assert.equal(after.token_hash,before.token_hash)
   assert.equal(emails.filter(e=>JSON.parse(e.body).text.includes(made.order.orderNumber)).length,1)
  }
 })
 await check('corrupted material returned by provider/RPC cannot register a claim or send email',async()=>{
  const made=await create();corruptSnapshot=true;const count=emails.length,w=worker();await w.runCycle();corruptSnapshot=false
  assert.equal(w.status.code,'CONFIRMATION_REVIEW_REQUIRED');assert.equal(emails.length,count)
  assert.equal((await outbox(made.order.id)).state,'prepared')
  assert.equal((await db.query('select count(*)::int n from guest_order_claims where order_id=$1',[made.order.id])).rows[0].n,0)
  await db.query("update guest_order_confirmations set lease_until=clock_timestamp()-interval '1 second',revision=revision+1 where order_id=$1",[made.order.id]);await worker().runCycle()
 })
 await check('uncertain provider acceptance recovers through a new attempt with the same request/key; concurrent workers send one logical email',async()=>{
  const made=await create(),persistent=worker();loseProviderResponse=true;await persistent.runCycle();const before=await outbox(made.order.id)
  assert.equal(before.state,'retry');assert(before.ciphertext)
  await db.query('update guest_order_confirmations set next_attempt_at=clock_timestamp(),revision=revision+1 where order_id=$1',[made.order.id])
  await persistent.runCycle();const after=await outbox(made.order.id)
  assert.equal(after.state,'accepted');assert.equal(after.attempt_count,2);assert.equal(+after.first_attempt_at,+before.first_attempt_at)
  const requests=providerRequests.filter(r=>r.key===after.provider_key);assert.equal(requests.length,2);assert.equal(requests[0].body,requests[1].body)
  assert.equal(emails.filter(e=>e.key===after.provider_key).length,1)
  const next=await create();await Promise.all([worker().runCycle(),worker().runCycle()])
  const saved=await outbox(next.order.id);assert.equal(saved.state,'accepted');assert.equal(saved.attempt_count,1)
  assert.equal(providerRequests.filter(r=>r.key===saved.provider_key).length,1)
 })
 await check('expired, tampered and competing claim requests fail safely; concurrency links at most one account',async()=>{
  const expired=await create();await worker().runCycle();const proof=tokenFor(expired.order.orderNumber)
  await db.query("update guest_order_claims set created_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 day' where order_id=$1",[expired.order.id])
  await assert.rejects(claims.claim(proof,identities.customer,'req_expired_fixture'),{code:'CLAIM_EXPIRED'})
  await assert.rejects(claims.claim('a'.repeat(64),identities.customer,'req_invalid_fixture'),{code:'CLAIM_INVALID'})
  const made=await create();await worker().runCycle();const actual=tokenFor(made.order.orderNumber)
  const results=await Promise.allSettled([claims.claim(actual,identities.customer,'req_race_first'),claims.claim(actual,{id:racer,emailVerified:true},'req_race_second')])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.equal((await db.query("select count(*)::int n from admin_audit_logs where action='guest_order_claim.completed' and resource_id=$1",[made.order.id])).rows[0].n,1)
  const duplicate=await create();await worker().runCycle();const repeat=tokenFor(duplicate.order.orderNumber)
  const sameAccount=await Promise.allSettled([claims.claim(repeat,identities.customer,'req_same_first'),claims.claim(repeat,identities.customer,'req_same_second')])
  assert.equal(sameAccount.filter(r=>r.status==='fulfilled').length,1);assert.equal(sameAccount.find(r=>r.status==='rejected').reason.code,'CLAIM_ALREADY_USED')
 })
 await check('claim signal limiter spans accounts and malformed/oversized bodies never echo credentials',async()=>{
  const {jar,csrf}=session
  const secret='d'.repeat(64)
  for(let i=0;i<5;i++)await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:secret},csrf)
  const alternate=await login('other@example.invalid')
  const response=await request(alternate.jar,'/api/v1/customer/order-claims','POST',{claimToken:secret},alternate.csrf)
  assert.equal(response.status,429);assert(!JSON.stringify(response).includes(secret))
  const large=await request(jar,'/api/v1/customer/order-claims','POST',{claimToken:secret.repeat(30)},csrf)
  assert.equal(large.status,413);assert(!JSON.stringify(large).includes(secret))
 })
 await check('Owner-only sanitized operations require authorization, CSRF and original revision',async()=>{
  assert.equal((await request({},'/api/v1/admin/order-confirmations')).status,401)
  assert.equal((await request(session.jar,'/api/v1/admin/order-confirmations')).status,403)
  const owner=await login(ownerEmail,true)
  assert.equal((await request(owner.jar,'/api/v1/customer/order-claims','POST',{claimToken:token},owner.csrf)).status,403)
  const status=await request(owner.jar,'/api/v1/admin/order-confirmations');assert.equal(status.status,200)
  assert(!JSON.stringify(status).includes(environment.RESEND_API_KEY));assert(!JSON.stringify(status).includes(token))
  const j=await outbox(order.id)
  const body={id:j.id,revision:j.revision,action:'inspect'}
  assert.equal((await request(owner.jar,'/api/v1/admin/order-confirmations/recovery','POST',body)).status,403)
  const inspected=await request(owner.jar,'/api/v1/admin/order-confirmations/recovery','POST',body,owner.csrf)
  assert.equal(inspected.status,200);assert.equal(inspected.data.data.id,j.id);assert(!('material' in inspected.data.data))
  assert.equal((await request(owner.jar,'/api/v1/admin/order-confirmations/recovery','POST',{...body,revision:'0'},owner.csrf)).status,409)
 })
 await check('application logs/DTOs contain no raw proof, hash, key, recipient or provider body',async()=>{
  const printed=JSON.stringify(logs);assert(!printed.includes(token));assert(!printed.includes(claimHash(token)));assert(!printed.includes(environment.RESEND_API_KEY));assert(!printed.includes('guest@example.invalid'))
  assert(!calls.some(c=>c.name==='issue_guest_order_claim_016'))
 })
})
