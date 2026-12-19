import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { checkedFixture } from './support/checkedV1Database.js'
import { apply009, quoteV1, v1Request } from './support/scheduledSalesDatabase.js'
import { requestV2, normalLine, fixedLine, configuredLine, clientV2 } from './support/checkoutV2Database.js'
import { OrdersV2Service } from '../services/ordersV2Service.js'
import { OrdersV1Service } from '../services/ordersV1Service.js'
import { savePack, productPatch } from './support/testerCatalogDatabase.js'
import { connection } from './support/release005NativeFixture.js'
import { WhatsAppWorker } from '../../../whatsapp-service/src/worker.js'
import { formatOrder } from '../../../whatsapp-service/src/format.js'
import { createAuthStore } from '../../../whatsapp-service/src/auth-store.js'

const source = async name => (await readFile(new URL('../../supabase/release-migrations/' + name, import.meta.url), 'utf8')).replaceAll('\r\n','\n')
const requestId = 'wa019_native_fixture'
test('Release 019 native full-schema transactional and gateway boundaries', async t => {
  const f = await checkedFixture(t), { db, admin } = f
  await apply009(db)
  for (const file of ['010_coupon_sale_comparison.sql','011_configurable_tester_minimum.sql','013_fragrance_finder_preferences.sql','014_revision_aware_settings_writer.sql','015_guarded_seo_writer.sql']) await db.query(await source(file))
  await db.query('alter table auth.users add column email_confirmed_at timestamptz')
  for (const file of ['016_atomic_guest_order_claims.sql','017_encrypted_guest_confirmations.sql','018_fragrance_requests.sql']) await db.query(await source(file))
  const oldFunctions = async () => (await db.query("select oid::regprocedure::text signature,md5(replace(prosrc,E'\\r\\n',E'\\n')) body,proacl::text acl from pg_proc where pronamespace='public'::regnamespace and proname not like 'whatsapp_%_019' order by oid")).rows
  const before = await oldFunctions()
  const diagnostic = async file => {
    const sql = await readFile(new URL('../../../docs/' + file,import.meta.url),'utf8')
    const results = await db.query(sql)
    return results.find(r=>r.rows?.[0]?.whatsapp019_verification)?.rows[0].whatsapp019_verification
  }
  const pre = await diagnostic('whatsapp-release019-pre.sql')
  await db.query(await source('019_whatsapp_order_confirmations.sql'))
  await t.test('installed function bodies/ACLs unchanged; restrictive new ACL/RLS and default pause', async () => {
    assert.deepEqual(await oldFunctions(), before)
    const post = await diagnostic('whatsapp-release019-post.sql')
    for(const key of ['functions','tables','policies','triggers','defaultAcls'])assert.deepEqual(post[key],pre[key],key+' preservation')
    assert.equal(pre.newObjectsAbsent,true);assert.equal(post.newFunctions.length,6);assert.equal(post.newTables.length,4)
    assert.equal((await db.query('select enabled from whatsapp_control')).rows[0].enabled, false)
    for (const table of ['whatsapp_control','whatsapp_checkout_consents','whatsapp_notifications']) {
      assert.equal((await db.query('select relrowsecurity from pg_class where oid=$1::regclass', ['public.' + table])).rows[0].relrowsecurity, true)
      for (const role of ['anon','authenticated','service_role']) assert.equal((await db.query("select has_table_privilege($1,$2,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') ok", [role,'public.' + table])).rows[0].ok, false)
    }
    assert.equal((await db.query("select has_schema_privilege('service_role','whatsapp_private','USAGE') ok")).rows[0].ok, false)
  })
  await db.query('update product_variants set stock_quantity=1000')
  const customer = randomUUID()
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,clock_timestamp())', [customer,'fixture@example.invalid'])
  const checkout = async (input, who = null, version = 2, client = db) => (await client.query('select public.whatsapp_checkout_019($1,$2::jsonb,$3::uuid,$4) r', [version,JSON.stringify(input),who,requestId])).rows[0].r
  const input = async (consent = true) => ({ ...await requestV2(db,[normalLine(f.normal.variant)]), whatsappConsent: consent })
  const jobs = async () => (await db.query('select * from public.whatsapp_notifications order by created_at,id')).rows
  const find = async id => (await db.query('select * from public.whatsapp_notifications where id=$1',[id])).rows[0]
  const clearPending = async () => { await db.query("update public.whatsapp_notifications set state='failed',retry_eligible=false where state='pending'") }
  const rpc = client => async (action,id=null,attempt=null,payload={}) => (await client.query('select public.whatsapp_worker_019($1,$2::uuid,$3::uuid,$4::jsonb,$5) r',[action,id,attempt,JSON.stringify(payload),requestId])).rows[0].r
  const adminCall = async (action,{actor=admin,id=null,revision=null,payload={}}={}) => (await db.query('select public.whatsapp_admin_019($1,$2::uuid,$3::uuid,$4::bigint,$5::jsonb,$6) r',[action,actor,id,revision,JSON.stringify(payload),requestId])).rows[0].r
  const enable = () => db.query('update public.whatsapp_control set enabled=true')
  let guestOrder
  await t.test('actual backend V1/V2 services use the atomic wrapper for explicit consent',async()=>{
    const read=clientV2(db),calls=[]
    const client={...read,rpc:async(name,args)=>{
      calls.push(name)
      if(name!=='whatsapp_checkout_019')return read.rpc(name,args)
      try{return {data:await checkout(args.p_request,args.p_customer_id,args.p_version),error:null}}catch(e){return {data:null,error:{code:e.code,message:e.message}}}
    }}
    const quiet={warn(){}}
    const v2=new OrdersV2Service(client,{environment:'test',allowNonProductionOrders:true,logger:quiet})
    const r=await v2.create(await input(true),customer,requestId)
    assert.equal((await db.query('select count(*)::int n from whatsapp_notifications where order_id=$1',[r.id])).rows[0].n,1)
    const qreq=v1Request(f.normal.variant),q=await quoteV1(db,qreq)
    const req={idempotencyKey:q.idempotencyKey,items:qreq.items,contact:{name:'Fixture',email:qreq.email,phone:'00000000000'},shipping:{address:'Fixture address',...qreq.shipping,notes:''},paymentMethod:'Cash on Delivery',couponCode:'',quoteFingerprint:q.quoteFingerprint,whatsappConsent:false}
    const result=await new OrdersV1Service(client,{logger:quiet}).create(req,null,requestId)
    assert.equal((await db.query('select consent from whatsapp_checkout_consents where order_id=$1',[result.id])).rows[0].consent,false)
    assert.deepEqual(calls,['whatsapp_checkout_019','whatsapp_checkout_019'])
  })
  for (const who of [null,customer]) for (const consent of [false,true]) await t.test(`${who ? 'registered' : 'guest'} order with consent=${consent}; replay creates one intent`, async () => {
    const req = await input(consent), order = await checkout(req,who)
    assert.equal((await checkout(req,who)).id,order.id)
    assert.equal((await db.query('select count(*)::int n from whatsapp_notifications where order_id=$1',[order.id])).rows[0].n,consent ? 1 : 0)
    assert.equal((await db.query('select consent from whatsapp_checkout_consents where order_id=$1',[order.id])).rows[0].consent,consent)
    assert.equal((await db.query('select count(*)::int n from guest_order_confirmations where order_id=$1',[order.id])).rows[0].n,who ? 0 : 1)
    await assert.rejects(checkout({...req,whatsappConsent:!consent},who),/V2_IDEMPOTENCY_CONFLICT/)
    await assert.rejects(checkout({...req,contact:{...req.contact,name:'Other fixture'}},who),/V2_IDEMPOTENCY_CONFLICT/)
    if (!who && consent) guestOrder = order
  })
  await t.test('V1 standard checkout consent and no-consent preserve receipt and email intent', async () => {
    for (const consent of [true,false]) {
      const qreq = v1Request(f.normal.variant), q = await quoteV1(db,qreq)
      const req = { idempotencyKey:q.idempotencyKey,items:qreq.items,contact:{name:'Fixture',email:qreq.email,phone:'00000000000'},shipping:{address:'Fixture address',...qreq.shipping,notes:''},paymentMethod:'Cash on Delivery',couponCode:'',quoteFingerprint:q.quoteFingerprint,whatsappConsent:consent }
      const order = await checkout(req,null,1)
      assert.equal((await checkout(req,null,1)).id,order.id)
      await assert.rejects(checkout({...req,whatsappConsent:!consent},null,1),/V2_IDEMPOTENCY_CONFLICT/)
    }
  })
  await t.test('mandatory outbox or audit failure rolls back order, stock, payment and email intent atomically', async () => {
    const inventory = async () => (await db.query("select (select count(*) from orders)::int orders,(select count(*) from payments)::int payments,(select count(*) from guest_order_confirmations)::int emails,(select count(*) from whatsapp_notifications)::int wa,(select sum(stock_quantity) from product_variants)::text stock")).rows[0]
    for (const target of ['whatsapp_notifications','admin_audit_logs']) {
      const req = await input(), counts = await inventory()
      await db.query(`create function public.wa019_fixture_fail() returns trigger language plpgsql as $$begin raise exception 'FIXTURE_ATOMIC_ROLLBACK';end$$; create trigger wa019_fixture_fail before insert on public.${target} for each row execute function public.wa019_fixture_fail()`)
      try { await assert.rejects(checkout(req),/FIXTURE_ATOMIC_ROLLBACK/); assert.deepEqual(await inventory(),counts) }
      finally { await db.query(`drop trigger wa019_fixture_fail on public.${target};drop function public.wa019_fixture_fail()` ) }
    }
  })
  const database = (await db.query('select current_database() n')).rows[0].n
  await t.test('identical concurrent checkouts and competing workers serialize on durable identities', async () => {
    const other = await connection(database)
    try {
      const req = await input(), pair = await Promise.all([checkout(req),checkout(req,null,2,other)])
      assert.equal(pair[0].id,pair[1].id)
      assert.equal((await db.query('select count(*)::int n from whatsapp_notifications where order_id=$1',[pair[0].id])).rows[0].n,1)
      await enable()
      const [a,b] = await Promise.all([rpc(db)('claim',null,randomUUID()),rpc(other)('claim',null,randomUUID())])
      assert(a && b); assert.notEqual(a.id,b.id)
      await db.query("update whatsapp_notifications set lease_until=clock_timestamp()-interval '1 second' where state='sending'")
      await rpc(db)('claim',null,randomUUID())
      assert.equal((await find(a.id)).state,'uncertain');assert.equal((await find(b.id)).state,'uncertain')
    } finally { await other.end() }
  })
  await t.test('standard/tester/fixed/configurable snapshots format authoritative totals, sizes and components', async () => {
    const patch = productPatch(); delete patch.price
    f.fixed = await savePack(db,admin,null,patch,{mode:'fixed',fixedRegularPrice:450,components:[{testerVariantId:f.tester.tester.variant_id,quantityPerPack:2,displayOrder:0}]})
    const p = productPatch(); delete p.price
    f.configurable = await savePack(db,admin,null,p,{mode:'configurable',allowedVariants:[{testerVariantId:f.tester.tester.variant_id,active:true,displayOrder:0}]})
    const req = { ...await requestV2(db,[normalLine(f.normal.variant),normalLine(f.tester.tester.variant_id),fixedLine(f),configuredLine(f)],{order:{contact:{name:'Fixture Customer',email:'fixture@example.invalid',phone:'+1 (202) 555-0100'}}}),whatsappConsent:true }
    const order = await checkout(req), j = (await jobs()).find(j=>j.order_id===order.id), formatted = formatOrder(j.snapshot)
    assert(formatted.text.includes(`PKR ${order.total.toFixed(2)}`));assert(formatted.text.includes('Included:'));assert(formatted.text.includes('50 ml'));assert(formatted.text.includes('5 ml'));assert(!formatted.text.includes('claim'))
    assert.equal(formatted.recipient,'12025550100');assert.equal(j.snapshot.items.length,4)
    assert.equal(j.snapshot.order.id,order.id)
  })
  const validInput = async () => { const req = await input(); req.contact.phone = '+1 202 555 0100'; return req }
  const transport = (overrides={}) => ({ ready:()=>true,resolve:async()=>true,assertOwnership:async()=>{},messageKey:p=>({id:'FIXTURE_'+randomUUID(),jid:p+'@s.whatsapp.net'}),send:async(p,_text,id)=>({key:{id,remoteJid:p+'@s.whatsapp.net',fromMe:true}}),...overrides })
  await t.test('offline gateway does not affect saved checkout; eligible recovery keeps identity/content and bounds attempts', async () => {
    await clearPending();await checkout(await validInput());const job=(await jobs()).at(-1)
    await new WhatsAppWorker({rpc:rpc(db),transport:transport({ready:()=>false}),enabled:true}).cycle()
    let row=await find(job.id);assert.equal(row.state,'failed');assert.equal(row.retry_eligible,true)
    await assert.rejects(adminCall('retry',{id:row.id,revision:row.revision}),/WA019_RETRY_NOT_ALLOWED/)
    await db.query("update whatsapp_notifications set next_attempt_at=clock_timestamp()-interval '1 second' where id=$1",[row.id])
    await adminCall('retry',{id:row.id,revision:row.revision})
    await new WhatsAppWorker({rpc:rpc(db),transport:transport(),enabled:true}).cycle()
    row=await find(job.id);assert.equal(row.state,'sent');assert.equal(row.attempt_count,2);assert.equal(row.order_id,job.order_id)
    assert.equal((await db.query('select status from orders where id=$1',[job.order_id])).rows[0].status,'Pending')
  })
  await t.test('timeout after sending and worker restart never resend; matching delivery evidence alone advances state', async () => {
    await clearPending();await checkout(await validInput());const job=(await jobs()).at(-1);let sends=0
    await new WhatsAppWorker({rpc:rpc(db),transport:transport({send:async()=>{sends++;throw Error('PRIVATE_TIMEOUT')}}),enabled:true}).cycle()
    let row=await find(job.id);assert.equal(row.state,'uncertain');assert.equal(row.retry_eligible,false)
    await new WhatsAppWorker({rpc:rpc(db),transport:transport({send:async()=>{sends++}}),enabled:true}).cycle();assert.equal(sends,1)
    await assert.rejects(adminCall('retry',{id:row.id,revision:row.revision}),/WA019_RETRY_NOT_ALLOWED/)
    await rpc(db)('receipt',null,null,{id:'unmatched',jid:row.provider_jid,fromMe:true,evidence:'delivery'});assert.equal((await find(job.id)).state,'uncertain')
    await rpc(db)('receipt',null,null,{id:row.provider_id,jid:row.provider_jid,fromMe:false,evidence:'delivery'});assert.equal((await find(job.id)).state,'uncertain')
    await rpc(db)('receipt',null,null,{id:row.provider_id,jid:row.provider_jid,fromMe:true,evidence:'delivery'});assert.equal((await find(job.id)).state,'delivered')
  })
  await t.test('crash at begin and expired attempts remain uncertain without another provider call', async () => {
    await clearPending();await checkout(await validInput());const job=(await jobs()).at(-1);let sends=0
    const real=rpc(db), lost=async(...args)=>{const result=await real(...args);if(args[0]==='begin')throw Error('LOST_RESPONSE');return result}
    await new WhatsAppWorker({rpc:lost,transport:transport({send:async()=>{sends++}}),enabled:true}).cycle()
    assert.equal((await find(job.id)).state,'uncertain');assert.equal(sends,0)
    await new WhatsAppWorker({rpc:real,transport:transport({send:async()=>{sends++}}),enabled:true}).cycle();assert.equal(sends,0)
  })
  await t.test('pre-send retry exhaustion stops at four; saved body cannot be changed', async () => {
    await clearPending();await checkout(await validInput());const job=(await jobs()).at(-1)
    const worker=new WhatsAppWorker({rpc:rpc(db),transport:transport({resolve:async()=>{throw Error('offline')}}),enabled:true})
    for(let i=1;i<=4;i++){
      await worker.cycle();const row=await find(job.id);assert.equal(row.attempt_count,i);assert.equal(row.state,'failed');assert.equal(row.retry_eligible,i<4)
      if(i<4){await db.query("update whatsapp_notifications set next_attempt_at=clock_timestamp()-interval '1 second' where id=$1",[row.id]);await adminCall('retry',{id:row.id,revision:row.revision})}
    }
    assert.equal((await find(job.id)).text_body,formatOrder(job.snapshot).text)
  })
  await t.test('database Owner admission, immutable audit evidence and real paginated counts', async () => {
    await assert.rejects(adminCall('history',{actor:customer,payload:{page:1}}),/WA019_PERMISSION_DENIED/)
    const history=await adminCall('history',{payload:{page:1}})
    assert.equal(history.total,(await jobs()).length);assert.equal(history.messages.length,Math.min(20,history.total))
    assert.equal(Object.values(history.counts).reduce((n,v)=>n+v,0),history.total)
    assert(!JSON.stringify(history).includes('snapshot'));assert(!JSON.stringify(history).includes('text_body'))
    assert((await db.query("select count(*)::int n from admin_audit_logs where action like 'whatsapp.%'")).rows[0].n>0)
    assert((await jobs()).some(j=>j.order_id===guestOrder.id))
  })
  await t.test('encrypted PostgreSQL auth survives store restart; concurrent gateway session is denied', async () => {
    // Dedicated fixture connections only; same advisory lock used by production store.
    await db.query('create role wa019_auth_fixture;grant usage on schema whatsapp_private to wa019_auth_fixture;grant select,insert,update,delete on whatsapp_private.auth_state to wa019_auth_fixture;create policy wa019_auth_fixture on whatsapp_private.auth_state to wa019_auth_fixture using(true) with check(true)')
    const a=await connection(database),b=await connection(database);let fatal=0
    try {
      await a.query('set role wa019_auth_fixture');await b.query('set role wa019_auth_fixture')
      await assert.rejects(a.query('select id from public.orders limit 1'),e=>e.code==='42501')
      const key=Buffer.alloc(32,19),store=await createAuthStore(a,key,()=>fatal++)
      store.state.creds.registered=true;await store.saveCreds();await store.state.keys.set({session:{fixture:Buffer.from('private-fixture')}})
      assert(!JSON.stringify((await db.query('select * from whatsapp_private.auth_state')).rows).includes('private-fixture'))
      await assert.rejects(createAuthStore(b,key,()=>fatal++),/SESSION_ALREADY_OWNED/)
      await store.close()
      const restored=await createAuthStore(b,key,()=>fatal++)
      assert.equal(restored.state.creds.registered,true);assert.deepEqual((await restored.state.keys.get('session',['fixture'])).fixture,Buffer.from('private-fixture'))
      await restored.clear();await restored.close()
    } finally { await a.end().catch(()=>{});await b.end().catch(()=>{}) }
  })
})
