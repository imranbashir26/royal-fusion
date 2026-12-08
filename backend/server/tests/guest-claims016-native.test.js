import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {randomUUID,randomBytes,createHash} from 'node:crypto'
import {checkedFixture,installCheckedV1} from './support/checkedV1Database.js'
import {connection} from './support/release005NativeFixture.js'
import {apply009,waitBlocked,quoteV1,placeV1,v1Request} from './support/scheduledSalesDatabase.js'
import {normalLine,fixedLine,configuredLine,requestV2,orderV2} from './support/checkoutV2Database.js'
import {productPatch,savePack,testerFixture} from './support/testerCatalogDatabase.js'
import {mutate014,state014} from './support/fulfillmentV2Database.js'
import {CustomerOrdersService} from '../services/customerOrdersService.js'
import {client014} from './support/fulfillmentV2Database.js'
import {productionClaimEvidence,restoreProductionPredecessors,lineStyle} from './support/guestClaim016ProductionEvidence.js'

const source=name=>readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8')
test('Release 016 guest claiming against the owned current PostgreSQL 17 checkout schema; stop on critical failure',async t=>{
 const clients=[],cleanup=[]
 t.after(async()=>{for(const c of clients)await c.end();for(const fn of cleanup)await fn()})
 const f=await checkedFixture({after:fn=>cleanup.push(fn)},{historical:true}),{db}=f
 await db.query("insert into shipping_methods(code,name,base_fee,free_shipping_threshold) values('checked-fixture','Fixture',200,5000);insert into site_settings(id,payments) values('site','[{\"name\":\"Cash on Delivery\",\"active\":true},{\"name\":\"Bank Transfer\",\"active\":true}]') on conflict(id) do update set payments=excluded.payments")
 // Create an actual historical order before installing the V2/checked fences.
 const legacyKey='checkout:'+randomUUID(),legacyArgs=[legacyKey,JSON.stringify([{variantId:f.normal.variant,quantity:1}]),JSON.stringify({name:'Legacy Fixture',email:'fixture@example.invalid',phone:'00000000000'}),JSON.stringify({address:'Legacy fixture address',city:'Karachi',province:'Sindh',notes:''}),'Cash on Delivery']
 const legacyOrder=(await db.query('select public.create_order_transaction($1,$2::jsonb,$3::jsonb,$4::jsonb,$5,null,null,null) data',legacyArgs)).rows[0].data
 await installCheckedV1(db,{pre013:true})
 const check=async(name,fn)=>{let failure;await t.test(name,async()=>{try{await fn()}catch(e){failure=e;throw e}});if(failure)throw failure}
 await apply009(db)
 for(const file of ['010_coupon_sale_comparison.sql','011_configurable_tester_minimum.sql','013_fragrance_finder_preferences.sql',
 '014_revision_aware_settings_writer.sql','015_guarded_seo_writer.sql'])await db.query(await source(file))
 // This fixture's auth schema stub lacks the real Supabase verification column.
 // Represent it locally; Release 016 requires it and never alters auth.users.
 await db.query('alter table auth.users add column email_confirmed_at timestamptz')
 await db.query('create role fixture_guest016_default;alter default privileges for role postgres in schema public grant execute on functions to fixture_guest016_default')
 await db.query("update product_variants set stock_quantity=1000;update shipping_methods set base_fee=200,free_shipping_threshold=5000")
 const customers=[randomUUID(),randomUUID(),randomUUID(),randomUUID()]
 for(let i=0;i<customers.length;i++){
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)',[customers[i],['fixture@example.invalid','other@example.invalid','wrong@example.invalid','unverified@example.invalid'][i],i===3?null:new Date()])
 }
 const [a,b,wrong,unverified]=customers
 const hash=()=>createHash('sha256').update('rf:guest-token:016:'+randomBytes(32).toString('hex')).digest('hex')
 const rpc=async(c,name,values)=>{
  const signature=name==='issue_guest_order_claim_016'?'$1::uuid,$2,$3':'$1,$2::uuid,$3'
  return (await c.query(`select public.${name}(${signature}) data`,values)).rows[0].data
 }
 const service=async c=>{await c.query("set role service_role;select set_config('request.jwt.claim.role','service_role',false)");return c}
 const database=(await db.query('select current_database() name')).rows[0].name
 const extra=async()=>{const c=await connection(database);c.nativePid=c.processID;clients.push(c);return service(c)}
 const c=await extra()
 const issue=(id,token=hash(),client=c)=>rpc(client,'issue_guest_order_claim_016',[id,token,'issue_fixture_016']).then(value=>({token,...value}))
 const claim=(token,customer=a,client=c)=>rpc(client,'claim_guest_order_016',[token,customer,'claim_fixture_016'])
 const create=async(lines=[normalLine(f.normal.variant)],customer=null,email='fixture@example.invalid')=>{
  const input=await requestV2(db,lines,{quote:{email},order:{contact:{name:'Fixture Customer',email,phone:'00000000000'}}})
  // Registered quote has a distinct canonical customer identity.
  if(customer){const q=(await db.query('select public.quote_checkout_v2($1::jsonb,$2::uuid) data',[JSON.stringify({contractVersion:2,lines,shipping:{city:'Karachi',province:'Sindh'},email:input.contact.email,couponCode:''}),customer])).rows[0].data;input.quoteFingerprint=q.quoteFingerprint}
  return {input,order:await orderV2(db,input,customer)}
 }
 const state=async()=>({business:await state014(db),claims:(await db.query('select coalesce(jsonb_agg(to_jsonb(c) order by id),\'[]\') data from guest_order_claims c')).rows[0].data})
 const unchanged=async(fn,pattern)=>{const before=await state();await assert.rejects(fn,pattern);assert.deepEqual(await state(),before)}
 const frozen=async id=>{
  const s=await state014(db)
  return {...s,orders:s.orders.map(o=>{const copy={...o};if(o.id===id)for(const key of ['customer_id','revision','updated_at'])delete copy[key];return copy}),history:null,audits:null}
 }
 const catalog=async()=> (await db.query(`select jsonb_build_object('tables',(
  select jsonb_agg(jsonb_build_array(c.relname,c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity,
   (select jsonb_agg(jsonb_build_array(a.attname,a.atttypid,a.attnotnull,a.attacl) order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
   (select jsonb_agg(pg_get_constraintdef(k.oid) order by k.conname) from pg_constraint k where k.conrelid=c.oid),
   (select jsonb_agg(pg_get_indexdef(i.indexrelid) order by i.indexrelid) from pg_index i where i.indrelid=c.oid),
   (select jsonb_agg(to_jsonb(p) order by p.polname) from pg_policy p where p.polrelid=c.oid),
   (select jsonb_agg(jsonb_build_array(pg_get_triggerdef(g.oid),g.tgenabled) order by g.tgname) from pg_trigger g where g.tgrelid=c.oid and g.tgname not in ('guest_order_claims_evidence_016','guest_order_claims_no_truncate_016'))) order by c.relname)
   from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'),
  'functions',(select jsonb_agg(jsonb_build_array(p.oid::regprocedure::text,p.proowner,p.proacl,p.proconfig,p.prosecdef,
   case when p.proname in ('checkout_snapshot_write_guard_013','guard_v1_confirmation_007','fulfillment_v2_snapshot_014','create_order_transaction','apply_admin_order_action_v2_014_internal') then null else p.prosrc end) order by p.oid)
   from pg_proc p where p.pronamespace='public'::regnamespace and p.proname not in ('guest_order_original_customer_016','guest_order_claim_evidence_guard_016','issue_guest_order_claim_016','claim_guest_order_016')),
  'defaults',(select jsonb_agg(to_jsonb(d) order by d.oid) from pg_default_acl d)) data`)).rows[0].data
 if(process.env.RF_GUESTCLAIM016_PRODUCTION_PRE)await restoreProductionPredecessors(db,await productionClaimEvidence(process.env.RF_GUESTCLAIM016_PRODUCTION_PRE))
 const migration=lineStyle(await source('016_atomic_guest_order_claims.sql'),process.env.RF_GUESTCLAIM016_INPUT_STYLE??'LF'),original=await catalog(),initialState=await state()
 const verify=async name=>{const results=await db.query(await readFile(new URL('../../../docs/guest-order-claims-release016-'+name+'.sql',import.meta.url),'utf8'));return results.find(r=>r.rows?.[0]?.guest_claim016_verification).rows[0].guest_claim016_verification}
 const pre=await verify('preflight')
 await check('failed installation rolls every new object and compatibility replacement back',async()=>{
  const fail=migration.replace(/commit;\s*$/,()=>"do $$ begin raise exception 'INJECTED_INSTALL_FAILURE'; end $$;commit;")
  await assert.rejects(db.query(fail),/INJECTED_INSTALL_FAILURE/);await db.query('rollback')
  assert.deepEqual(await catalog(),original);assert.deepEqual(await state(),initialState)
  assert.equal((await db.query("select count(*)::int n from pg_proc where proname='claim_guest_order_016'")).rows[0].n,0)
 })
 await db.query(migration)
 await check('migration preserves all table/column ACLs, RLS, indexes, old trigger and unrelated function definitions, defaults and data',async()=>{
  assert.deepEqual(await catalog(),original);assert.deepEqual(await state(),initialState)
  const post=await verify('post');assert.equal(pre.install_state,'not_installed');assert.equal(post.install_state,'all_four_functions_present')
  assert.equal(pre.exact_definitions_match,true);assert.equal(post.exact_definitions_match,true)
  assert.equal(post.new_function_name_count,4);assert.equal(post.new_triggers.length,2)
  assert(post.functions.filter(fn=>fn.new_security_matches!==null).every(fn=>fn.new_security_matches))
  assert.deepEqual(post.data_fingerprints,pre.data_fingerprints);assert.equal(post.existing_object_fingerprint,pre.existing_object_fingerprint)
  assert(post.data_fingerprints.every(value=>value.complete));assert.equal(post.verified_contact_prerequisite,true)
  await assert.rejects(db.query(migration),/RF_CLAIM016_ALREADY_INSTALLED/);await db.query('rollback')
 })
 await check('new RPCs are postgres-owned, empty search_path and service-role-only; private evidence helpers are not callable',async()=>{
  const rows=(await db.query("select oid,proname,proowner::regrole::text owner,proconfig,prosecdef from pg_proc where proname in ('issue_guest_order_claim_016','claim_guest_order_016','guest_order_original_customer_016','guest_order_claim_evidence_guard_016')")).rows
  assert.equal(rows.length,4)
  for(const row of rows){assert.equal(row.owner,'postgres');assert.equal(row.proconfig[0],'search_path=""');const publicRpc=['issue_guest_order_claim_016','claim_guest_order_016'].includes(row.proname);assert.equal(row.prosecdef,publicRpc)
   for(const role of ['anon','authenticated','service_role','fixture_guest016_default'])assert.equal((await db.query('select has_function_privilege($1,$2,\'EXECUTE\') ok',[role,row.oid])).rows[0].ok,role==='service_role'&&publicRpc)
   assert.equal((await db.query("select count(*)::int n from aclexplode((select proacl from pg_proc where oid=$1)) where grantee=0",[row.oid])).rows[0].n,0)
  }
  for(const role of ['anon','authenticated']){await c.query('set role '+role);await unchanged(()=>claim(hash()),{code:'42501'});await service(c)}
  await c.query("select set_config('request.jwt.claim.role','authenticated',false)");await unchanged(()=>claim(hash()),{code:'42501'});await service(c)
 })
 let success
 await check('authorized verified customer claims once; ownership/history/audit commit while all frozen financial and stock data remain identical',async()=>{
  const {order,input}=await create();const issued=await issue(order.id),before=await frozen(order.id)
  assert.equal(issued.issued,true);assert.equal((await issue(order.id,issued.token)).issued,false)
  const result=await claim(issued.token);assert.equal(result.orderId,order.id);assert.equal(result.claimed,true);assert.equal(result.contractVersion,16)
  assert.deepEqual(await frozen(order.id),before)
  const saved=(await db.query('select customer_id,revision from orders where id=$1',[order.id])).rows[0];assert.equal(saved.customer_id,a);assert.equal(saved.revision,'1')
  const history=(await db.query("select * from order_status_history where order_id=$1 and note='Guest order associated with verified customer account.'",[order.id])).rows
  assert.equal(history.length,1);assert.equal(history[0].from_status,history[0].to_status);assert.equal(history[0].changed_by,a);assert.equal(history[0].is_customer_visible,true)
  assert.equal((await db.query('select audit_metadata from guest_order_claims where order_id=$1',[order.id])).rows[0].audit_metadata.historyId,history[0].id)
  const audit=(await db.query("select * from admin_audit_logs where action='guest_order_claim.completed' and resource_id=$1",[order.id])).rows
  assert.equal(audit.length,1);assert.equal(audit[0].admin_id,a);assert.equal(audit[0].request_id,'claim_fixture_016');assert.deepEqual(audit[0].metadata.changedKeys,['customer_id']);assert.equal(audit[0].metadata.beforeRevision,'0');assert.equal(audit[0].metadata.afterRevision,'1')
  assert.equal(JSON.stringify(audit).includes(issued.token),false)
  const orders=new CustomerOrdersService(client014(db),{logger:{warn(){}}});assert.equal((await orders.detail(order.id,a)).id,order.id)
  assert.ok((await orders.list(a,{})).items.some(row=>row.id===order.id));await assert.rejects(orders.detail(order.id,b),{code:'ORDER_NOT_FOUND'})
  success={order,input,issued}
 })
 await check('unauthorized, unverified, missing/invalid/tampered token and already-associated order failures have zero effects',async()=>{
  const {order}=await create(),issued=await issue(order.id)
  for(const customer of [wrong,unverified,randomUUID(),null,f.admin])await unchanged(()=>claim(issued.token,customer),/CLAIM_INVALID/)
  for(const token of [null,'',hash(),'f'.repeat(63),'g'.repeat(64),issued.token.slice(0,63)+(issued.token.endsWith('0')?'1':'0')])await unchanged(()=>claim(token),/CLAIM_INVALID/)
  const owned=await create(undefined,b);await unchanged(()=>issue(owned.order.id),/CLAIM_INVALID/)
  // Existing V1 confirmation guards must reject a direct ownership bypass too.
  const v1=await placeV1(db,await quoteV1(db,v1Request(f.normal.variant)),v1Request(f.normal.variant));const prior=await issue(v1.id)
  await unchanged(()=>db.query('update orders set customer_id=$1 where id=$2',[b,v1.id]),/V1_CONFIRMATION_IMMUTABLE/)
  await unchanged(()=>claim(success.issued.token),/CLAIM_ALREADY_USED/)
  await unchanged(()=>claim(success.issued.token,b),/CLAIM_INVALID/)
 })
 await check('even matching contact plus a valid token requires confirmed email and an active customer profile',async()=>{
  const unconfirmed=await create(undefined,null,'unverified@example.invalid'),proof=await issue(unconfirmed.order.id)
  await unchanged(()=>claim(proof.token,unverified),/CLAIM_INVALID/)
  await db.query('update auth.users set email_confirmed_at=clock_timestamp() where id=$1',[unverified]);assert.equal((await claim(proof.token,unverified)).claimed,true)
  const inactive=await create(undefined,null,'wrong@example.invalid'),otherProof=await issue(inactive.order.id)
  await db.query("update profiles set status='Inactive' where id=$1",[wrong]);await unchanged(()=>claim(otherProof.token,wrong),/CLAIM_INVALID/)
  await db.query("update profiles set status='Active' where id=$1",[wrong]);assert.equal((await claim(otherProof.token,wrong)).claimed,true)
 })
 await check('expired/revoked/extended/binding-tampered claims fail safely without ownership changes',async()=>{
  for(const [patch,error] of [["created_at=clock_timestamp()-interval '2 days',expires_at=clock_timestamp()-interval '1 day'",/CLAIM_EXPIRED/],
   ['revoked_at=clock_timestamp()',/CLAIM_INVALID/],["expires_at=clock_timestamp()+interval '8 days'",/CLAIM_INVALID/]]){
   const {order}=await create(),issued=await issue(order.id);await db.query('update guest_order_claims set '+patch+' where order_id=$1',[order.id]);await unchanged(()=>claim(issued.token),error)
  }
  const {order}=await create();await issue(order.id)
  await unchanged(()=>db.query("update guest_order_claims set contact_binding_hash=repeat('a',64) where order_id=$1",[order.id]),/RF_CLAIM_IDENTITY_IMMUTABLE/)
 })
 await check('service role cannot fabricate consumption; consumed evidence cannot be edited/deleted/truncated or transfer ownership',async()=>{
  const {order}=await create(),issued=await issue(order.id)
  await unchanged(()=>c.query('update guest_order_claims set used_at=clock_timestamp(),linked_customer_id=$1 where order_id=$2',[a,order.id]),/CLAIM_CONSUMPTION_REQUIRES_RPC/)
  await unchanged(()=>c.query('insert into guest_order_claims(order_id,claim_token_hash,contact_binding_hash,created_at,expires_at,used_at,linked_customer_id) values($1,$2,$2,clock_timestamp(),clock_timestamp()+interval \'1 day\',clock_timestamp(),$3)',[order.id,hash(),a]),/CLAIM_CONSUMPTION_REQUIRES_RPC/)
  const id=success.order.id
  for(const client of [c,db]){
   await unchanged(()=>client.query('delete from guest_order_claims where order_id=$1',[id]),/CLAIM_EVIDENCE_IMMUTABLE/)
   await unchanged(()=>client.query('update guest_order_claims set audit_metadata=\'{}\' where order_id=$1',[id]),/CLAIM_EVIDENCE_IMMUTABLE/)
   await unchanged(()=>client.query('truncate guest_order_claims'),/CLAIM_EVIDENCE_IMMUTABLE/)
   await unchanged(()=>client.query('update orders set customer_id=$1 where id=$2',[b,id]),client===c?{code:'42501'}:/V2_SNAPSHOT_IMMUTABLE/)
  }
  await unchanged(()=>db.query("update orders set canonical_request=jsonb_set(canonical_request,'{2}',to_jsonb($1::uuid)) where id=$2",[a,id]),/V2_SNAPSHOT_IMMUTABLE/)
 })
 await check('late mandatory audit and history failures roll ownership, claim consumption, automatic audit and revision back',async()=>{
  for(const target of ['audit','history']){
   const {order}=await create(),issued=await issue(order.id)
   await db.query(`create function public.fixture_claim_failure() returns trigger language plpgsql as $$begin raise exception 'INJECTED_${target.toUpperCase()}_FAILURE';end$$;
    create trigger fixture_claim_failure before insert on public.${target==='audit'?'admin_audit_logs':'order_status_history'} for each row
    ${target==='audit'?"when(new.action='guest_order_claim.completed')":"when(new.note='Guest order associated with verified customer account.')"} execute function public.fixture_claim_failure()`)
   try{await unchanged(()=>claim(issued.token),new RegExp('INJECTED_'+target.toUpperCase()+'_FAILURE'))}
   finally{await db.query(`drop trigger fixture_claim_failure on public.${target==='audit'?'admin_audit_logs':'order_status_history'};drop function public.fixture_claim_failure()`)}
   assert.equal((await claim(issued.token)).claimed,true)
  }
 })
 await check('different verified accounts serialize: only the account proving the original contact can own the order',async()=>{
  const {order}=await create(),issued=await issue(order.id),holder=await extra(),loser=await extra();let pending
  try{
   await holder.query('begin');await claim(issued.token,a,holder)
   pending=claim(issued.token,b,loser).then(value=>({value}),error=>({error}))
   await waitBlocked(db,loser,holder);await holder.query('commit');const result=await pending;assert.match(result.error?.message??'',/CLAIM_INVALID/)
   assert.equal((await db.query('select customer_id from orders where id=$1',[order.id])).rows[0].customer_id,a)
   assert.equal((await db.query("select count(*)::int n from admin_audit_logs where resource_id=$1 and action='guest_order_claim.completed'",[order.id])).rows[0].n,1)
  }finally{await holder.query('rollback');if(pending)await pending}
 })
 await check('expiry is rechecked after a real order-lock wait, not at transaction start',async()=>{
  const {order}=await create(),issued=await issue(order.id),holder=await extra(),waiter=await extra();let pending
  const end=(await db.query("update guest_order_claims set expires_at=clock_timestamp()+interval '300 milliseconds' where order_id=$1 returning expires_at",[order.id])).rows[0].expires_at
  try{
   await holder.query('begin');await holder.query('select id from orders where id=$1 for update',[order.id]);pending=claim(issued.token,a,waiter).then(value=>({value}),error=>({error}))
   await waitBlocked(db,waiter,holder)
   while(!(await db.query('select clock_timestamp()>$1::timestamptz elapsed',[end])).rows[0].elapsed)await new Promise(r=>setTimeout(r,10))
   await holder.query('commit');assert.match((await pending).error?.message??'',/CLAIM_EXPIRED/)
   assert.equal((await db.query('select customer_id from orders where id=$1',[order.id])).rows[0].customer_id,null)
  }finally{await holder.query('rollback');if(pending)await pending}
 })
 await check('concurrent same-token replay consumes once; stale Admin cancellation cannot undo a fresh claim',async()=>{
  const {order}=await create(),issued=await issue(order.id),holder=await extra(),duplicate=await extra(),admin=await extra();let pending,stale
  try{
   await holder.query('begin');await claim(issued.token,a,holder)
   pending=claim(issued.token,a,duplicate).then(value=>({value}),error=>({error}))
   await waitBlocked(db,duplicate,holder)
   stale=mutate014({db:admin,admin:f.admin},order.id,'cancel',{reason:'Concurrent stale cancellation'},{revision:'0'}).then(value=>({value}),error=>({error}))
   // PostgreSQL queues the second waiter behind the first tuple-lock waiter.
   await waitBlocked(db,admin,duplicate);await holder.query('commit')
   assert.match((await pending).error?.message??'',/CLAIM_ALREADY_USED/);assert.match((await stale).error?.message??'',/ORDER_STALE/)
   assert.equal((await db.query('select revision from orders where id=$1',[order.id])).rows[0].revision,'1')
   await mutate014(f,order.id,'cancel',{reason:'Explicitly refreshed claimed order'})
   assert.equal((await db.query("select count(*)::int n from inventory_movements where reference_id=$1 and reason='Order cancelled'",[order.id])).rows[0].n,1)
  }finally{await holder.query('rollback');if(pending)await pending;if(stale)await stale}
 })
 await check('issuance audit failure and conflicting token registration do not create partial claims or reset evidence',async()=>{
  const {order}=await create()
  await db.query("create function public.fixture_issue_failure() returns trigger language plpgsql as $$begin raise exception 'INJECTED_ISSUE_FAILURE';end$$;create trigger fixture_issue_failure before insert on admin_audit_logs for each row when(new.action='guest_order_claim.issued') execute function public.fixture_issue_failure()")
  try{await unchanged(()=>issue(order.id),/INJECTED_ISSUE_FAILURE/)}finally{await db.query('drop trigger fixture_issue_failure on admin_audit_logs;drop function public.fixture_issue_failure()')}
  await issue(order.id);await unchanged(()=>issue(order.id),/CLAIM_ALREADY_EXISTS/)
 })
 await check('V1 durable exact guest replay survives claiming; changing checkout identity remains a conflict; cancellation still works',async()=>{
  const request=v1Request(f.normal.variant),q=await quoteV1(db,request),order=await placeV1(db,q,request),issued=await issue(order.id)
  await claim(issued.token);const before=await state();assert.equal((await placeV1(db,q,request)).id,order.id);assert.deepEqual(await state(),before)
  await unchanged(()=>c.query('select create_order_transaction_v1_checked($1,$2::jsonb,$3::jsonb,$4::jsonb,$5,null,null,$6,$7)',[
   'checkout:'+q.idempotencyKey,JSON.stringify(request.items),JSON.stringify({name:'Fixture',email:request.email,phone:'00000000000'}),JSON.stringify({address:'Fixture address',...request.shipping,notes:''}),'Cash on Delivery',a,q.quoteFingerprint]),/V2_IDEMPOTENCY_CONFLICT/)
  await mutate014(f,order.id,'cancel',{reason:'Frozen V1 claimed fixture restoration'})
 })
 await check('grandfathered V1 order without an issued attempt retains its exact guest replay after claiming',async()=>{
  const order=legacyOrder,args=legacyArgs,key=legacyKey
  assert.equal((await db.query('select v1_quote_fingerprint from orders where id=$1',[order.id])).rows[0].v1_quote_fingerprint,null)
  assert.equal((await db.query('select count(*)::int n from checkout_v1_attempts where token=$1',[key])).rows[0].n,0)
  const issued=await issue(order.id);await claim(issued.token);const before=await state()
  assert.equal((await c.query('select public.create_order_transaction_v1_checked($1,$2::jsonb,$3::jsonb,$4::jsonb,$5,null,null,null,null) data',args)).rows[0].data.id,order.id)
  assert.deepEqual(await state(),before)
 })
 await check('claimed Bank Transfer retains Pending payment; verification gates Processing and paid cancellation remains manual',async()=>{
  const input=await requestV2(db,[normalLine(f.normal.variant)],{order:{paymentMethod:'Bank Transfer'}}),order=await orderV2(db,input),issued=await issue(order.id),before=await frozen(order.id)
  await claim(issued.token);assert.deepEqual(await frozen(order.id),before)
  assert.equal((await db.query('select payment_status from orders where id=$1',[order.id])).rows[0].payment_status,'Pending')
  await mutate014(f,order.id,'status',{status:'Confirmed',reason:''})
  await unchanged(()=>mutate014(f,order.id,'status',{status:'Processing',reason:''}),/PAYMENT_INCONSISTENT/)
  await mutate014(f,order.id,'payment',{reference:'FIXTURE-BANK-016',reason:'Verified fixture receipt'})
  await unchanged(()=>mutate014(f,order.id,'cancel',{reason:'Paid fixture'}),/PAID_CANCELLATION_BLOCKED/)
  await mutate014(f,order.id,'status',{status:'Processing',reason:''})
 })
 await check('claiming an already-cancelled V2 order preserves cancellation replay; forged extra cancellation history still fails',async()=>{
  const {order}=await create(),issued=await issue(order.id)
  await mutate014(f,order.id,'cancel',{reason:'Cancel before claim'})
  await claim(issued.token);const before=await frozen(order.id)
  const repeated=await mutate014(f,order.id,'cancel',{reason:'Explicit cancellation replay'})
  assert.equal(repeated.changed,false);assert.deepEqual(await frozen(order.id),before)
  assert.equal((await db.query("select count(*)::int n from inventory_movements where reference_id=$1 and reason='Order cancelled'",[order.id])).rows[0].n,1)
  // Owner-only corruption fixture: a matching note alone must not bypass the ledger.
  await db.query("insert into order_status_history(order_id,from_status,to_status,note,changed_by,is_customer_visible) values($1,'Cancelled','Cancelled','Guest order associated with verified customer account.',$2,true)",[order.id,a])
  await unchanged(()=>mutate014(f,order.id,'cancel',{reason:'Reject forged history'}),/ORDER_LEDGER_INCONSISTENT/)
 })
 await check('V2 fixed/configurable mixed snapshots, replay, fulfilled actions and frozen cancellation remain compatible after claim',async()=>{
  const tester=await testerFixture(db,f.admin,{stockQuantity:100});const patch=productPatch();delete patch.price
  f.fixed=await savePack(db,f.admin,null,patch,{mode:'fixed',fixedRegularPrice:800,components:[{testerVariantId:tester.tester.variant_id,quantityPerPack:2,displayOrder:0}]})
  const patch2=productPatch();delete patch2.price;f.configurable=await savePack(db,f.admin,null,patch2,{mode:'configurable',allowedVariants:[{testerVariantId:tester.tester.variant_id,active:true,displayOrder:0}]})
  const lines=[normalLine(f.normal.variant),normalLine(tester.tester.variant_id),fixedLine(f),configuredLine(f,[{variantId:tester.tester.variant_id,quantityPerPack:2}])]
  const {order,input}=await create(lines),issued=await issue(order.id),frozenBefore=await frozen(order.id);await claim(issued.token)
  assert.deepEqual(await frozen(order.id),frozenBefore);const before=await state();assert.equal((await orderV2(db,input)).id,order.id);assert.deepEqual(await state(),before)
  await unchanged(()=>orderV2(db,input,a),/V2_IDEMPOTENCY_CONFLICT/)
  await db.query('select fulfillment_v2_snapshot_014($1)',[order.id])
  await mutate014(f,order.id,'cancel',{reason:'Frozen claimed pack restoration'})
  assert.equal((await db.query("select count(*)::int n from inventory_movements where reference_id=$1 and reason='Order cancelled'",[order.id])).rows[0].n,2)
  const ready=await create(),readyClaim=await issue(ready.order.id);await claim(readyClaim.token)
  await mutate014(f,ready.order.id,'status',{status:'Confirmed',reason:''});await mutate014(f,ready.order.id,'status',{status:'Processing',reason:''})
  await mutate014(f,ready.order.id,'fulfillment',{courier:'Fixture',trackingNumber:'FIXTURE-016',reason:''})
  await mutate014(f,ready.order.id,'status',{status:'Shipped',courier:'Fixture',trackingNumber:'FIXTURE-016',reason:''})
  await mutate014(f,ready.order.id,'status',{status:'Delivered',reason:''});await mutate014(f,ready.order.id,'payment',{reference:'FIXTURE-COD-016',reason:'Fixture verified receipt'})
 })
})
