import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID,createCipheriv,createDecipheriv} from 'node:crypto'
import express from 'express'
import cookieParser from 'cookie-parser'
import {checkedFixture} from './support/checkedV1Database.js'
import {apply009,quoteV1,v1Request} from './support/scheduledSalesDatabase.js'
import {sessionSqlClient} from './support/singleAdminDatabase.js'
import {connection} from './support/release005NativeFixture.js'
import {normalLine,requestV2,orderV2} from './support/checkoutV2Database.js'
import {GuestOrderViewService} from '../services/guestOrderViewService.js'
import {GuestConfirmationService} from '../services/guestConfirmationService.js'
import {createGuestOrderViewsV1Router,viewCookieName} from '../routes/guestOrderViewsV1.js'
import {createAuthConfig} from '../auth/config.js'
import {requestContext} from '../middleware/authSecurity.js'
import {viewConfig,viewHash,createViewSession,readViewSession,viewOrderSchema,sealRecovery,openRecovery,sealViewConfirmation,openViewConfirmation} from '../services/guestOrderViewCrypto.js'
import {claimHash,sha256} from '../services/guestConfirmationCrypto.js'
import {confirmationFixture} from './support/confirmationApplicationFixture.js'
import {metadataCanonicalOrigin} from '../../../shared/metadataPolicy.js'

