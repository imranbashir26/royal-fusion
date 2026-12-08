import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv} from 'node:crypto'
import {checkedFixture} from './support/checkedV1Database.js'
import {apply009,v1Request,quoteV1,placeV1} from './support/scheduledSalesDatabase.js'
import {connection} from './support/release005NativeFixture.js'
import {normalLine,fixedLine,configuredLine,requestV2,orderV2} from './support/checkoutV2Database.js'
import {testerFixture,savePack,productPatch} from './support/testerCatalogDatabase.js'
import {mutate014,state014,client014} from './support/fulfillmentV2Database.js'
import {CustomerOrdersService} from '../services/customerOrdersService.js'

// Approved migration fingerprints use canonical LF; Git checkout line endings are not SQL changes.
const source=async name=>(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8')).replaceAll('\r\n','\n')
const digest=text=>createHash('sha256').update(text).digest('hex')
const requestId='confirmation_017_fixture'
test('Release 017 encrypted confirmation boundaries, fencing and affected checkout regressions',async t=>{
 const clients=[],fixtureTeardowns=[]
 t.after(async()=>{for(const c of clients)await c.end();for(const close of fixtureTeardowns)await close()})
 const f=await checkedFixture({after:close=>fixtureTeardowns.push(close)}),{db,admin}=f
 await apply009(db)
 for(const file of ['010_coupon_sale_comparison.sql','011_configurable_tester_minimum.sql','013_fragrance_finder_preferences.sql','014_revision_aware_settings_writer.sql','015_guarded_seo_writer.sql'])await db.query(await source(file))
 await db.query('alter table auth.users add column email_confirmed_at timestamptz')
 const sql016=await source('016_atomic_guest_order_claims.sql')
 assert.equal(digest(sql016),'696d99064e3c52e22b19af3035b8d907a8f54c5518910b191f7f29f8639871b5')
 await db.query(sql016)
 await db.query("update shipping_methods set base_fee=200,free_shipping_threshold=5000;update product_variants set stock_quantity=1000")
 const customer=randomUUID(),other=randomUUID()
 for(const id of [customer,other])await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,clock_timestamp())',[id,id===customer?'fixture@example.invalid':'other@example.invalid'])
 await db.query('create role confirmation017_default;create role "confirmation017 quoted";alter default privileges for role postgres in schema public grant all on tables to confirmation017_default,"confirmation017 quoted";alter default privileges for role postgres in schema public grant execute on functions to confirmation017_default,"confirmation017 quoted"')
 const database=(await db.query('select current_database() name')).rows[0].name
 const extra=async()=>{const c=await connection(database);await c.query("set role service_role;select set_config('request.jwt.claim.role','service_role',false)");clients.push(c);return c}
 const c=await extra()
 const check=async(name,work)=>{let error;await t.test(name,async()=>{try{await work()}catch(e){error=e;throw e}});if(error)throw error}
 const rpc=async(name,values,client=c)=>{
  const args=values.map((_,i)=>'$'+(i+1)).join(',')
  return (await client.query(`select public.guest_confirmation_${name}_017(${args}) data`,values)).rows[0].data
 }
 const create=async(email='fixture@example.invalid',lines=[normalLine(f.normal.variant)],client=db)=>{
  const input=await requestV2(client,lines,{quote:{email},order:{contact:{name:'Fixture Customer',email,phone:'00000000000'}}})
  return {input,order:await orderV2(client,input)}
 }
 const row=async id=>(await db.query('select * from guest_order_confirmations where id=$1',[id])).rows[0]
 const ofOrder=async id=>(await db.query('select * from guest_order_confirmations where order_id=$1',[id])).rows[0]
 const lease=async(id,client=c)=>{
  // A leased batch is bounded; keep unrelated fixture intents leased to avoid starvation.
  for(let batch=0;batch<50;batch++){
   const result=await rpc('lease',[randomUUID(),10,requestId],client)
   const job=result.jobs.find(j=>j.id===id)
   if(job)return job
   if(!result.jobs.length)break
  }
  assert.fail('Intended fixture job must be due and leaseable within the bounded fixture inventory')
 }
 const prepare=async(job,material,client=c)=>rpc('prepare',[job.id,job.leaseId,job.leaseGeneration,material.payload,requestId],client)
 const register=async(job,client=c)=>rpc('register',[job.id,job.leaseId,job.leaseGeneration,requestId],client)
 const attempt=async(job,id=randomUUID(),client=c)=>rpc('attempt',[job.id,job.leaseId,job.leaseGeneration,id,requestId],client)
 const snapshot=async(job,id=null,client=c)=>rpc('snapshot',[job.id,job.leaseId,job.leaseGeneration,id,requestId],client)
 const result=async(job,kind,provider=null,after=0,client=c)=>rpc('result',[job.id,job.leaseId,job.leaseGeneration,job.attemptId,kind,provider,after,requestId],client)
 const recover=async(job,action,provider=null,actor=admin)=>rpc('recover',[job.id,actor,job.revision,action,provider,requestId])
 const cleanup=()=>rpc('purge',[50,requestId])
 const material=job=>{
  const token=randomBytes(32).toString('hex'),key=randomBytes(32),nonce=randomBytes(12)
  const tokenHash=digest('rf:guest-token:016:'+token)
  const aad=JSON.stringify([1,job.id,job.orderId,tokenHash,job.expiresAt,1])
  const body=JSON.stringify({to:'fixture@example.invalid',subject:'Order confirmation',text:'Fixture order proof: '+token})
  const cipher=createCipheriv('aes-256-gcm',key,nonce);cipher.setAAD(Buffer.from(aad))
  const ciphertext=Buffer.concat([cipher.update(body),cipher.final()]),tag=cipher.getAuthTag()
  return {token,key,aad,body,payload:{ciphertext:ciphertext.toString('base64'),nonce:nonce.toString('base64'),authTag:tag.toString('base64'),keyId:'fixture_key',encryptionVersion:1,tokenHash,requestDigest:digest(body)}}
 }
 const prepared=async()=>{const {order,input}=await create();const job=await lease((await ofOrder(order.id)).id),m=material(job);await prepare(job,m);return {order,input,job,m}}
 const registered=async()=>{const p=await prepared();p.job=await register(p.job);return p}
 const financial=async()=>{const state=await state014(db);delete state.audits;return state}
 const verify=async stage=>{
  const results=await db.query(await readFile(new URL('../../../docs/guest-confirmations-release017-'+stage+'.sql',import.meta.url),'utf8'))
  return results.find(r=>r.rows?.[0]?.guest_confirmation017_verification).rows[0].guest_confirmation017_verification
 }
 const pre=await verify('preflight'),beforeInstall=await financial()
 const raw=await source('017_encrypted_guest_confirmations.sql'),sql=process.env.RF_CONFIRM017_STYLE==='CRLF'?raw.replaceAll('\r\n','\n').replaceAll('\n','\r\n'):raw.replaceAll('\r\n','\n')
 await check('late installation failure rolls back every new object, trigger and original inventory',async()=>{
  await assert.rejects(db.query(sql.replace(/commit;\s*$/,()=>"do $$begin raise exception 'INSTALL017_INJECTED_FAILURE';end$$;commit;")),/INSTALL017_INJECTED_FAILURE/)
  await db.query('rollback');assert.deepEqual(await verify('preflight'),pre);assert.deepEqual(await financial(),beforeInstall)
 })
 await check('an unexpected outbox overload is reported by PRE and rejected before installation',async()=>{
  await db.query("create function public.guest_confirmation_lease_017(text) returns jsonb language sql as $$select '{}'::jsonb$$")
  const drift=await verify('preflight');assert.equal(drift.exact_definitions_match,false);assert.equal(drift.install_state,'PARTIAL_NO_GO')
  await assert.rejects(db.query(sql),/RF_CONFIRM017_ALREADY_PRESENT/);await db.query('rollback')
  await db.query('drop function public.guest_confirmation_lease_017(text)');assert.deepEqual(await verify('preflight'),pre)
 })
 await db.query(sql)
 await check('installation preserves all existing objects/data and nine Release 016 hashes; exact new-object contract passes',async()=>{
  const post=await verify('post')
  assert.equal(pre.install_state,'absent');assert.equal(post.install_state,'installed');assert.equal(post.exact_definitions_match,true)
  assert.equal(post.existing_object_fingerprint,pre.existing_object_fingerprint);assert.deepEqual(post.business_fingerprints,pre.business_fingerprints)
  assert(post.new_functions.every(x=>x.security_matches));assert.equal(post.new_functions.length,16);assert.equal(post.outbox_security.safe,true)
  assert.equal(post.new_name_count,16);assert(post.new_triggers.every(x=>x.matches))
  assert.deepEqual(await financial(),beforeInstall)
  await assert.rejects(db.query(sql),/RF_CONFIRM017_ALREADY_PRESENT/);await db.query('rollback')
 })
 await check('browser/custom/service roles cannot read or directly mutate outbox, call helpers or spoof RPC admission',async()=>{
  for(const role of ['anon','authenticated','service_role','confirmation017_default','"confirmation017 quoted"']){
   await c.query('set role '+role)
   for(const query of ['select * from guest_order_confirmations','update guest_order_confirmations set state=\'accepted\'','delete from guest_order_confirmations','truncate guest_order_confirmations'])await assert.rejects(c.query(query),{code:'42501'})
   await assert.rejects(c.query("select public.guest_confirmation_service_017('fixture_request')"),{code:'42501'})
   if(role!=='service_role')await assert.rejects(rpc('lease',[randomUUID(),1,requestId]),{code:'42501'})
  }
  await c.query("set role service_role;select set_config('request.jwt.claim.role','authenticated',false)")
  await assert.rejects(rpc('lease',[randomUUID(),1,requestId]),{code:'42501'})
  await c.query("select set_config('request.jwt.claim.role','service_role',false)")
  await assert.rejects(rpc('lease',[randomUUID(),11,requestId]),/OUTBOX_INVALID_REQUEST/)
  await assert.rejects(rpc('lease',[randomUUID(),1,'bad']),/OUTBOX_INVALID_REQUEST/)
 })
 let primary
 await check('committed guest checkout creates exactly one token-free audited intent and replay never duplicates stock/order/intent',async()=>{
  primary=await create();const j=await ofOrder(primary.order.id)
  assert.equal(primary.order.shippingFee,200);assert.equal(primary.order.total,3100)
  assert.equal(j.state,'intent');assert.equal(j.ciphertext,null);assert.equal(j.token_hash,null)
  assert.equal(j.provider_key,'order-confirmation/'+j.id+'/v1')
  const o=(await db.query('select created_at from orders where id=$1',[primary.order.id])).rows[0]
  assert.equal(+j.expires_at-+o.created_at,7*86400000)
  const before=await financial(),repeat=await orderV2(db,primary.input)
  assert.equal(repeat.id,primary.order.id);assert.deepEqual(await financial(),before)
  assert.equal((await db.query('select count(*)::int n from guest_order_confirmations where order_id=$1',[primary.order.id])).rows[0].n,1)
 })
 await check('intent audit failure aborts checkout atomically, preserving inventory, payments, attempts and orders',async()=>{
  const before=await financial(),jobs=(await db.query('select count(*)::int n from guest_order_confirmations')).rows[0].n
  await db.query("create function public.fixture017_audit_failure() returns trigger language plpgsql as $$begin raise exception 'FIXTURE017_AUDIT_FAILURE';end$$;create trigger fixture017_fail before insert on admin_audit_logs for each row when(new.action='guest_confirmation.intent') execute function public.fixture017_audit_failure()")
  try{await assert.rejects(create(),/FIXTURE017_AUDIT_FAILURE/)}finally{await db.query('drop trigger fixture017_fail on admin_audit_logs')}
  assert.deepEqual(await financial(),before);assert.equal((await db.query('select count(*)::int n from guest_order_confirmations')).rows[0].n,jobs)
 })
 await check('nullable/blank/ineligible-email order rows skip intent without weakening existing checkout email validation; registered checkout skips intent',async()=>{
  // The current checked V1 bridge already validates contact using V2. A blank
  // email is rejected there before order insertion, independently of this release.
  const req=v1Request(f.normal.variant);req.email=''
  const q=await quoteV1(db,req);await assert.rejects(placeV1(db,q,req),/V2_INVALID_REQUEST/)
  // Exercise the existing nullable-email order schema directly as the isolated
  // trusted fixture owner. No trigger/constraint is disabled or modified.
  for(const email of [null,'','not-an-email']){
   const id=randomUUID()
   await db.query("insert into orders(id,order_number,customer_name,customer_email,customer_phone,shipping_address,shipping_city,payment_method,v1_quote_fingerprint) values($1,$2,'Phone Fixture',$3,'00000000000','Fixture Address','Karachi','Cash on Delivery',$4)",[id,'FIXTURE-'+id,email,digest(id)])
   assert.equal(await ofOrder(id),undefined)
  }
  const input=await requestV2(db,[normalLine(f.normal.variant)])
  const quote=(await db.query('select public.quote_checkout_v2($1::jsonb,$2::uuid) data',[JSON.stringify({contractVersion:2,lines:input.lines,shipping:{city:'Karachi',province:'Sindh'},email:input.contact.email,couponCode:''}),customer])).rows[0].data
  input.quoteFingerprint=quote.quoteFingerprint
  const owned=await orderV2(db,input,customer);assert.equal(await ofOrder(owned.id),undefined)
 })
 await check('lease response loss is recoverable and independent workers cannot concurrently own one job',async()=>{
  const id=(await ofOrder(primary.order.id)).id,cap=randomUUID(),a=await extra(),b=await extra()
  const [left,right]=await Promise.all([rpc('lease',[cap,10,requestId],a),rpc('lease',[randomUUID(),10,requestId],b)])
  assert(left.jobs.some(j=>j.id===id)||right.jobs.some(j=>j.id===id))
  assert(!left.jobs.some(j=>right.jobs.some(k=>k.id===j.id)))
  const stable=await rpc('lease',[cap,10,requestId],a);assert.deepEqual(stable,left)
  primary.job=left.jobs.find(j=>j.id===id)??right.jobs.find(j=>j.id===id)
 })
 await check('overlapping retries of one batch ID cannot acquire extra jobs; committed replay returns the same bounded batch',async()=>{
  await create();const cap=randomUUID(),a=await extra(),b=await extra()
  await a.query('begin');const first=await rpc('lease',[cap,1,requestId],a);assert.equal(first.jobs.length,1)
  await assert.rejects(rpc('lease',[cap,1,requestId],b),{code:'55P03'})
  await a.query('commit');assert.deepEqual(await rpc('lease',[cap,1,requestId],b),first)
  assert.equal((await db.query('select count(*)::int n from guest_order_confirmations where lease_id=$1',[cap])).rows[0].n,1)
 })
 await check('encrypted preparation is durable/idempotent, contains no raw token in database/log DTO, and rejects replacement/malformed proof',async()=>{
  const job=primary.job,m=material(job);primary.m=m
  await assert.rejects(prepare(job,{payload:{...m.payload,email:'unsafe'}}),/OUTBOX_INVALID_PREPARATION/)
  await assert.rejects(prepare(job,{payload:{...m.payload,nonce:'bad'}}),/OUTBOX_INVALID_PREPARATION/)
  const first=await prepare(job,m),again=await prepare(job,m);assert.deepEqual(again,first)
  await assert.rejects(prepare(job,material(job)),/OUTBOX_PROOF_IMMUTABLE/)
  const stored=await row(job.id);assert.equal(stored.token_hash,m.payload.tokenHash)
  assert(!JSON.stringify(first).includes(m.token));assert(!JSON.stringify(stored).includes(m.token))
  const recovered=await snapshot(job),d=createDecipheriv('aes-256-gcm',m.key,Buffer.from(recovered.material.nonce,'base64'))
  d.setAAD(Buffer.from(m.aad));d.setAuthTag(Buffer.from(recovered.material.authTag,'base64'))
  assert.equal(Buffer.concat([d.update(Buffer.from(recovered.material.ciphertext,'base64')),d.final()]).toString(),m.body)
 })
 await check('prepare and registration in the same transaction are rejected; rollback leaves no proof or claim',async()=>{
  const {order}=await create(),job=await lease((await ofOrder(order.id)).id),m=material(job)
  await c.query('begin');await prepare(job,m)
  await assert.rejects(register(job),/OUTBOX_PREPARATION_NOT_COMMITTED/);await c.query('rollback')
  assert.equal((await row(job.id)).state,'intent');assert.equal((await db.query('select count(*)::int n from guest_order_claims where order_id=$1',[order.id])).rows[0].n,0)
 })
 await check('registration uses unchanged Release 016 atomically; outbox audit failure rolls issuance and issuance audit back',async()=>{
  const p=await prepared(),before=await row(p.job.id)
  await db.query("create trigger fixture017_fail before insert on admin_audit_logs for each row when(new.action='guest_confirmation.registered') execute function public.fixture017_audit_failure()")
  try{await assert.rejects(register(p.job),/FIXTURE017_AUDIT_FAILURE/)}finally{await db.query('drop trigger fixture017_fail on admin_audit_logs')}
  assert.deepEqual(await row(p.job.id),before);assert.equal((await db.query('select count(*)::int n from guest_order_claims where order_id=$1',[p.order.id])).rows[0].n,0)
  const saved=await register(p.job);assert.deepEqual(await register(p.job),saved)
  const claim=(await db.query('select * from guest_order_claims where order_id=$1',[p.order.id])).rows[0]
  assert.equal(claim.claim_token_hash,p.m.payload.tokenHash);assert.equal(+claim.expires_at,+before.expires_at)
 })
 await check('lost registered response survives connection loss and stale prepared worker cannot replace proof after lease takeover',async()=>{
  const p=await prepared(),a=await extra(),saved=await register(p.job,a)
  await a.end();clients.splice(clients.indexOf(a),1)
  assert.equal((await row(p.job.id)).state,'registered')
  // Only the trusted fixture owner positions lease expiry; application writes are denied above.
  await db.query('update guest_order_confirmations set lease_until=clock_timestamp()-interval \'1 second\',revision=revision+1 where id=$1',[p.job.id])
  const next=await lease(p.job.id)
  assert(BigInt(next.leaseGeneration)>BigInt(p.job.leaseGeneration))
  await assert.rejects(snapshot(p.job),/OUTBOX_STALE_LEASE/);await assert.rejects(register(p.job),/OUTBOX_STALE_LEASE/)
  assert.equal((await snapshot(next)).material.tokenHash,p.m.payload.tokenHash);assert.equal(saved.id,next.id)
 })
 await check('concurrent registration serializes to one claim and one issuance audit without new proof',async()=>{
  const p=await prepared(),a=await extra(),b=await extra()
  const [left,right]=await Promise.all([register(p.job,a),register(p.job,b)])
  assert.deepEqual(left,right)
  assert.equal((await db.query('select count(*)::int n from guest_order_claims where order_id=$1',[p.order.id])).rows[0].n,1)
  assert.equal((await db.query("select count(*)::int n from admin_audit_logs where action='guest_order_claim.issued' and metadata->>'orderId'=$1",[p.order.id])).rows[0].n,1)
 })
 await check('concurrent preparation retains exactly one encrypted candidate; committed preparation survives a disconnected worker',async()=>{
  const {order}=await create(),job=await lease((await ofOrder(order.id)).id),a=await extra(),b=await extra(),left=material(job),right=material(job)
  const responses=await Promise.allSettled([prepare(job,left,a),prepare(job,right,b)])
  assert.equal(responses.filter(x=>x.status==='fulfilled').length,1)
  assert.match(responses.find(x=>x.status==='rejected').reason.message,/OUTBOX_PROOF_IMMUTABLE/)
  const stored=await row(job.id),winner=responses[0].status==='fulfilled'?left:right
  assert.equal(stored.token_hash,winner.payload.tokenHash)
  await a.end();clients.splice(clients.indexOf(a),1)
  const saved=await register(job,b);assert.equal(saved.state,'registered')
  assert.equal((await snapshot(job)).material.ciphertext,winner.payload.ciphertext)
 })
 await check('a real order-lock wait rechecks lease expiry before registration and makes no partial claim',async()=>{
  const p=await prepared(),a=await extra(),b=await extra()
  await db.query('update guest_order_confirmations set lease_until=clock_timestamp()+interval \'250 milliseconds\',revision=revision+1 where id=$1',[p.job.id])
  await a.query('begin');await a.query('select id from orders where id=$1 for update',[p.order.id])
  const pending=register(p.job,b).then(value=>({value}),error=>({error}))
  await db.query('select pg_sleep(0.35)');await a.query('commit')
  const blocked=await pending;assert.match(blocked.error?.message??'',/OUTBOX_STALE_LEASE/)
  assert.equal((await db.query('select count(*)::int n from guest_order_claims where order_id=$1',[p.order.id])).rows[0].n,0)
 })
 await check('dispatch requires a prior committed attempt; lost begin response reuses authorization without consuming a second attempt',async()=>{
  const p=await registered(),id=randomUUID()
  await c.query('begin');const started=await attempt(p.job,id)
  await assert.rejects(snapshot(started,id),/OUTBOX_ATTEMPT_NOT_COMMITTED/);await c.query('rollback')
  assert.equal((await row(p.job.id)).attempt_count,0)
  const first=await attempt(p.job,id),same=await attempt(p.job,id)
  assert.equal(first.created,true);assert.equal(same.created,false);assert.equal(same.attemptCount,1)
  const ready=await snapshot(first,id);assert.equal(ready.purpose,'dispatch');assert.equal(ready.material.tokenHash,p.m.payload.tokenHash)
  await assert.rejects(snapshot(first,randomUUID()),/OUTBOX_ATTEMPT_NOT_COMMITTED/)
 })
 await check('acceptance and credential purge are atomic; audit failure preserves the same recoverable sending attempt',async()=>{
  const p=await registered(),started=await attempt(p.job),provider=randomUUID(),before=await row(p.job.id)
  await db.query("create trigger fixture017_fail before insert on admin_audit_logs for each row when(new.action='guest_confirmation.result') execute function public.fixture017_audit_failure()")
  try{await assert.rejects(result(started,'accepted',provider),/FIXTURE017_AUDIT_FAILURE/)}finally{await db.query('drop trigger fixture017_fail on admin_audit_logs')}
  assert.deepEqual(await row(p.job.id),before)
  const accepted=await result(started,'accepted',provider),saved=await row(p.job.id)
  assert.equal(accepted.state,'accepted');assert.equal(saved.ciphertext,null);assert.equal(saved.nonce,null);assert.equal(saved.auth_tag,null)
  assert.equal(saved.provider_message_id,provider);assert.deepEqual(await result(started,'accepted',provider),accepted)
  await assert.rejects(result(started,'accepted',randomUUID()),/OUTBOX_STALE_LEASE/)
 })
 await check('transient and permanent results preserve the immutable token, original deadline and order financial/inventory state',async()=>{
  const p=await registered(),before=await financial(),started=await attempt(p.job)
  const retry=await result(started,'uncertain',null,90),saved=await row(p.job.id)
  assert.equal(retry.state,'retry');assert.equal(saved.token_hash,p.m.payload.tokenHash);assert(saved.ciphertext)
  assert.equal(+saved.first_attempt_at,+new Date(started.firstAttemptAt));assert.deepEqual(await financial(),before)
  await assert.rejects(recover(retry,'resume'),/OUTBOX_RECOVERY_NOT_ALLOWED/)
  const q=await registered(),sending=await attempt(q.job),review=await result(sending,'permanent')
  assert.equal(review.state,'review');assert.equal((await row(q.job.id)).ciphertext.toString('hex'),Buffer.from(q.m.payload.ciphertext,'base64').toString('hex'))
  const resumed=await recover(review,'resume');assert.equal(resumed.state,'retry');assert.equal(resumed.attemptCount,1)
 })
 await check('Owner recovery is authorized/revision guarded, never exposes proof and records manual acceptance/abandonment atomically',async()=>{
  const p=await registered(),sending=await attempt(p.job),review=await result(sending,'permanent')
  await assert.rejects(recover(review,'inspect',null,other),{code:'42501'})
  await assert.rejects(recover({...review,revision:'0'},'inspect'),/OUTBOX_STALE/)
  const inspect=await recover(review,'inspect');assert(!JSON.stringify(inspect).includes(p.m.token));assert(!('material' in inspect))
  const accepted=await recover(review,'confirm_accepted',randomUUID());assert.equal(accepted.state,'accepted');assert.equal((await row(p.job.id)).ciphertext,null)
  const audit=(await db.query("select admin_id,request_id,metadata from admin_audit_logs where action='guest_confirmation.recovery_confirm_accepted' and resource_id=$1",[p.job.id])).rows
  assert.equal(audit.length,1);assert.equal(audit[0].admin_id,admin);assert.equal(audit[0].request_id,requestId);assert.equal(audit[0].metadata.contractVersion,17)
  const q=await registered(),rev=(await row(q.job.id)).revision
  await assert.rejects(recover({...q.job,revision:String(rev)},'abandon'),/OUTBOX_LEASE_ACTIVE/)
  await db.query('update guest_order_confirmations set lease_until=clock_timestamp()-interval \'1 second\',revision=revision+1 where id=$1',[q.job.id])
  const before=await row(q.job.id),current={...q.job,revision:before.revision}
  await db.query("create trigger fixture017_fail before insert on admin_audit_logs for each row when(new.action='guest_confirmation.recovery_abandon') execute function public.fixture017_audit_failure()")
  try{await assert.rejects(recover(current,'abandon'),/FIXTURE017_AUDIT_FAILURE/)}finally{await db.query('drop trigger fixture017_fail on admin_audit_logs')}
  assert.deepEqual(await row(q.job.id),before)
  const abandoned=await recover(current,'abandon')
  assert.equal(abandoned.state,'abandoned');assert.equal((await row(q.job.id)).ciphertext,null)
 })
 await check('proof identity, original expiry and consumed Release 016 evidence cannot be edited or deleted',async()=>{
  const p=await prepared()
  for(const change of ["token_hash=repeat('a',64)","expires_at=expires_at+interval '1 day'","ciphertext=decode(repeat('ab',40),'hex')","prepared_xid=pg_current_xact_id()"])
   await assert.rejects(db.query('update guest_order_confirmations set '+change+',revision=revision+1 where id=$1',[p.job.id]),/OUTBOX_(PROOF|IDENTITY)_IMMUTABLE/)
  await assert.rejects(db.query('delete from guest_order_confirmations where id=$1',[p.job.id]),/OUTBOX_EVIDENCE_IMMUTABLE/)
  await assert.rejects(db.query('truncate guest_order_confirmations'),/OUTBOX_EVIDENCE_IMMUTABLE/)
 })

 // Time-bound cases use ONLY a fixture clock inside these newly created local
 // function definitions. Restore byte-exact definitions immediately afterward.
 // Production SQL has no clock override/GUC and always uses clock_timestamp().
 const withClock=async work=>{
  const defs=(await db.query("select pg_get_functiondef(oid) definition from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_confirmation_%_017' and prosrc like '%clock_timestamp()%' order by oid")).rows
  await db.query("create function public.fixture017_clock() returns timestamptz language sql volatile as $$select clock_timestamp()+coalesce(nullif(current_setting('rf_fixture017.offset',true),''),'0')::double precision*interval '1 second'$$")
  for(const d of defs)await db.query(d.definition.replaceAll('clock_timestamp()','public.fixture017_clock()'))
  const offset=async seconds=>{await c.query("select set_config('rf_fixture017.offset',$1,false)",[String(seconds)]);await db.query("select set_config('rf_fixture017.offset',$1,false)",[String(seconds)])}
  try{await work(offset)}finally{await offset(0);for(const d of defs)await db.query(d.definition);await db.query('drop function public.fixture017_clock()')}
 }
 await check('retry schedule enforces eight durable attempts and the unchanged first-attempt/expiry boundary across crashes',async()=>withClock(async offset=>{
  const p=await registered(),deadlines=[0,60,300,1800,7200,21600,43200,79200]
  let job=p.job,first,originalExpiry=job.expiresAt
  for(let n=0;n<8;n++){
   await offset(deadlines[n]+1)
   if(n){job=await lease(job.id)}
   const started=await attempt(job);assert.equal(started.attemptCount,n+1);first??=started.firstAttemptAt;assert.equal(started.firstAttemptAt,first)
   const response=await result(started,'uncertain');assert.equal(response.state,n===7?'review':'retry');job=response
  }
  await assert.rejects(recover(job,'resume'),/OUTBOX_RECOVERY_NOT_ALLOWED/)
  assert.equal((await row(job.id)).attempt_count,8);assert.equal((await row(job.id)).expires_at.toISOString(),new Date(originalExpiry).toISOString())
 }))
 await check('crash after committed dispatch attempt spends a slot; takeover keeps the provider key and rejects stale results',async()=>withClock(async offset=>{
  const p=await registered(),first=await attempt(p.job),before=await row(p.job.id)
  await offset(121);const takeover=await lease(p.job.id)
  await assert.rejects(result(first,'accepted',randomUUID()),/OUTBOX_STALE_LEASE/)
  await assert.rejects(snapshot(first,first.attemptId),/OUTBOX_STALE_LEASE/)
  const second=await attempt(takeover);assert.equal(second.attemptCount,2)
  assert.equal(second.firstAttemptAt,first.firstAttemptAt);assert.equal(second.providerKey,first.providerKey)
  assert.equal((await snapshot(second,second.attemptId)).material.ciphertext,p.m.payload.ciphertext)
  assert.equal((await row(second.id)).token_hash,before.token_hash)
  const retry=await result(second,'uncertain',null,82800);assert.equal(retry.state,'review')
 }))
 await check('23-hour provider window cannot renew; expired/used/revoked proof is purged without touching business state',async()=>withClock(async offset=>{
  const p=await registered(),sending=await attempt(p.job);await result(sending,'uncertain')
  await offset(23*3600+1);await cleanup();let saved=await row(p.job.id);assert.equal(saved.state,'review')
  await assert.rejects(recover({...sending,revision:saved.revision},'resume'),/OUTBOX_RECOVERY_NOT_ALLOWED/)
  await offset(7*86400+1);await cleanup();saved=await row(p.job.id);assert.equal(saved.state,'expired');assert.equal(saved.ciphertext,null)
 }))
 await check('claim consumption purges encrypted recovery copy; financial snapshots and customer history/fulfillment stay valid',async()=>{
  const p=await registered(),before=await financial()
  const claim=(await c.query('select public.claim_guest_order_016($1,$2,$3) data',[p.m.payload.tokenHash,customer,requestId])).rows[0].data
  assert.equal(claim.claimed,true);await cleanup();assert.equal((await row(p.job.id)).state,'suppressed');assert.equal((await row(p.job.id)).ciphertext,null)
  const after=await financial()
  const ignoreOwned=s=>({...s,orders:s.orders.map(o=>{const copy={...o};if(o.id===p.order.id)for(const k of ['customer_id','revision','updated_at'])delete copy[k];return copy}),history:null})
  assert.deepEqual(ignoreOwned(after),ignoreOwned(before))
  const service=new CustomerOrdersService(client014(db),{logger:{warn(){}}})
  assert.equal((await service.detail(p.order.id,customer)).id,p.order.id);await assert.rejects(service.detail(p.order.id,other),{code:'ORDER_NOT_FOUND'})
  await db.query('select public.fulfillment_v2_snapshot_014($1)',[p.order.id])
  await mutate014(f,p.order.id,'cancel',{reason:'Fixture frozen restoration after secure claim'})
 })
 await check('revoked proof purges without rotating credentials or changing order/claim history',async()=>{
  const p=await registered(),before=await financial()
  await db.query('update guest_order_claims set revoked_at=clock_timestamp() where order_id=$1',[p.order.id])
  const claim=(await db.query('select * from guest_order_claims where order_id=$1',[p.order.id])).rows[0]
  await cleanup();assert.equal((await row(p.job.id)).state,'suppressed');assert.equal((await row(p.job.id)).ciphertext,null)
  assert.deepEqual((await db.query('select * from guest_order_claims where order_id=$1',[p.order.id])).rows[0],claim)
  assert.deepEqual(await financial(),before)
 })
 await check('five-type mixed checkout, fixed/configurable parents, V1 replay and cancellation preserve existing commerce contracts',async()=>{
  f.attar={product:randomUUID(),variant:randomUUID()}
  await db.query("insert into products(id,name,slug,sku,price,bottle_size,category_name,scent_family,main_image_url,status,active) values($1,'Fixture Attar',$2,$3,2100,'12 ml','Attars','Woody','/fixture.webp','Published',true)",[f.attar.product,randomUUID(),randomUUID()])
  await db.query("insert into product_variants(id,product_id,option_value,sku,regular_price,stock_quantity) values($1,$2,'12 ml',$3,2100,100)",[f.attar.variant,f.attar.product,randomUUID()])
  f.second=await testerFixture(db,admin,{stockQuantity:100})
  const one=f.tester.tester.variant_id,two=f.second.tester.variant_id
  const packPatch=()=>{const value=productPatch();delete value.price;return value}
  f.fixed=await savePack(db,admin,null,packPatch(),{mode:'fixed',fixedRegularPrice:800,components:[{testerVariantId:one,quantityPerPack:2,displayOrder:0},{testerVariantId:two,quantityPerPack:1,displayOrder:1}]})
  f.configurable=await savePack(db,admin,null,packPatch(),{mode:'configurable',allowedVariants:[{testerVariantId:one,active:true,displayOrder:0}]})
  await db.query('update product_variants set stock_quantity=100 where id=$1',[one])
  const ids=[f.normal.variant,f.attar.variant,one,two],stocks=async()=>(await db.query('select id,stock_quantity from product_variants where id=any($1::uuid[]) order by id',[ids])).rows
  const before=await stocks(),mixed=await create(undefined,[normalLine(f.normal.variant),normalLine(f.attar.variant),normalLine(one),fixedLine(f),configuredLine(f,[{variantId:one,quantityPerPack:2}])])
  assert.equal(mixed.order.lines.length,5);assert.equal(mixed.order.shippingFee,0);assert.equal((await ofOrder(mixed.order.id)).state,'intent')
  assert.equal((await orderV2(db,mixed.input)).id,mixed.order.id)
  await mutate014(f,mixed.order.id,'cancel',{reason:'Fixture five-type frozen cancellation'})
  assert.deepEqual(await stocks(),before)
  const req=v1Request(f.normal.variant),q=await quoteV1(db,req),v1=await placeV1(db,q,req)
  assert.equal((await placeV1(db,q,req)).id,v1.id);assert((await ofOrder(v1.id)))
 })
 await check('bank-transfer confirmation intent leaves payment verification and manual paid-cancellation gates intact',async()=>{
  const input=await requestV2(db,[normalLine(f.normal.variant)],{order:{paymentMethod:'Bank Transfer'}}),order=await orderV2(db,input)
  assert.equal((await ofOrder(order.id)).state,'intent');assert.equal(order.paymentStatus,'Pending')
  await mutate014(f,order.id,'status',{status:'Confirmed',reason:''})
  await assert.rejects(mutate014(f,order.id,'status',{status:'Processing',reason:''}),/PAYMENT_INCONSISTENT/)
  assert.equal((await db.query('select payment_status::text s from orders where id=$1',[order.id])).rows[0].s,'Pending')
  await mutate014(f,order.id,'payment',{reference:'FIXTURE-BANK-017',reason:'Verified fixture receipt'})
  await assert.rejects(mutate014(f,order.id,'cancel',{reason:'Paid fixture cancellation'}),/PAID_CANCELLATION_BLOCKED/)
  await mutate014(f,order.id,'status',{status:'Processing',reason:''})
 })
 await check('final approved function hashes/security remain intact and no plaintext proof enters audits',async()=>{
  const post=await verify('post');assert.equal(post.exact_definitions_match,true);assert(post.new_functions.every(x=>x.security_matches))
  const audit=(await db.query("select metadata from admin_audit_logs where action like 'guest_confirmation.%'")).rows
  assert(!JSON.stringify(audit).includes(primary.m.token))
  for(const a of audit)for(const forbidden of ['ciphertext','tokenHash','requestDigest','nonce','authTag','email'])assert(!Object.keys(a.metadata).includes(forbidden))
 })
})
