import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import pg from 'pg'

const input=process.env.RF_SEO015_FIXTURE_INPUT
test('Release 015 owned native PostgreSQL contracts', {skip:!input},async t=>{
  const config=JSON.parse(await readFile(input,'utf8'))
  assert.match(config.cluster,/rf-seo015-disposable-/)
  assert.equal(await readFile(config.cluster+'/seo015-owned-marker','utf8'),config.marker)
  const pool=new pg.Pool({host:'127.0.0.1',port:config.port,database:'postgres',user:'postgres',password:'',ssl:false,
    options:'',max:6,connectionTimeoutMillis:5000})
  const check=async(name,run)=>{let failure;await t.test(name,async()=>{try{await run()}catch(error){failure=error;throw error}});if(failure)throw failure}
  const owner=await pool.connect(),origin='https://royalfusion.vercel.app'
  const actor='11111111-1111-4111-8111-111111111111',outsider='22222222-2222-4222-8222-222222222222'
  const paths={home:'/',shop:'/shop',collections:'/collections',attars:'/attars',about:'/about',contact:'/contact'}
  const source=async p=>readFile(new URL(p,import.meta.url),'utf8')
  const initial=await source('../../supabase/migrations/001_initial_schema.sql')
  const foundation=await source('../../supabase/migrations/002_launch_schema_foundation.sql')
  const retirement=await source('../../supabase/release-migrations/003_single_admin_retirement.sql')
  const expansion=await source('../../supabase/release-migrations/001_single_admin_expansion.sql')
  const migration=await source('../../supabase/release-migrations/015_guarded_seo_writer.sql')
  const verification=await source('../../../docs/seo-settings-release015-readonly-verification.sql')
  const verify=async()=>{const results=await owner.query(verification);return results.find(r=>r.rows?.[0]?.seo_release015_verification).rows[0].seo_release015_verification}
  const table=(text,name)=>{const match=text.match(new RegExp(`create table(?: if not exists)? public\\.${name} \\([\\s\\S]*?\\n\\);`,'i'));assert(match);return match[0]}
  const routine=(text,name,wrapped=false)=>{const re=wrapped?new RegExp(`execute \\$ddl\\$(create or replace function public\\.${name}\\([\\s\\S]*?)\\$ddl\\$`,'i')
    :new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\n\\$\\$;`,'i');const match=text.match(re);assert(match);return wrapped?match[1]:match[0]}
  const permission=async(client,role='service_role',claim=role)=>{await client.query(`set role ${role}`);await client.query("select set_config('request.jwt.claim.role',$1,false)",[claim])}
  const client=async()=>{const c=await pool.connect();await permission(c);return c}
  const snapshot=(c=owner,id=actor,canonical=origin)=>c.query('select public.seo_snapshot_015($1,$2) data',[id,canonical]).then(r=>r.rows[0].data)
  const page=async(c,key)=>(await snapshot(c)).pages.find(p=>p.pageKey===key)
  const save=(c,key,patch,revision,id=actor,request='req_fixture',canonical=origin)=>c.query(
    'select public.update_seo_page_015($1,$2::jsonb,$3::jsonb,$4,$5,$6) data',[key,JSON.stringify(patch),JSON.stringify(revision),id,request,canonical]).then(r=>r.rows[0].data)
  const state=async()=> (await owner.query(`select jsonb_build_object('seo',(select coalesce(jsonb_agg(to_jsonb(s) order by id),'[]') from public.seo_settings s),
    'audit',(select coalesce(jsonb_agg(to_jsonb(a) order by id),'[]') from public.admin_audit_logs a)) data`)).rows[0].data
  const catalog=async()=> (await owner.query(`select jsonb_build_object(
    'tables',(select jsonb_agg(jsonb_build_array(c.relname,c.relowner,c.relrowsecurity,c.relforcerowsecurity,c.relacl,
      (select jsonb_agg(to_jsonb(a) order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0),
      (select jsonb_agg(to_jsonb(p) order by p.polname) from pg_policy p where p.polrelid=c.oid),
      (select jsonb_agg(pg_get_constraintdef(k.oid) order by k.conname) from pg_constraint k where k.conrelid=c.oid),
      (select jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready) order by i.indexrelid) from pg_index i where i.indrelid=c.oid),
      (select jsonb_agg(pg_get_triggerdef(g.oid) order by g.tgname) from pg_trigger g where g.tgrelid=c.oid)) order by c.relname)
      from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'),
    'helpers',(select jsonb_agg(jsonb_build_array(pg_get_functiondef(p.oid),p.proacl) order by p.proname) from pg_proc p
      where p.oid in ('public.set_updated_at()'::regprocedure,'public.has_permission(text)'::regprocedure,'public.protect_admin_audit_log()'::regprocedure)),
    'defaults',(select jsonb_agg(to_jsonb(d) order by d.oid) from pg_default_acl d)) data`)).rows[0].data
  const reset=()=>owner.query('truncate public.seo_settings,public.admin_audit_logs')
  const waitBlocked=async(pid,blocker)=>{for(let i=0;i<300;i++){
    if((await owner.query('select $2::integer=any(pg_blocking_pids($1)) blocked',[pid,blocker])).rows[0].blocked)return
    await new Promise(r=>setTimeout(r,10))
  }assert.fail('Expected independent fixture connection to block')}
  try{
    const identity=(await owner.query("select current_setting('data_directory') dir,version(),host(inet_server_addr()) host")).rows[0]
    assert.equal(identity.dir.replaceAll('\\','/'),config.cluster.replaceAll('\\','/'));assert.match(identity.version,/PostgreSQL 17\./);assert.equal(identity.host,'127.0.0.1')
    await owner.query(`create role anon;create role authenticated;create role service_role bypassrls;create role fixture_extra_default;
      create schema auth;create table auth.users(id uuid primary key);create type public.account_status as enum('Active','Inactive');
      create table public.profiles(id uuid primary key references auth.users,status public.account_status not null,private_note text);
      create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
      create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;
      grant usage on schema public,auth to anon,authenticated,service_role;`)
    for(const name of ['roles','permissions','role_permissions','user_roles','seo_settings'])await owner.query(table(foundation,name))
    await owner.query(table(initial,'admin_audit_logs'))
    await owner.query(`alter table public.admin_audit_logs add permission_key text not null default '',add request_id text not null default '';
      create unique index seo_settings_page_key_lower_uidx on public.seo_settings(lower(page_key));
      create unique index seo_settings_route_lower_uidx on public.seo_settings(lower(route_path));`)
    await owner.query(routine(initial,'set_updated_at'));await owner.query(routine(retirement,'has_permission',true));await owner.query(routine(expansion,'protect_admin_audit_log',true))
    await owner.query(`create trigger seo_settings_set_updated_at before update on public.seo_settings for each row execute function public.set_updated_at();
      create trigger admin_audit_logs_immutable before update or delete on public.admin_audit_logs for each row execute function public.protect_admin_audit_log();
      revoke execute on function public.has_permission(text) from public,anon;grant execute on function public.has_permission(text) to authenticated,service_role;
      revoke execute on function public.protect_admin_audit_log() from public,anon,authenticated;`)
    for(const name of ['seo_settings','admin_audit_logs','roles','permissions','role_permissions','user_roles','profiles'])await owner.query('alter table public.'+name+' enable row level security')
    for(const name of ['rf_seo_public_read','rf_seo_admin','rf_audit_read'])await owner.query(foundation.match(new RegExp(`create policy ${name}[\\s\\S]*?;`,'i'))[0])
    await owner.query(`grant select on public.seo_settings to anon,authenticated;grant select on public.admin_audit_logs to authenticated;
      grant all on all tables in schema public to service_role;revoke truncate,references,trigger,maintain on all tables in schema public from anon,authenticated;
      alter default privileges for role postgres in schema public grant execute on functions to fixture_extra_default,anon,authenticated,service_role;
      insert into auth.users values('${actor}'),('${outsider}');insert into public.profiles values('${actor}','Active','NEVER_PUBLIC'),('${outsider}','Active','NEVER_PUBLIC');
      insert into public.roles(key,name) values('admin','Admin');insert into public.permissions(key) values('*'),('seo.manage'),('audit.read');
      insert into public.user_roles(user_id,role_id) select '${actor}',id from public.roles where key='admin';
      insert into public.role_permissions select r.id,p.id,now() from public.roles r cross join public.permissions p where r.key='admin' and p.key='*';`)
    const originalCatalog=await catalog(),originalState=await state(),pre=await verify()
    await owner.query(migration)
    await check('migration preserves all existing schema/RLS/ACL/helper/default/data definitions',async()=>{
      assert.deepEqual(await catalog(),originalCatalog);assert.deepEqual(await state(),originalState)
      const post=await verify();assert.equal(pre.install_state,'not_installed');assert.equal(post.install_state,'both_exact_signatures_present')
      assert.equal(post.new_name_overload_count,2);assert(post.functions.every(f=>f.security_matches));assert.equal(post.existing_object_fingerprint,pre.existing_object_fingerprint);assert.deepEqual(post.data_fingerprints,pre.data_fingerprints)
      await assert.rejects(owner.query(migration),/RF_SEO015_FUNCTION_ALREADY_EXISTS/);await owner.query('rollback')
    })
    const c=await client()
    try{
      await check('function owner, invoker/search_path, default-grant removal and execute denial',async()=>{
        const f=(await owner.query("select p.oid,p.proname,p.proowner::regrole::text owner,p.prosecdef,p.proconfig,p.proacl from pg_proc p where p.proname in ('seo_snapshot_015','update_seo_page_015')")).rows
        assert.equal(f.length,2)
        for(const row of f){assert.equal(row.owner,'postgres');assert.equal(row.prosecdef,false);assert.deepEqual(row.proconfig,['search_path=""'])
          for(const role of ['anon','authenticated','fixture_extra_default'])assert.equal((await owner.query('select has_function_privilege($1,$2,\'EXECUTE\') allowed',[role,row.oid])).rows[0].allowed,false)
          assert.equal((await owner.query("select has_function_privilege('service_role',$1,'EXECUTE') allowed",[row.oid])).rows[0].allowed,true)
        }
        const rev=(await page(c,'home')).revision
        for(const role of ['anon','authenticated']){const d=await pool.connect();try{await permission(d,role,'service_role');await assert.rejects(snapshot(d),{code:'42501'});await assert.rejects(save(d,'home',{title:'Denied'},rev),{code:'42501'})}finally{await d.query('reset role');d.release()}}
        await assert.rejects(snapshot(owner),{code:'42501'})
        await permission(c,'service_role','authenticated');await assert.rejects(snapshot(c),{code:'42501'});await permission(c)
        await assert.rejects(snapshot(c,outsider),/RF_SEO_ACTOR_DENIED/);await assert.rejects(save(c,'home',{title:'Denied'},rev,outsider),/RF_SEO_ACTOR_DENIED/)
        await assert.rejects(snapshot(c,actor,'https://royal-fusion.com'),/RF_SEO_CANONICAL_CONFIGURATION/)
        await c.query('begin read only');await snapshot(c);await c.query('rollback')
      })
      await check('six explicit absent revisions, authorized creation/update and mandatory audit chain',async()=>{
        await reset();const fresh=await snapshot(c);assert.equal(fresh.pages.length,6)
        for(const [key,route] of Object.entries(paths)){
          const rev=fresh.pages.find(p=>p.pageKey===key).revision
          assert.deepEqual(rev,{contractVersion:15,pageKey:key,routePath:route,state:'absent',token:null})
          const saved=await save(c,key,{title:'Page '+key,canonicalUrl:origin+route},rev,actor,'req_create_'+key)
          assert.equal(saved.changed,true);assert.equal(saved.page.readOnly.active,false);assert.equal(saved.page.readOnly.robots,'index,follow')
          assert.match(saved.revision.token,/^[0-9a-f]{64}$/);assert(saved.auditId)
          const changed=await save(c,key,{description:'Updated copy'},saved.revision,actor,'req_update_'+key)
          assert.equal(changed.page.metadata.title,'Page '+key);assert.notEqual(changed.revision.token,saved.revision.token)
          const audit=(await owner.query('select * from public.admin_audit_logs where id=$1',[changed.auditId])).rows[0]
          assert.equal(audit.admin_id,actor);assert.equal(audit.request_id,'req_update_'+key);assert.equal(audit.action,'seo.update');assert.equal(audit.metadata.contractVersion,15)
          assert.deepEqual(audit.metadata.changedKeys,['description']);assert.deepEqual(audit.metadata.beforeRevision,saved.revision);assert.deepEqual(audit.metadata.afterRevision,changed.revision)
          await assert.rejects(save(c,key,{title:'Stale'},rev),/RF_SEO_STALE_REVISION/)
        }
        assert.equal((await state()).audit.length,12)
      })
      await check('strict page/field/value/revision/request validation changes no records',async()=>{
        const rev=(await page(c,'home')).revision,before=await state()
        for(const key of ['privacy-policy','Home','/','product','',null])await assert.rejects(save(c,key,{title:'Bad'},rev),{code:'22023'})
        for(const patch of [{},null,[],{robots:'noindex'},{active:true},{ogImage:'https://example.com/x.jpg'},{ogImagePublicId:'x'},{pageKey:'shop'},{routePath:'/shop'},
          {title:null},{title:42},{title:true},{title:'x'.repeat(71)},{description:'x'.repeat(161)},{ogTitle:'x'.repeat(71)},{ogDescription:'x'.repeat(161)},
          {title:'😀'.repeat(36)},{title:'<script>'},{description:'bad\ncopy'},{canonicalUrl:origin+'/home'},{canonicalUrl:'https://royal-fusion.com/'},
          {canonicalUrl:origin+'/?x=1'},{canonicalUrl:'javascript:alert(1)'},{title:'x'.repeat(17000)}])await assert.rejects(save(c,'home',patch,rev),{code:'22023'})
        for(const revision of [null,{},'bad',{...rev,token:null},{...rev,token:'A'.repeat(64)},{...rev,pageKey:'shop'},{...rev,routePath:'/shop'},{...rev,extra:true}])
          await assert.rejects(save(c,'home',{title:'Bad'},revision),{code:'22023'})
        await assert.rejects(save(c,'home',{title:'Bad'},rev,actor,'bad request'),{code:'22023'})
        await assert.rejects(save(c,'home',{title:'Bad'},rev,actor,'req',origin+'/'),{code:'22023'})
        await c.query('begin isolation level repeatable read');try{await assert.rejects(save(c,'home',{title:'Bad'},rev),/RF_SEO_READ_COMMITTED_REQUIRED/)}finally{await c.query('rollback')}
        assert.deepEqual(await state(),before)
      })
      await check('no-ops do not insert, advance revisions, touch timestamps or create audits',async()=>{
        await reset();const absent=await page(c,'home'),before=await state()
        const empty=await save(c,'home',{title:'   ',description:''},absent.revision);assert.equal(empty.changed,false);assert.equal(empty.auditId,null);assert.deepEqual(empty.revision,absent.revision);assert.deepEqual(await state(),before)
        const made=await save(c,'home',{title:'Existing'},absent.revision),saved=await state()
        const same=await save(c,'home',{title:' Existing '},made.revision);assert.equal(same.changed,false);assert.equal(same.auditId,null);assert.deepEqual(same.revision,made.revision);assert.deepEqual(await state(),saved)
        await assert.rejects(save(c,'home',{title:'Existing'},absent.revision),/RF_SEO_STALE_REVISION/)
      })
      await check('independent concurrent creates and updates reject lock and stale conflicts without retries',async()=>{
        await reset();const a=await client(),b=await client();try{
          let rev=(await page(a,'shop')).revision
          await a.query('begin');let first=await save(a,'shop',{title:'First creator'},rev)
          await assert.rejects(save(b,'shop',{title:'Second creator'},rev),/RF_SEO_WRITE_CONFLICT/)
          await a.query('commit');await assert.rejects(save(b,'shop',{title:'Second creator'},rev),/RF_SEO_STALE_REVISION/)
          rev=first.revision;await a.query('begin');first=await save(a,'shop',{title:'First updater'},rev)
          await assert.rejects(save(b,'shop',{description:'Second updater'},rev),/RF_SEO_WRITE_CONFLICT/)
          await a.query('commit');await assert.rejects(save(b,'shop',{description:'Second updater'},rev),/RF_SEO_STALE_REVISION/)
          assert.equal((await page(b,'shop')).metadata.description,'');assert.equal((await state()).audit.length,2)
          const explicit=await save(b,'shop',{description:'Explicit reloaded edit'},(await page(b,'shop')).revision)
          assert.equal(explicit.page.metadata.title,'First updater')
        }finally{await a.query('rollback');await b.query('rollback');a.release();b.release()}
      })
      await check('expected-absent external insertion cannot pass the locked revision/existence window',async()=>{
        await reset();const a=await client(),external=await pool.connect();let pending,insertion
        const definition=(await owner.query("select pg_get_functiondef('public.update_seo_page_015(text,jsonb,jsonb,uuid,text,text)'::regprocedure) body")).rows[0].body
        try{
          assert(definition.includes("v_old:=v_before->'metadata';"))
          await owner.query(definition.replace("v_old:=v_before->'metadata';","perform pg_catalog.pg_advisory_xact_lock(15015); v_old:=v_before->'metadata';"))
          const rev=(await page(a,'contact')).revision,writerPid=(await a.query('select pg_backend_pid() pid')).rows[0].pid,externalPid=(await external.query('select pg_backend_pid() pid')).rows[0].pid,ownerPid=(await owner.query('select pg_backend_pid() pid')).rows[0].pid
          await owner.query('begin;select pg_advisory_xact_lock(15015)');await a.query('begin')
          pending=save(a,'contact',{title:'Approved intended creation'},rev).then(value=>({value}),error=>({error}));await waitBlocked(writerPid,ownerPid)
          insertion=external.query("insert into public.seo_settings(page_key,route_path,title) values('contact','/contact','External row')").then(value=>({value}),error=>({error}));await waitBlocked(externalPid,writerPid)
          await owner.query('commit');const done=await pending;assert.equal(done.error,undefined)
          assert((await owner.query("select 1 from pg_locks where pid=$1 and relation='public.seo_settings'::regclass and mode='ShareRowExclusiveLock' and granted",[writerPid])).rowCount)
          await a.query('commit');assert.equal((await insertion).error.code,'23505');assert.equal((await page(c,'contact')).metadata.title,'Approved intended creation')
        }finally{await owner.query('rollback');await a.query('rollback');if(pending)await pending;if(insertion)await insertion;await owner.query(definition);a.release();external.release()}
      })
      await check('authorization rows stay locked through transaction end; revoked actors then fail',async()=>{
        const a=await client(),other=await pool.connect();let pending
        try{
          await a.query('begin');await save(a,'about',{title:'Authorized before revocation'},(await page(a,'about')).revision)
          const apid=(await a.query('select pg_backend_pid() pid')).rows[0].pid,opid=(await other.query('select pg_backend_pid() pid')).rows[0].pid
          pending=other.query('update public.user_roles set active=false where user_id=$1',[actor]);await waitBlocked(opid,apid)
          await a.query('commit');await pending;await assert.rejects(snapshot(c),/RF_SEO_ACTOR_DENIED/)
        }finally{await a.query('rollback');if(pending)await pending;await owner.query('update public.user_roles set active=true where user_id=$1',[actor]);a.release();other.release()}
      })
      await check('unrelated rows, protected fields, private metadata and other page baselines are preserved',async()=>{
        await reset();await owner.query("alter table public.seo_settings add fixture_private_metadata jsonb not null default '{\"private\":\"NEVER_PUBLIC\"}';insert into public.seo_settings(page_key,route_path,title,active,robots,og_image_cloudinary_public_id,og_image_secure_url) values('home','/','Old',true,'noindex,follow','owned/private','https://res.cloudinary.com/example/image/upload/private.webp'),('shipping-policy','/shipping-policy','Held policy',false,'noindex','','')")
        const before=await state(),old=(await page(c,'home')).revision,otherRev=(await page(c,'shop')).revision
        const saved=await save(c,'home',{title:'Intentional title only'},old)
        assert.equal(saved.page.readOnly.active,true);assert.equal(saved.page.readOnly.robots,'noindex,follow');assert.equal(saved.page.readOnly.ogImagePublicId,'owned/private')
        const after=await state();assert.deepEqual(after.seo.find(r=>r.page_key==='shipping-policy'),before.seo.find(r=>r.page_key==='shipping-policy'))
        assert.deepEqual(after.seo.find(r=>r.page_key==='home').fixture_private_metadata,before.seo.find(r=>r.page_key==='home').fixture_private_metadata)
        assert.deepEqual((await page(c,'shop')).revision,otherRev);assert(!JSON.stringify(await snapshot(c)).includes('NEVER_PUBLIC'));assert(!JSON.stringify(after.audit).includes('NEVER_PUBLIC'))
        await c.query("set timezone='Asia/Karachi'");const pak=(await page(c,'home')).revision;await c.query("set timezone='America/New_York'");assert.deepEqual((await page(c,'home')).revision,pak);await c.query("set timezone='UTC'")
        await owner.query('alter table public.seo_settings drop column fixture_private_metadata')
      })
      await check('audit exception, skipped insertion and altered evidence each roll back the entire metadata write',async()=>{
        for(const body of ["raise exception 'FIXTURE_AUDIT_FAILURE';","return null;","new.request_id:='tampered';return new;"]){
          await reset();const rev=(await page(c,'home')).revision,before=await state()
          await owner.query(`create or replace function public.fixture_audit_failure() returns trigger language plpgsql as $$begin ${body} end$$;create trigger fixture_audit_failure before insert on public.admin_audit_logs for each row execute function public.fixture_audit_failure()`)
          try{await assert.rejects(save(c,'home',{title:'Must roll back'},rev));assert.deepEqual(await state(),before)}finally{await owner.query('drop trigger fixture_audit_failure on public.admin_audit_logs;drop function public.fixture_audit_failure()')}
        }
        await reset();const made=await save(c,'home',{title:'Keep existing'},(await page(c,'home')).revision),before=await state()
        await owner.query("create function public.fixture_audit_failure() returns trigger language plpgsql as $$begin raise exception 'FIXTURE_AUDIT_FAILURE';end$$;create trigger fixture_audit_failure before insert on public.admin_audit_logs for each row execute function public.fixture_audit_failure()")
        try{await assert.rejects(save(c,'home',{title:'Must not overwrite'},made.revision));assert.deepEqual(await state(),before)}finally{await owner.query('drop trigger fixture_audit_failure on public.admin_audit_logs;drop function public.fixture_audit_failure()')}
      })
      await check('outer rollback removes successful metadata and audit together; identity conflicts fail closed',async()=>{
        await reset();const before=await state();await c.query('begin');await save(c,'home',{title:'Rolled back'},(await page(c,'home')).revision);await c.query('rollback');assert.deepEqual(await state(),before)
        await owner.query("insert into public.seo_settings(page_key,route_path) values('HOME','/')")
        await assert.rejects(snapshot(c),/RF_SEO_INVALID_EXISTING_IDENTITY/)
      })
    }finally{await c.query('rollback');c.release()}
  }finally{owner.release();await pool.end()}
})