const sqlURL=new URL('../../supabase/release-migrations/020_guest_order_view_access.sql',import.meta.url)
test('version-2 email escapes saved summary data and preserves prepared sender/body through configuration changes',()=>{
 const environment={GUEST_ORDER_VIEW_ENABLED:'true',GUEST_ORDER_VIEW_EMAIL_WORKER_ENABLED:'true',RESEND_API_KEY:'re_synthetic',ORDER_CONFIRMATION_FROM:'Royal Fusion <orders@example.invalid>',ORDER_CONFIRMATION_REPLY_TO:'support@example.invalid',
 GUEST_ORDER_VIEW_KEYRING_JSON:JSON.stringify({fixture:Buffer.alloc(32,1).toString('base64')}),GUEST_ORDER_VIEW_ACTIVE_KEY_ID:'fixture',GUEST_ORDER_VIEW_SESSION_SECRET:Buffer.alloc(32,2).toString('base64'),GUEST_ORDER_VIEW_RATE_SECRET:Buffer.alloc(32,3).toString('base64')}
 const config=viewConfig(environment),job={id:randomUUID(),orderId:randomUUID(),expiresAt:new Date(Date.now()+86400000).toISOString()}
 const view={orderNumber:'RF-FIXTURE',createdAt:new Date().toISOString(),status:'Pending',paymentStatus:'Unpaid',paymentMethod:'Cash on Delivery',subtotal:10,discount:0,shippingFee:0,total:10,currency:'PKR',courier:null,trackingNumber:null,items:[{name:'Fragrance <script>alert(1)</script> & "saved"',size:'2 ml',quantity:1,unitPrice:10,lineTotal:10,components:[]}]}
 const order={id:job.orderId,customer_email:'fixture@example.invalid',view},payload=sealViewConfirmation(config,job,order),material={...payload,templateVersion:2}
 const body=openViewConfirmation(config,job,material,order),request=JSON.parse(body)
 assert(request.html.includes('&lt;script&gt;'));assert(!request.html.includes('<script>'));assert(request.text.includes(view.items[0].name));assert(request.html.includes('View Your Order'))
 const changed=viewConfig({...environment,ORDER_CONFIRMATION_FROM:'Royal Fusion <different@example.invalid>'})
 assert.equal(openViewConfirmation(changed,job,material,order),body)
 assert.equal(openViewConfirmation(config,{...job,expiresAt:job.expiresAt.replace('Z','+00:00')},material,order),body)
 assert.throws(()=>openViewConfirmation(config,job,{...material,authTag:Buffer.alloc(16).toString('base64')},order))
 assert.throws(()=>openViewConfirmation(config,job,material,{...order,customer_email:'other@example.invalid'}))
 assert.throws(()=>openViewConfirmation(config,{...job,orderId:randomUUID()},material,order))
})
test('Release 020 isolated PG17 migration, access, recovery and delivery boundaries',async t=>{
 const closes=[],f=await checkedFixture({after:fn=>closes.push(fn)}),{db,admin,normal}=f
 t.after(async()=>{for(const close of closes)await close()})
 await apply009(db)
 for(const name of ['010_coupon_sale_comparison.sql','011_configurable_tester_minimum.sql','013_fragrance_finder_preferences.sql','014_revision_aware_settings_writer.sql','015_guarded_seo_writer.sql'])await db.query(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8'))
 await db.query('alter table auth.users add column email_confirmed_at timestamptz')
 for(const name of ['016_atomic_guest_order_claims.sql','017_encrypted_guest_confirmations.sql','019_whatsapp_order_confirmations.sql'])await db.query(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8'))
 await db.query('update product_variants set stock_quantity=1000')
 const create=async()=>{const input={...await requestV2(db,[normalLine(normal.variant)]),whatsappConsent:false};return {input,order:(await db.query('select public.whatsapp_checkout_019(2,$1,null,$2) result',[JSON.stringify(input),'fixture_checkout'])).rows[0].result}}
 const database=(await db.query('select current_database() n')).rows[0].n,logs=[],emails=[],requests=[],accepted=new Map()
 let lostAfter,uncertain=false,corrupt=false
 const client={...sessionSqlClient(db),async rpc(name,args){
  assert.match(name,/^(guest_view_\w+_020|guest_confirmation_\w+_017)$/)
  const keys=(await db.query('select proargnames[1:pronargs] keys from pg_proc where pronamespace=\'public\'::regnamespace and proname=$1',[name])).rows[0].keys
  assert.deepEqual(Object.keys(args).sort(),[...keys].sort())
  const c=await connection(database)
  try{
   await c.query("set role service_role;select set_config('request.jwt.claim.role','service_role',false)")
   const values=keys.map(k=>args[k]!==null&&typeof args[k]==='object'?JSON.stringify(args[k]):args[k])
   const value=(await c.query('select public.'+name+'('+values.map((_,i)=>'$'+(i+1)).join(',')+') result',values)).rows[0].result
   if(lostAfter&&name==='guest_view_'+lostAfter+'_020'){lostAfter=null;throw Error('Synthetic committed-response loss')}
   if(corrupt&&name==='guest_view_snapshot_020'&&value.material)value.material.authTag=Buffer.alloc(16).toString('base64')
   return {data:value,error:null}
  }catch(e){return {data:null,error:{code:e.code,message:e.message}}}finally{await c.end()}
 }}
 const sender={RESEND_API_KEY:'re_synthetic_only',ORDER_CONFIRMATION_FROM:'Royal Fusion <orders@example.invalid>',ORDER_CONFIRMATION_REPLY_TO:'support@example.invalid'}
 const environment={...sender,GUEST_ORDER_VIEW_ENABLED:'true',GUEST_ORDER_VIEW_RECOVERY_ENABLED:'true',GUEST_ORDER_VIEW_EMAIL_WORKER_ENABLED:'true',
  GUEST_ORDER_VIEW_KEYRING_JSON:JSON.stringify({fixture:Buffer.alloc(32,11).toString('base64')}),GUEST_ORDER_VIEW_ACTIVE_KEY_ID:'fixture',
  GUEST_ORDER_VIEW_SESSION_SECRET:Buffer.alloc(32,12).toString('base64'),GUEST_ORDER_VIEW_RATE_SECRET:Buffer.alloc(32,13).toString('base64')}
 const fetcher=async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails');const key=options.headers['Idempotency-Key'];requests.push({key,body:options.body})
  let prior=accepted.get(key)
  if(prior)assert.equal(options.body,prior.body)
  else{prior={id:randomUUID(),key,body:options.body};accepted.set(key,prior);emails.push(prior)}
  if(uncertain){uncertain=false;throw Error('Synthetic accepted response lost')}
  return new Response(JSON.stringify({id:prior.id}),{status:200})
 }
 const worker=()=>new GuestOrderViewService({client,environment,fetcher,logger:{warn:v=>logs.push(v)}})
 const service=worker(),job=async id=>(await db.query('select * from guest_order_view_jobs where order_id=$1 order by created_at desc,id desc',[id])).rows[0]
 const tokenFor=id=>{const mail=emails.find(e=>e.key==='order-view/'+id+'/v2');assert(mail);return JSON.parse(mail.body).text.match(/#token=([0-9a-f]{64})/)[1]}
 const unlock=async()=>db.query("update guest_order_view_jobs set lease_until=case when lease_until is null then null else clock_timestamp()-interval '1 second' end,next_attempt_at=clock_timestamp(),revision=revision+1 where state not in ('accepted','expired','suppressed','abandoned')")
 const catalog=async()=> (await db.query(`select jsonb_build_object(
  'functions',(select jsonb_agg(jsonb_build_array(p.oid::regprocedure::text,p.prosrc,p.proowner,p.proacl,p.proconfig,p.prosecdef) order by p.oid) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname not like 'guest_view_%_020'),
  'tables',(select jsonb_agg(jsonb_build_array(c.oid::regclass::text,c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity) order by c.oid) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname not like 'guest_order_view_%'),
  'columns',(select jsonb_agg(to_jsonb(a) order by a.attrelid,a.attnum) from pg_attribute a join pg_class c on c.oid=a.attrelid where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname not like 'guest_order_view_%' and a.attnum>0),
  'constraints',(select jsonb_agg(to_jsonb(k) order by k.oid) from pg_constraint k join pg_class c on c.oid=k.conrelid where c.relnamespace='public'::regnamespace and c.relname not like 'guest_order_view_%'),
  'policies',(select jsonb_agg(to_jsonb(p) order by p.oid) from pg_policy p),
  'triggers',(select jsonb_agg(to_jsonb(g) order by g.oid) from pg_trigger g where not g.tgisinternal and g.tgname not like '%guest%view%020' and g.tgrelid not in (select oid from pg_class where relname like 'guest_order_view_%')),
  'defaults',(select jsonb_agg(to_jsonb(a) order by a.oid) from pg_default_acl a)) result`)).rows[0].result
 const historical=await create()
 const legacy=new GuestConfirmationService({client,environment:{...sender,ORDER_CONFIRMATION_WORKER_ENABLED:'true',ORDER_CLAIM_ACTIVE_KEY_ID:'legacy',ORDER_CLAIM_ENCRYPTION_KEYRING_JSON:JSON.stringify({legacy:Buffer.alloc(32,9).toString('base64')})},linkingEnabled:true,fetcher:async()=>{throw Error('Synthetic unavailable')},logger:{warn:v=>logs.push(v)}})
 await legacy.runCycle()
 const historyBefore=(await db.query('select to_jsonb(j) j from guest_order_confirmations j')).rows,claimsBefore=(await db.query('select to_jsonb(c) c from guest_order_claims c')).rows
 await t.test('installation preserves existing function/security/policy/trigger/default-ACL inventory and prepared history',async()=>{
  const before=await catalog()
  const diagnostic=async phase=>(await db.query(await readFile(new URL('../../../docs/guest-order-view-release020-'+phase+'.sql',import.meta.url),'utf8'))).find(r=>r.rows?.[0]?.guest_view020_verification)?.rows[0].guest_view020_verification
  const pre=await diagnostic('pre');assert.equal(pre.newObjectsAbsent,true);assert.equal(pre.requiredBodyHashes,true);assert.equal(pre.pg17Postgres,true)
  await db.query(await readFile(sqlURL,'utf8'));assert.deepEqual(await catalog(),before)
  const post=await diagnostic('post');assert.equal(post.newFunctionsApproved,true);assert.equal(post.newTablesProtected,true);assert.deepEqual(post.existingInventory,pre.existingInventory)
  assert.deepEqual(post.controls,{singleton:true,routing_enabled:false,access_enabled:false,recovery_enabled:false,dispatch_enabled:false})
  assert.deepEqual((await db.query('select to_jsonb(j) j from guest_order_confirmations j')).rows,historyBefore)
  assert.deepEqual((await db.query('select to_jsonb(c) c from guest_order_claims c')).rows,claimsBefore)
  assert.equal((await db.query('select count(*) n from guest_order_view_jobs')).rows[0].n,'0')
  assert.equal((await db.query('select state from guest_order_confirmations where order_id=$1',[historical.order.id])).rows[0].state,'retry')
 })
 await t.test('all new tables deny browser/service direct access; only service gets hardened RPCs',async()=>{
  const tables=(await db.query("select relname,relrowsecurity,has_table_privilege('anon',oid,'SELECT') a,has_table_privilege('authenticated',oid,'SELECT') b,has_table_privilege('service_role',oid,'SELECT') s from pg_class where relnamespace='public'::regnamespace and relname in ('guest_order_view_control','guest_order_view_grants','guest_order_view_jobs','guest_order_view_recovery')")).rows
  assert.equal(tables.length,4);for(const r of tables)assert.deepEqual([r.relrowsecurity,r.a,r.b,r.s],[true,false,false,false])
  const funcs=(await db.query("select prosecdef,proconfig,has_function_privilege('anon',oid,'EXECUTE') a,has_function_privilege('authenticated',oid,'EXECUTE') b,has_function_privilege('service_role',oid,'EXECUTE') s from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_view_%_020'")).rows
  assert(funcs.length>10);for(const r of funcs){assert.equal(r.a,false);assert.equal(r.b,false);assert.equal(r.s,r.prosecdef);assert(r.proconfig.includes('search_path=""'))}
 })
 await t.test('disabled install leaves original routing intact and all environment controls fail closed',async()=>{
  const made=await create();assert.equal(await job(made.order.id),undefined)
  assert.equal((await db.query('select state from guest_order_confirmations where order_id=$1',[made.order.id])).rows[0].state,'intent')
  for(const env of [{},{...environment,GUEST_ORDER_VIEW_ENABLED:'false',GUEST_ORDER_VIEW_RECOVERY_ENABLED:'false',GUEST_ORDER_VIEW_EMAIL_WORKER_ENABLED:'false'},{...environment,GUEST_ORDER_VIEW_ENABLED:'TRUE'},{...environment,GUEST_ORDER_VIEW_SESSION_SECRET:'bad'}]){
   const c=viewConfig(env);assert.equal(c.enabled,false);assert.equal(c.dispatchEnabled,false)
  }
  assert.equal((await new GuestOrderViewService({environment:{}}).worker.runCycle()).skipped,true)
  await db.query('update guest_order_view_control set routing_enabled=true,access_enabled=true,recovery_enabled=true,dispatch_enabled=true')
 })
 let made,firstJob,token,session
 await t.test('supported checkout queues one new job atomically, suppresses only new legacy intent and retry deduplicates',async()=>{
  made=await create();firstJob=await job(made.order.id);assert.equal(firstJob.state,'intent')
  assert.equal((await orderV2(db,(({whatsappConsent,...rest})=>rest)(made.input))).id,made.order.id)
  assert.equal((await db.query('select consent from whatsapp_checkout_consents where order_id=$1',[made.order.id])).rows[0].consent,false);assert.equal((await db.query('select count(*) n from whatsapp_notifications')).rows[0].n,'0')
  assert.equal((await db.query('select count(*) n from guest_order_view_jobs where order_id=$1',[made.order.id])).rows[0].n,'1')
  assert.equal((await db.query('select state from guest_order_confirmations where order_id=$1',[made.order.id])).rows[0].state,'suppressed')
  assert.deepEqual((await db.query('select to_jsonb(j) j from guest_order_confirmations j where order_id=$1',[historical.order.id])).rows,[historyBefore[0]])
  assert.equal((await db.query("select count(*) n from admin_audit_logs where action='guest_confirmation.routed_view_020' and metadata->>'orderId'=$1",[made.order.id])).rows[0].n,'1')
  const input=await requestV2(db,[normalLine(normal.variant)]),before=(await db.query('select count(*) n from orders')).rows[0].n
  await db.query("create function public.fixture_view_fail() returns trigger language plpgsql as $$begin raise exception 'fixture atomic';end$$;create trigger fixture_view_fail before insert on guest_order_view_jobs for each row execute function fixture_view_fail()")
  await assert.rejects(orderV2(db,input),/fixture atomic/)
  assert.equal((await db.query('select count(*) n from orders')).rows[0].n,before)
  await db.query('drop trigger fixture_view_fail on guest_order_view_jobs;drop function fixture_view_fail()')
 })
 await t.test('one version-2 summary email is frozen, accepted and purged without altering the order',async()=>{
  const before=(await db.query('select to_jsonb(o) o from orders o where id=$1',[made.order.id])).rows
  await Promise.all([service.worker.runCycle(),worker().worker.runCycle()]);const j=await job(made.order.id);assert.equal(j.state,'accepted',JSON.stringify(logs));assert.equal(j.attempt_count,1);assert.equal(j.ciphertext,null)
  token=tokenFor(j.id);assert.equal(viewHash(token),j.token_hash);assert(!JSON.stringify(j).includes(token))
  const message=JSON.parse(emails.find(e=>e.key===j.provider_key).body);assert(message.html.includes('View Your Order'));assert(message.text.includes('Subtotal:'));assert(!message.text.includes('Fictional Address'))
  await service.worker.runCycle();assert.equal(emails.length,1)
  assert.deepEqual((await db.query('select to_jsonb(o) o from orders o where id=$1',[made.order.id])).rows,before)
 })
 await t.test('current V1 checkout uses the same atomic routing and preserves frozen false WhatsApp consent',async()=>{
  const input=v1Request(normal.variant),q=await quoteV1(db,input),request={idempotencyKey:q.idempotencyKey,items:input.items,contact:{name:'Fixture',email:input.email,phone:'00000000000'},shipping:{address:'Fixture address',...input.shipping,notes:''},paymentMethod:'Cash on Delivery',couponCode:'',quoteFingerprint:q.quoteFingerprint,whatsappConsent:false}
  const submit=async req=>(await db.query('select public.whatsapp_checkout_019(1,$1,null,$2) result',[JSON.stringify(req),'fixture_v1_checkout'])).rows[0].result
  const receipt=await submit(request);assert.equal((await submit(request)).id,receipt.id)
  assert.equal((await job(receipt.id)).state,'intent');await assert.rejects(submit({...request,whatsappConsent:true}),/V2_IDEMPOTENCY_CONFLICT/)
  await service.worker.runCycle();assert.equal((await job(receipt.id)).state,'accepted')
  assert.equal((await db.query('select consent from whatsapp_checkout_consents where order_id=$1',[receipt.id])).rows[0].consent,false)
  assert.equal((await db.query('select count(*) n from whatsapp_notifications')).rows[0].n,'0')
 })
 await t.test('explicit proof exchange is order-scoped, DTO allowlisted, and never claims ownership',async()=>{
  await assert.rejects(service.exchange('f'.repeat(64),'fixture_invalid'))
  const result=await service.exchange(token,'fixture_exchange');session=result.cookie
  const detail=await service.detail(session.value,'fixture_detail');assert.equal(detail.orderNumber,made.order.orderNumber);assert.deepEqual(Object.keys(detail).sort(),Object.keys(viewOrderSchema.shape).sort())
  const serialized=JSON.stringify(detail);for(const secret of ['fixture@example.invalid','Fictional Address',made.order.id,'customer_id','internal_notes'])assert(!serialized.includes(secret))
  assert.equal((await db.query('select customer_id from orders where id=$1',[made.order.id])).rows[0].customer_id,null)
  assert.equal((await db.query('select count(*) n from guest_order_claims where order_id=$1',[made.order.id])).rows[0].n,'0')
  await db.query('update guest_order_view_control set access_enabled=false');await assert.rejects(service.exchange(token,'fixture_access_disabled'));await assert.rejects(service.detail(session.value,'fixture_access_disabled'));await db.query('update guest_order_view_control set access_enabled=true')
  await db.query('delete from guest_order_view_control');await assert.rejects(service.exchange(token,'fixture_no_control'));await assert.rejects(service.detail(session.value,'fixture_no_control'));const unrouted=await create();assert.equal(await job(unrouted.order.id),undefined);const noLease=await client.rpc('guest_view_lease_020',{p_lease:randomUUID(),p_limit:10,p_request_id:'fixture_no_control'});assert.deepEqual(noLease.data.jobs,[]);await db.query('insert into guest_order_view_control(singleton,routing_enabled,access_enabled,recovery_enabled,dispatch_enabled) values(true,true,true,true,true)')
  const grant=(await db.query('select * from guest_order_view_grants where order_id=$1',[made.order.id])).rows[0]
  await assert.rejects(service.detail(grant.id,'fixture_raw_grant'))
  await db.query("update guest_order_view_grants set expires_at=clock_timestamp()-interval '1 second' where id=$1",[grant.id])
  await assert.rejects(service.exchange(token,'fixture_expired_link'));await assert.rejects(service.detail(session.value,'fixture_expired_grant'))
  await db.query('update guest_order_view_grants set expires_at=$1 where id=$2',[grant.expires_at,grant.id])
 })
 await t.test('signed sessions reject tampering/expiry and never extend beyond the link',async()=>{
  const c=viewConfig(environment),now=Date.now(),id=randomUUID(),short=createViewSession(c,id,new Date(now+1000).toISOString(),now)
  assert.equal(short.expires,now+1000);assert.equal(readViewSession(c,short.value,now),id)
  assert.throws(()=>readViewSession(c,short.value,now+1001));assert.throws(()=>readViewSession(c,short.value+'x',now));assert.throws(()=>readViewSession(c,token,now))
  assert.equal(createViewSession(c,id,new Date(now+86400000).toISOString(),now).expires,now+1800000)
 })
 const recover=async(order=made.order.orderNumber,email='fixture@example.invalid',ip='fixture-ip')=>service.requestLink({id:randomUUID(),orderNumber:order,email},ip,'fixture_recovery')
 await t.test('pending replacement does not revoke the old link; redemption activates next generation and revokes old sessions',async()=>{
  await recover();await service.worker.runCycle();const newer=await job(made.order.id),replacement=tokenFor(newer.id)
  assert.notEqual(replacement,token);assert.equal((await service.detail(session.value,'fixture_pending')).orderNumber,made.order.orderNumber)
  const result=await service.exchange(replacement,'fixture_replacement');assert.equal(result.order.orderNumber,made.order.orderNumber)
  await assert.rejects(service.exchange(token,'fixture_old_link'));await assert.rejects(service.detail(session.value,'fixture_old_session'))
  token=replacement;session=result.cookie
 })
 await t.test('revocation denies links/sessions and fences pending unprepared jobs, with Owner enforcement',async()=>{
  const pending=await create();await recover(pending.order.orderNumber);await assert.rejects(service.revoke(pending.order.id,randomUUID(),'fixture_wrong_owner'))
  await service.revoke(pending.order.id,admin,'fixture_owner_revoke');await service.worker.runCycle();assert.equal((await job(pending.order.id)).state,'suppressed');assert.equal((await db.query('select count(*) n from guest_order_view_jobs where order_id=$1 and source_request is not null',[pending.order.id])).rows[0].n,'0')
  await service.revoke(made.order.id,admin,'fixture_owner_revoke');await assert.rejects(service.exchange(token,'fixture_revoked'));await assert.rejects(service.detail(session.value,'fixture_revoked_session'))
 })
 await t.test('recovery admits nonmatches uniformly with encrypted intake, cooldown, pair and IP limits',async()=>{
  const count=async()=>Number((await db.query('select count(*) n from guest_order_view_recovery')).rows[0].n),before=await count()
  for(let i=0;i<2;i++)await recover('RF-NONEXISTENT','missing@example.invalid','limit-ip')
  assert.equal(await count(),before+1)
  const rejected=await client.rpc('guest_view_request_020',{p_id:randomUUID(),p_ip:'a'.repeat(64),p_signal:'b'.repeat(64),p_digest:'c'.repeat(64),p_payload:{plaintext:'must not persist'},p_request_id:'fixture_bad_envelope'});assert(rejected.error)
  assert((await client.rpc('guest_view_resolve_020',{p_id:randomUUID(),p_lease:null,p_generation:0,p_order_number:'RF-MISSING',p_email:'none@example.invalid',p_request_id:'fixture_bad_lease'})).error)
  const row=(await db.query('select * from guest_order_view_recovery order by created_at desc limit 1')).rows[0]
  assert(!JSON.stringify(row).includes('missing@example.invalid'));assert(!JSON.stringify(row).includes('limit-ip'))
  for(let i=0;i<4;i++){await db.query("update guest_order_view_recovery set created_at=created_at-interval '6 minutes' where signal_hash=$1",[row.signal_hash]);await recover('RF-NONEXISTENT','missing@example.invalid','other-ip-'+i)}
  assert.equal(await count(),before+3)
  for(let i=0;i<12;i++)await recover('RF-MISSING-'+i,'none@example.invalid','bounded-ip')
  assert.equal(await count(),before+13)
  const c=viewConfig(environment),input={id:randomUUID(),orderNumber:'RF-FIXTURE',email:'fixture@example.invalid'},payload=sealRecovery(c,input)
  assert.equal(openRecovery(c,{id:input.id,payload,digest:(await import('../services/guestConfirmationCrypto.js')).sha256(JSON.stringify(input))}).email,input.email)
  assert.throws(()=>openRecovery(c,{id:randomUUID(),payload,digest:'f'.repeat(64)}))
  const emailCount=emails.length;await service.worker.runCycle();assert.equal(emails.length,emailCount)
  assert.equal((await db.query('select count(*) n from guest_order_view_recovery where payload is not null')).rows[0].n,'3')
  await service.worker.runCycle();assert.equal((await db.query('select count(*) n from guest_order_view_recovery where payload is not null')).rows[0].n,'0');assert.equal(emails.length,emailCount)
 })
 await t.test('historical recovery is explicit, bounded to 180 days and never registers a mismatched mailbox',async()=>{
  const old=await create();await db.query("alter table orders disable trigger user;update orders set created_at=clock_timestamp()-interval '181 days' where id='"+old.order.id+"';alter table orders enable trigger user")
  const count=emails.length;await recover(old.order.orderNumber);await recover(historical.order.orderNumber,'wrong@example.invalid');await service.worker.runCycle()
  // The initial future order still has its own eligible job; recovery adds none.
  assert.equal((await db.query('select count(*) n from guest_order_view_jobs where source_request is not null and order_id=$1',[old.order.id])).rows[0].n,'0')
  assert.equal((await db.query('select count(*) n from guest_order_view_jobs where order_id=$1',[historical.order.id])).rows[0].n,'0');assert(emails.length>=count)
 })
 await t.test('lost committed boundary responses and uncertain provider acceptance reuse the original identity and bytes',async()=>{
  for(const boundary of ['prepare','register','attempt','result','provider']){
   const value=await create();if(boundary==='provider')uncertain=true;else lostAfter=boundary
   await worker().worker.runCycle();const before=await job(value.order.id);await unlock();await worker().worker.runCycle();const after=await job(value.order.id)
   assert.equal(after.state,'accepted',boundary+JSON.stringify(logs));assert.equal(after.token_hash,before.token_hash)
   assert.equal(emails.filter(e=>e.key===after.provider_key).length,1)
   const sent=requests.filter(e=>e.key===after.provider_key);assert(sent.every(e=>e.body===sent[0].body))
  }
 })
 await t.test('ciphertext corruption and database dispatch denial never send or invalidate committed orders',async()=>{
  const value=await create();lostAfter='prepare';await worker().worker.runCycle();await unlock();const count=emails.length;corrupt=true
  await worker().worker.runCycle();corrupt=false;assert.equal(emails.length,count)
  assert.equal((await orderV2(db,(({whatsappConsent,...rest})=>rest)(value.input))).id,value.order.id)
  await db.query('update guest_order_view_control set dispatch_enabled=false');await unlock();await worker().worker.runCycle();assert.equal(emails.length,count)
  assert(!JSON.stringify(logs).includes('re_synthetic_only'));assert(!JSON.stringify(logs).includes(token))
 })
 await t.test('GET/HEAD cannot exchange proof; bad Origin fails; recovery responses are uniform; cookie is scoped and secure',async()=>{
  const app=express();app.use(requestContext,cookieParser());app.use('/api/v1/public/order-view',createGuestOrderViewsV1Router({config:createAuthConfig({NODE_ENV:'test',AUTH_CSRF_SECRET:'view020_synthetic_csrf_secret_at_least_32_chars'})},service))
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));closes.unshift(()=>new Promise(resolve=>server.close(resolve)))
  const base='http://127.0.0.1:'+server.address().port+'/api/v1/public/order-view'
  const call=(path,method='GET',body,origin='http://localhost:5173')=>fetch(base+path,{method,headers:{Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})})
  for(const method of ['GET','HEAD'])assert.equal((await call('/session?token='+token,method)).status,404)
  assert.equal((await call('/session','POST',{token},'https://evil.invalid')).status,403)
  const responses=[];for(const body of [{id:randomUUID(),orderNumber:made.order.orderNumber,email:'fixture@example.invalid'},{id:randomUUID(),orderNumber:'RF-UNKNOWN',email:'none@example.invalid'},{}]){
   const response=await call('/link-requests','POST',body);assert.equal(response.status,202);responses.push(await response.text());assert.match(response.headers.get('cache-control'),/no-store/)
  }assert.equal(new Set(responses).size,1)
  await db.query('update guest_order_view_control set dispatch_enabled=true');const fresh=await create();await worker().worker.runCycle();const j=await job(fresh.order.id)
  const response=await call('/session','POST',{token:tokenFor(j.id)});assert.equal(response.status,200);const cookie=response.headers.get('set-cookie')
  for(const text of [viewCookieName+'=','HttpOnly','Secure','SameSite=Strict','Path=/api/v1/public/order-view'])assert(cookie.includes(text))
  assert(!JSON.stringify(await response.json()).includes(tokenFor(j.id)))
 })
 await t.test('existing claim proof remains independent and claiming ends guest viewing',async()=>{
  const fresh=await create();await worker().worker.runCycle();const j=await job(fresh.order.id),proof=tokenFor(j.id),opened=await service.exchange(proof,'fixture_before_claim'),customer=randomUUID(),claim='c'.repeat(64)
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,clock_timestamp())',[customer,'fixture@example.invalid'])
  await db.query('select public.issue_guest_order_claim_016($1,$2,$3)',[fresh.order.id,claimHash(claim),'fixture_issue_claim'])
  await assert.rejects(service.exchange(claim,'fixture_claim_not_view'))
  await db.query('select public.claim_guest_order_016($1,$2,$3)',[claimHash(claim),customer,'fixture_account_claim'])
  await assert.rejects(service.detail(opened.cookie.value,'fixture_after_claim'));await assert.rejects(service.exchange(proof,'fixture_after_claim'))
  assert.equal((await db.query('select customer_id from orders where id=$1',[fresh.order.id])).rows[0].customer_id,customer)
  const request=await requestV2(db,[normalLine(normal.variant)]),registered=await orderV2(db,request,customer);assert.equal(await job(registered.id),undefined)
 })
})
function budgetFixture(count=12,name='&'.repeat(120),componentName='&'.repeat(100)){
 const environment={GUEST_ORDER_VIEW_ENABLED:'true',GUEST_ORDER_VIEW_EMAIL_WORKER_ENABLED:'true',RESEND_API_KEY:'re_synthetic_review',ORDER_CONFIRMATION_FROM:'Royal Fusion <orders@example.invalid>',ORDER_CONFIRMATION_REPLY_TO:'support@example.invalid',
 GUEST_ORDER_VIEW_KEYRING_JSON:JSON.stringify({review:Buffer.alloc(32,1).toString('base64')}),GUEST_ORDER_VIEW_ACTIVE_KEY_ID:'review',GUEST_ORDER_VIEW_SESSION_SECRET:Buffer.alloc(32,2).toString('base64'),GUEST_ORDER_VIEW_RATE_SECRET:Buffer.alloc(32,3).toString('base64')}
 const config=viewConfig(environment),job={id:randomUUID(),orderId:randomUUID(),expiresAt:new Date(Date.now()+86400000).toISOString()}
 const view={orderNumber:'RF-BUDGET-FIXTURE',createdAt:new Date().toISOString(),status:'Pending',paymentStatus:'Unpaid',paymentMethod:'Cash on Delivery',subtotal:count*10,discount:5,shippingFee:200,total:count*10+195,currency:'PKR',courier:null,trackingNumber:null,
 items:Array.from({length:count},()=>({name,size:'50 ml',quantity:1,unitPrice:10,lineTotal:10,components:Array.from({length:3},()=>({name:componentName,size:'2 ml',quantityPerPack:1,totalPhysicalQuantity:1}))}))}
 return {environment,config,job,order:{id:job.orderId,customer_email:'fixture@example.invalid',view}}
}
const budgetAad=(job,tokenHash)=>Buffer.from(JSON.stringify(['rf:guest-view:020',2,job.id,job.orderId,tokenHash,new Date(job.expiresAt).toISOString()]))
function budgetEnvelope(config,job,payload){
 const cipher=createDecipheriv('aes-256-gcm',config.keys.get(payload.keyId),Buffer.from(payload.nonce,'base64'));cipher.setAAD(budgetAad(job,payload.tokenHash));cipher.setAuthTag(Buffer.from(payload.authTag,'base64'))
 const bytes=Buffer.concat([cipher.update(Buffer.from(payload.ciphertext,'base64')),cipher.final()])
 return {bytes:bytes.length,envelope:JSON.parse(bytes.toString('utf8'))}
}
test('Release 020 correction budgets twelve-pack, escaped and Unicode summaries as complete UTF-8 envelopes',()=>{
 for(const [name,componentName] of [['&'.repeat(120),'&'.repeat(100)],[`<>&"'`.repeat(100),`"\\\n<&`.repeat(100)],['عود🌹'.repeat(100),'خوشبو🌷'.repeat(80)]]){
  const {config,job,order}=budgetFixture(12,name,componentName),before=structuredClone(order)
  const payload=sealViewConfirmation(config,job,order),{bytes,envelope}=budgetEnvelope(config,job,payload),snapshot=envelope.snapshot
  assert(bytes<=32768);assert.equal(bytes,Buffer.byteLength(JSON.stringify(envelope),'utf8'));assert.equal(bytes,Buffer.from(payload.ciphertext,'base64').length)
  assert(snapshot.items.length<12);assert(snapshot.items.length>0);assert.equal(snapshot.itemCount,12)
  for(const key of ['subtotal','discount','shippingFee','total'])assert.equal(snapshot[key],order.view[key])
  assert(envelope.request.text.includes(`${12-snapshot.items.length} item lines omitted`));assert(envelope.request.html.includes('View Your Order'));assert(envelope.request.text.includes('#token='+envelope.token))
  assert(envelope.request.text.includes('Total: PKR '+order.view.total.toFixed(2)));assert.deepEqual(order,before)
  for(const item of snapshot.items)for(const value of [item.name,...item.components.map(c=>c.name)])assert(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value))
  const second=budgetEnvelope(config,job,sealViewConfirmation(config,job,order)).envelope
  assert.deepEqual(second.snapshot,snapshot) // Random proof/nonce do not influence truncation.
  assert.equal(openViewConfirmation(config,job,{...payload,templateVersion:2},order),JSON.stringify(envelope.request))
 }
})
test('Release 020 correction enforces 32767/32768/32769 complete serialized byte boundaries',()=>{
 const {config,job,order}=budgetFixture(0),initial=budgetEnvelope(config,job,sealViewConfirmation(config,job,order)).bytes
 // Synthetic sender overhead isolates the serialization boundary. Startup
 // configuration independently rejects oversized senders in real operation.
 const withPadding=n=>Object.defineProperty(Object.create(config),'from',{value:config.from+'x'.repeat(n)})
 for(const limit of [32767,32768]){
  const padded=withPadding(limit-initial),payload=sealViewConfirmation(padded,job,order)
  assert.equal(budgetEnvelope(padded,job,payload).bytes,limit)
 }
 assert.throws(()=>sealViewConfirmation(withPadding(32769-initial),job,order),error=>error.code==='EMAIL_PAYLOAD_TOO_LARGE')
})
test('Release 020 correction preserves an original prepared envelope without a summary marker',()=>{
 const {config,job,order}=budgetFixture(1,'Original pack','Original tester'),token='c'.repeat(64),expiry=new Date(job.expiresAt).toISOString(),link=metadataCanonicalOrigin+'/orders/view#token='+token
 order.view.items[0].components=[]
 const snapshot={...order.view,recipient:order.customer_email,itemCount:1},note='Transactional order information only; this is not a marketing subscription. Payment status shown in this email is its saved status when prepared. The private page shows current saved status.'
 const request={from:config.from,to:[order.customer_email],reply_to:config.replyTo,subject:'Royal Fusion order confirmation',
 text:`Royal Fusion — Order confirmation\nOrder: RF-BUDGET-FIXTURE\nOriginal pack (50 ml) × 1 — PKR 10.00\nSubtotal: PKR 10.00\nDiscount: PKR 5.00\nShipping: PKR 200.00\nTotal: PKR 205.00\nPayment method: Cash on Delivery\nPayment status when prepared: Unpaid\nView Your Order: ${link}\nPrivate link expires: ${expiry}\n${note}`,
 html:`<!doctype html><html><body><h1>Order confirmation</h1><p>Order: RF-BUDGET-FIXTURE</p><ul><li>Original pack (50 ml) × 1 — PKR 10.00</li></ul><p>Subtotal: PKR 10.00<br>Discount: PKR 5.00<br>Shipping: PKR 200.00<br>Total: PKR 205.00</p><p>Cash on Delivery · Unpaid when prepared</p><p><a href="${link}">View Your Order</a></p><p>Private link expires: ${expiry}</p><p>${note}</p></body></html>`}
 const plain=Buffer.from(JSON.stringify({version:2,orderId:job.orderId,token,expiresAt:expiry,snapshot,request})),nonce=Buffer.alloc(12,7),tokenHash=viewHash(token),cipher=createCipheriv('aes-256-gcm',config.keys.get('review'),nonce)
 cipher.setAAD(budgetAad(job,tokenHash));const material={ciphertext:Buffer.concat([cipher.update(plain),cipher.final()]).toString('base64'),nonce:nonce.toString('base64'),authTag:cipher.getAuthTag().toString('base64'),keyId:'review',encryptionVersion:1,templateVersion:2,tokenHash,requestDigest:sha256(JSON.stringify(request))}
 assert.equal(openViewConfirmation(config,job,material,order),JSON.stringify(request))
})
test('Release 020 correction prepares an oversized summary once and reuses frozen provider bytes after uncertainty',async()=>{
 const f=confirmationFixture(),{environment,order}=budgetFixture();f.j.providerKey='order-view/'+f.j.id+'/v2';order.id=f.j.orderId
 const before=structuredClone(order),convert=value=>Array.isArray(value)?value.map(convert):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([k,v])=>[k,k==='contractVersion'&&v===17?20:k==='templateVersion'&&v===1?2:convert(v)])):value
 const client={async rpc(name,args){
  if(name==='guest_view_intakes_020')return {data:[],error:null}
  if(name==='guest_view_email_order_020')return {data:structuredClone(order),error:null}
  return convert(await f.client.rpc(name.replace('guest_view_','guest_confirmation_').replace('_020','_017'),args))
 }},sent=[]
 const worker=()=>new GuestOrderViewService({client,environment,clock:f.clock,logger:f.logger,fetcher:async(_url,options)=>{
  sent.push({body:options.body,key:options.headers['Idempotency-Key']})
  if(sent.length===1)throw Error('Synthetic accepted-response loss')
  return new Response(JSON.stringify({id:randomUUID()}),{status:200})
 }})
 await worker().worker.runCycle();assert.equal(f.j.state,'retry',JSON.stringify(f.logs));assert.equal(f.j.attemptCount,1);assert.equal(sent.length,1);assert.deepEqual(order,before)
 const prepared=f.calls.find(c=>c.name==='guest_confirmation_prepare_017').args.p_payload
 assert(Buffer.from(prepared.ciphertext,'base64').length<=32768);assert(JSON.parse(sent[0].body).text.includes('item lines omitted'))
 f.advance(120001);await worker().worker.runCycle();assert.equal(f.j.state,'accepted',JSON.stringify(f.logs));assert.equal(f.j.attemptCount,2)
 assert.equal(f.calls.filter(c=>c.name==='guest_confirmation_prepare_017').length,1);assert.deepEqual(sent[1],sent[0])
 await worker().worker.runCycle();assert.equal(sent.length,2)
})
test('Release 020 correction POST reports all standalone indexes and rejects missing or nonunique critical indexes',async t=>{
 const closes=[],{db}=await checkedFixture({after:fn=>closes.push(fn)});t.after(async()=>{for(const close of closes)await close()})
 await apply009(db)
 for(const name of ['010_coupon_sale_comparison.sql','011_configurable_tester_minimum.sql','013_fragrance_finder_preferences.sql','014_revision_aware_settings_writer.sql','015_guarded_seo_writer.sql'])await db.query(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8'))
 await db.query('alter table auth.users add column email_confirmed_at timestamptz')
 for(const name of ['016_atomic_guest_order_claims.sql','017_encrypted_guest_confirmations.sql','019_whatsapp_order_confirmations.sql','020_guest_order_view_access.sql'])await db.query(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8'))
 const diagnostic=async()=> (await db.query(await readFile(new URL('../../../docs/guest-order-view-release020-post.sql',import.meta.url),'utf8'))).find(r=>r.rows?.[0]?.guest_view020_verification).rows[0].guest_view020_verification
 const post=await diagnostic();assert.equal(post.criticalIndexesApproved,true);assert.equal(post.newFunctionsApproved,true);assert.equal(post.newTablesProtected,true)
 assert.equal(post.newObjects.indexes.length,15);assert.equal(post.newObjects.indexes.filter(i=>i.standalone).length,6)
 for(const index of post.newObjects.indexes){assert(index.valid&&index.ready&&index.live);assert(index.definition.startsWith('CREATE '));assert(index.table.startsWith('public.guest_order_view_'))}
 const critical=post.newObjects.indexes.filter(i=>['guest_order_view_initial_020','guest_view_nonce_020'].includes(i.name));assert.equal(critical.length,2);assert(critical.every(i=>i.unique&&i.standalone&&i.predicate))
 // Owned disposable cluster only: detect real drift instead of trusting names/counts.
 await db.query('drop index public.guest_order_view_initial_020');assert.equal((await diagnostic()).criticalIndexesApproved,false)
 await db.query('create index guest_order_view_initial_020 on public.guest_order_view_jobs(order_id) where source_request is null');assert.equal((await diagnostic()).criticalIndexesApproved,false)
 await db.query('drop index public.guest_order_view_initial_020;create unique index guest_order_view_initial_020 on public.guest_order_view_jobs(order_id) where source_request is null');assert.equal((await diagnostic()).criticalIndexesApproved,true)
})
