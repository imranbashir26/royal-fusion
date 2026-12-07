import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import pg from 'pg'

const input=process.env.RF_SETTINGS014_FIXTURE_INPUT
test('Release 014 isolated PostgreSQL security, atomicity and concurrency', {skip:!input}, async t=>{
  const config=JSON.parse(await readFile(input,'utf8'))
  assert.match(config.cluster,/rf-settings014-disposable-/)
  assert.equal(await readFile(config.cluster+'/settings014-owned-marker','utf8'),config.marker)
  const pool=new pg.Pool({host:'127.0.0.1',port:config.port,database:'postgres',user:'postgres',password:'',ssl:false,
    options:'',max:5,connectionTimeoutMillis:5000})
  const owner=await pool.connect()
  const actor='11111111-1111-4111-8111-111111111111'
  const outsider='22222222-2222-4222-8222-222222222222'
  let seq=0
  const sql=new URL('../../supabase/release-migrations/014_revision_aware_settings_writer.sql',import.meta.url)
  const check=async(name,fn)=>{
    let failure
    await t.test(name,async()=>{try{await fn()}catch(error){failure=error;throw error}})
    if(failure)throw Error('Stopping on focused verification failure: '+name,{cause:failure})
  }
  const snapshot=async c=>(await c.query('select public.settings_snapshot_014() result')).rows[0].result
  const save=async(c,section,patch,revision,who=actor)=>
    (await c.query('select public.update_site_settings_section($1,$2,$3,$4,$5) result',
      [section,JSON.stringify(patch),JSON.stringify(revision),who,'fixture-'+(++seq)])).rows[0].result
  const service=async()=>{const c=await pool.connect();await c.query("set role service_role; select set_config('request.jwt.claim.role','service_role',false)");return c}
  const databaseState=async()=> (await owner.query(`select jsonb_build_object(
    'site',(select jsonb_agg(to_jsonb(s) order by id) from public.site_settings s),
    'public',(select jsonb_agg(to_jsonb(s) order by key) from public.public_site_settings s),
    'methods',(select jsonb_agg(to_jsonb(s) order by id) from public.shipping_methods s),
    'rates',(select jsonb_agg(to_jsonb(s) order by id) from public.shipping_rates s),
    'audit',(select coalesce(jsonb_agg(to_jsonb(s) order by id),'[]') from public.admin_audit_logs s)) state`)).rows[0].state
  const waitForBlock=async(pid,blocker)=>{
    for(let i=0;i<200;i++){
      if((await owner.query('select $2::integer=any(pg_blocking_pids($1)) blocked',[pid,blocker])).rows[0].blocked)return
      await new Promise(resolve=>setTimeout(resolve,10))
    }
    assert.fail(`Expected fixture backend ${pid} to be blocked by ${blocker}`)
  }
  // Test-only instrumentation of this OWNED database: pause at the exact window
  // identified by review, after revision acceptance and BEFORE any existence branch.
  // No pause hook or instrumentation is installed by the production migration.
  const insertionAfterValidation=async(c,patch,key,value)=>{
    const original=(await owner.query("select pg_get_functiondef('public.update_site_settings_section(text,jsonb,jsonb,uuid,text)'::regprocedure) definition")).rows[0].definition
    const marker='  -- Revision accepted. No projection existence decision may replace this base.'
    assert.equal(original.split(marker).length,2)
    const instrumented=original.replace(marker,marker+"\n  if current_setting('rf_fixture.pause',true)='on' then perform pg_advisory_xact_lock(14014);end if;")
    const d=await service(),external=await pool.connect()
    let pending,insert
    try{
      await external.query('reset role;set statement_timeout=8000')
      await d.query("set statement_timeout=8000;set rf_fixture.pause='on'")
      await owner.query(instrumented)
      const revision=(await snapshot(c)).revision
      assert.equal(revision.public[key],null)
      const writerPid=(await d.query('select pg_backend_pid() pid')).rows[0].pid
      const externalPid=(await external.query('select pg_backend_pid() pid')).rows[0].pid
      const ownerPid=(await owner.query('select pg_backend_pid() pid')).rows[0].pid
      await owner.query('begin;select pg_advisory_xact_lock(14014)')
      pending=save(d,'settings',patch,revision).then(value=>({value}),error=>({error}))
      await waitForBlock(writerPid,ownerPid)
      insert=external.query('insert into public.public_site_settings(key,value,active) values($1,$2,false)',[key,JSON.stringify(value)])
        .then(value=>({value}),error=>({error}))
      await waitForBlock(externalPid,writerPid)
      const lock=(await owner.query("select mode,granted from pg_locks where pid=$1 and relation='public.public_site_settings'::regclass and mode='ShareRowExclusiveLock'",[writerPid])).rows
      assert.deepEqual(lock,[{mode:'ShareRowExclusiveLock',granted:true}])
      await owner.query('commit')
      const saved=await pending,inserted=await insert
      assert.equal(saved.error,undefined)
      return {revision,saved:saved.value,inserted}
    }finally{
      await owner.query('rollback')
      if(pending)await pending
      if(insert)await insert
      await owner.query(original)
      await d.query('reset role;reset rf_fixture.pause;reset statement_timeout')
      await external.query('reset role;reset statement_timeout')
      d.release();external.release()
    }
  }
  try {
    const identity=(await owner.query("select current_setting('data_directory') dir,version() version,inet_server_addr() host")).rows[0]
    assert.equal(identity.dir.replaceAll('\\','/'),config.cluster.replaceAll('\\','/'))
    assert.match(identity.version,/PostgreSQL 17\./);assert.equal(identity.host,'127.0.0.1')
    // Minimal, explicit copies of the relevant reviewed table shapes/ACLs/RLS.
    // No remote database, production seed, runtime configuration or application RPC is loaded.
    await owner.query(`create role anon;create role authenticated;create role service_role bypassrls;
      create schema auth;create table auth.users(id uuid primary key);
      create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
      grant usage on schema public,auth to anon,authenticated,service_role;
      create table public.profiles(id uuid primary key references auth.users,status text not null);
      create table public.roles(id uuid primary key,key text unique,active boolean not null);
      create table public.permissions(id uuid primary key,key text unique);
      create table public.user_roles(user_id uuid references auth.users,role_id uuid references public.roles,active boolean not null,primary key(user_id,role_id));
      create table public.role_permissions(role_id uuid references public.roles,permission_id uuid references public.permissions,primary key(role_id,permission_id));
      create table public.site_settings(id text primary key default 'site',settings jsonb not null default '{}',
        shipping jsonb not null default '{}',payments jsonb not null default '[]',homepage jsonb not null default '{}',
        seo jsonb not null default '[]',updated_at timestamptz not null default now(),public_settings jsonb not null default '{}',private_settings jsonb not null default '{}');
      create table public.public_site_settings(key text primary key,value jsonb not null default '{}',active boolean not null default true,updated_at timestamptz not null default now());
      create table public.shipping_methods(id uuid primary key,code text,name text,base_fee numeric(12,2),free_shipping_threshold numeric(12,2),active boolean);
      create table public.shipping_rates(id uuid primary key,shipping_method_id uuid,fee numeric(12,2),active boolean);
      create table public.admin_audit_logs(id uuid primary key default gen_random_uuid(),admin_id uuid references auth.users,
        action text not null,resource text not null,resource_id text not null,permission_key text not null default '',request_id text not null default '',metadata jsonb not null default '{}',created_at timestamptz not null default now());
      create function public.protect_admin_audit_log() returns trigger language plpgsql security definer set search_path='' as $$begin raise exception using errcode='42501',message='RF_AUDIT_LOG_IMMUTABLE';end$$;
      create trigger admin_audit_logs_immutable before update or delete on public.admin_audit_logs for each row execute function public.protect_admin_audit_log();
      create function public.set_updated_at() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end$$;
      create trigger public_site_settings_set_updated_at before update on public.public_site_settings for each row execute function public.set_updated_at();
      alter table public.site_settings enable row level security;alter table public.public_site_settings enable row level security;
      alter table public.shipping_methods enable row level security;alter table public.shipping_rates enable row level security;
      alter table public.user_roles enable row level security;alter table public.roles enable row level security;
      alter table public.profiles enable row level security;alter table public.role_permissions enable row level security;
      alter table public.permissions enable row level security;alter table public.admin_audit_logs enable row level security;
      create function public.has_permission(text) returns boolean language sql stable as $$select false$$;
      create policy rf_private_settings_admin_read on public.site_settings for select to authenticated using(public.has_permission('settings.manage'));
      create policy rf_private_settings_admin_write on public.site_settings for all to authenticated using(public.has_permission('settings.manage')) with check(public.has_permission('settings.manage'));
      create policy rf_public_settings_read on public.public_site_settings for select to anon,authenticated using(active);
      create policy rf_public_settings_admin on public.public_site_settings for all to authenticated using(public.has_permission('settings.manage')) with check(public.has_permission('settings.manage'));
      create policy rf_shipping_methods_public_read on public.shipping_methods for select to anon,authenticated using(active);
      create policy rf_shipping_rates_public_read on public.shipping_rates for select to anon,authenticated using(active);
      grant select on public.public_site_settings,public.shipping_methods,public.shipping_rates to anon,authenticated;
      grant select on public.site_settings to authenticated;
      grant all on all tables in schema public to service_role;
      insert into auth.users values('${actor}'),('${outsider}');insert into public.profiles values('${actor}','Active'),('${outsider}','Active');
      insert into public.roles values('${actor}','admin',true);insert into public.permissions values('${actor}','*');
      insert into public.user_roles values('${actor}','${actor}',true);insert into public.role_permissions values('${actor}','${actor}');
      insert into public.site_settings(id,settings,shipping,payments,homepage,private_settings) values('site',
        '{"legacyPrivate":"preserve","footerDescription":"Original"}','{"defaultShippingFee":200,"freeShippingAbove":5000}',
        '[{"name":"Cash on Delivery","active":true,"privateAccount":"never-public"},{"name":"Bank Transfer","active":true}]',
        '{"legacyHomepage":"preserve"}','{"secret":"never-return"}');
      insert into public.public_site_settings(key,value,active) values
        ('shipping','{"defaultShippingFee":200,"freeShippingAbove":5000}',true),
        ('payments','[{"name":"Cash on Delivery","active":true},{"name":"Bank Transfer","active":true}]',true),
        ('settings','{"footerDescription":"Original","untouched":"retain"}',false);
      insert into public.shipping_methods values('${actor}','standard-pakistan','Standard',200,5000,true);`)
    const baselineCatalog=async()=> (await owner.query(`select jsonb_agg(jsonb_build_object(
      'name',c.relname,'owner',c.relowner,'acl',c.relacl,'rls',c.relrowsecurity,'forced',c.relforcerowsecurity,
      'policies',(select jsonb_agg(jsonb_build_object('name',p.polname,'roles',p.polroles,'command',p.polcmd,
        'using',pg_get_expr(p.polqual,p.polrelid),'check',pg_get_expr(p.polwithcheck,p.polrelid)) order by p.polname)
        from pg_policy p where p.polrelid=c.oid)) order by c.relname) result
      from pg_class c where c.oid in ('public.site_settings'::regclass,'public.public_site_settings'::regclass,
        'public.shipping_methods'::regclass,'public.shipping_rates'::regclass)`)).rows[0].result
    const beforeMigration=await databaseState(),beforeCatalog=await baselineCatalog()
    const verificationSql=await readFile(new URL('../../../docs/store-settings-release014-readonly-verification.sql',import.meta.url),'utf8')
    const preflight=await owner.query(verificationSql)
    const preReports=(Array.isArray(preflight)?preflight:[preflight]).flatMap(r=>r.rows).map(r=>r.store_settings_release014_verification).filter(Boolean)
    assert.equal(preReports.length,1);assert.equal(preReports[0].read_only,true)
    assert.equal(preReports[0].functions.every(f=>!f.exists),true)
    assert.equal(preReports[0].administrator_relationships.counts.eligible_actor_count,1)
    assert.equal(preReports[0].audit.immutable_trigger_attachment_matches,true)
    assert.deepEqual(await databaseState(),beforeMigration)
    await owner.query(await readFile(sql,'utf8'))
    const c=await service()
    try {
      await check('installation changes no business rows; no legacy overload; invoker ACLs',async()=>{
        assert.deepEqual(await databaseState(),beforeMigration)
        assert.deepEqual(await baselineCatalog(),beforeCatalog)
        const rows=(await owner.query(`select p.prosecdef,p.proconfig,p.proowner='postgres'::regrole owner,
          has_function_privilege('anon',p.oid,'EXECUTE') anon,has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated,
          has_function_privilege('service_role',p.oid,'EXECUTE') service from pg_proc p where p.oid in
          ('public.settings_snapshot_014()'::regprocedure,'public.update_site_settings_section(text,jsonb,jsonb,uuid,text)'::regprocedure)`)).rows
        assert.equal(rows.length,2);for(const r of rows){assert.equal(r.prosecdef,false);assert.equal(r.owner,true);assert.equal(r.anon,false);assert.equal(r.authenticated,false);assert.equal(r.service,true)}
        assert.equal((await owner.query("select to_regprocedure('public.update_site_settings_section(text,jsonb,jsonb)') fn")).rows[0].fn,null)
        const post=await owner.query(verificationSql)
        const reports=(Array.isArray(post)?post:[post]).flatMap(r=>r.rows).map(r=>r.store_settings_release014_verification).filter(Boolean)
        assert.equal(reports.length,1);assert.equal(reports[0].read_only,true)
        assert.equal(reports[0].functions.length,2);assert.equal(reports[0].legacy_three_argument_overload_absent,true)
        const prerequisite=reports[0].administrator_relationships
        assert.equal(prerequisite.complete_unrestricted_read,true)
        assert.equal(prerequisite.counts.eligible_actor_count,1)
        assert.equal(prerequisite.counts.active_admin_wildcard_binding_count,1)
        assert.equal(JSON.stringify(prerequisite).includes(actor),false)
        assert.equal(JSON.stringify(prerequisite).includes(outsider),false)
        assert.equal(reports[0].authorization_and_audit_tables.length,6)
        for(const table of reports[0].authorization_and_audit_tables){
          assert.equal(table.required_service_privileges_present,true);assert.equal(table.rls_enabled,true)
          assert.ok(table.effective_table_privileges.length>0)
        }
        const auditFunction=reports[0].prerequisite_function_definitions.find(f=>f.signature==='protect_admin_audit_log()'||f.signature==='public.protect_admin_audit_log()')
        assert.ok(auditFunction?.definition.includes('RF_AUDIT_LOG_IMMUTABLE'))
        assert.equal(auditFunction.security_definer,true)
        assert.deepEqual(await databaseState(),beforeMigration)
      })
      await check('atomic merge, private-only fields, inactive projection and audit',async()=>{
        const s=await snapshot(c)
        assert.equal(JSON.stringify(s).includes('never-return'),false)
        const out=await save(c,'settings',{footerDescription:'Updated',contactReceiverEmail:'owner@example.com'},s.revision)
        assert.equal(out.changed,true);assert.notDeepEqual(out.revision,s.revision)
        assert.deepEqual(out.revision,(await snapshot(c)).revision)
        const state=await databaseState()
        assert.equal(state.site[0].settings.legacyPrivate,'preserve');assert.equal(state.site[0].settings.contactReceiverEmail,'owner@example.com')
        const pub=state.public.find(x=>x.key==='settings');assert.equal(pub.active,false);assert.equal(pub.value.untouched,'retain');assert.equal(pub.value.footerDescription,'Updated')
        assert.equal(JSON.stringify(state.public).includes('owner@example.com'),false)
        assert.equal(state.audit.length,1);assert.equal(JSON.stringify(state.audit).includes('owner@example.com'),false)
        assert.deepEqual(state.methods,beforeMigration.methods);assert.deepEqual(state.site[0].shipping,beforeMigration.site[0].shipping)
      })
      await check('stale revisions and malformed/unauthorized payloads do not modify records',async()=>{
        const old=await snapshot(c);await save(c,'homepage',{heroHeading:'New headline'},old.revision)
        let before=await databaseState()
        await assert.rejects(save(c,'settings',{brandName:'Stale'},old.revision),{code:'40001'})
        assert.deepEqual(await databaseState(),before)
        for(const [section,patch,code] of [
          ['shipping',{defaultShippingFee:0},'55000'],['other',{},'22023'],['settings',{},'22023'],['settings',[],'22023'],
          ['settings',{apiSecret:'forbidden'},'22023'],['settings',{brandName:null},'22023'],['settings',{currency:'USD'},'22023'],
          ['settings',{logo:'javascript:alert(1)'},'22023'],['settings',{googleMapsUrl:'https://user:password@example.com'},'22023'],
          ['payments',[{name:'Cash on Delivery',active:true},{name:'Cash on Delivery',active:false}],'22023'],
          ['payments',[{name:'Cash on Delivery',active:true,account:'private'},{name:'Bank Transfer',active:true}],'22023']]){
          before=await databaseState();await assert.rejects(save(c,section,patch,(await snapshot(c)).revision),{code});assert.deepEqual(await databaseState(),before)
        }
        await assert.rejects(save(c,'settings',{brandName:'Denied'},(await snapshot(c)).revision,outsider),{code:'42501'})
        assert.deepEqual(await databaseState(),before)
      })
      await check('mandatory audit failure rolls back every private/public write',async()=>{
        await owner.query("create function public.fixture_audit_failure() returns trigger language plpgsql as $$begin raise exception 'INJECTED_AUDIT_FAILURE';end$$;create trigger fixture_audit_failure before insert on public.admin_audit_logs for each row execute function public.fixture_audit_failure()")
        const before=await databaseState()
        await assert.rejects(save(c,'settings',{brandName:'Must rollback',footerDescription:'Also rollback'},(await snapshot(c)).revision),{message:'INJECTED_AUDIT_FAILURE'})
        assert.deepEqual(await databaseState(),before)
        await owner.query('drop trigger fixture_audit_failure on public.admin_audit_logs;drop function public.fixture_audit_failure()')
      })
      await check('projection failure rolls back earlier projections and audit',async()=>{
        await owner.query("create function public.fixture_projection_failure() returns trigger language plpgsql as $$begin if new.key='settings' then raise exception 'INJECTED_PROJECTION_FAILURE';end if;return new;end$$;create trigger fixture_projection_failure before insert or update on public.public_site_settings for each row execute function public.fixture_projection_failure()")
        const before=await databaseState()
        await assert.rejects(save(c,'settings',{brandName:'Roll back new branding',footerDescription:'Failure'},(await snapshot(c)).revision),{message:'INJECTED_PROJECTION_FAILURE'})
        assert.deepEqual(await databaseState(),before)
        await owner.query('drop trigger fixture_projection_failure on public.public_site_settings;drop function public.fixture_projection_failure()')
      })
      await check('two concurrent editors: waiter rechecks after lock and fails stale',async()=>{
        const d=await service();try{
          const revision=(await snapshot(c)).revision
          await c.query('begin');const first=await save(c,'settings',{brandName:'Concurrent winner'},revision)
          const pid=(await d.query('select pg_backend_pid() pid')).rows[0].pid
          const pending=save(d,'settings',{brandName:'Concurrent loser'},revision).then(value=>({value}),error=>({error}))
          let blocked=false
          for(let i=0;i<100;i++){
            if((await owner.query('select cardinality(pg_blocking_pids($1))>0 blocked',[pid])).rows[0].blocked){blocked=true;break}
            await new Promise(resolve=>setTimeout(resolve,10))
          }
          assert.equal(blocked,true,'Second writer must be waiting for the first transaction')
          await c.query('commit');const second=await pending;assert.equal(second.error?.code,'40001')
          assert.deepEqual((await snapshot(c)).revision,first.revision)
          assert.equal((await snapshot(c)).settings.brandName,'Concurrent winner')
        }finally{await c.query('rollback');d.release()}
      })
      await check('expected-absent row cannot become an UPDATE target; prior writes roll back',async()=>{
        await owner.query("create function public.fixture_early_insert() returns trigger language plpgsql as $$begin if new.key='branding' then insert into public.public_site_settings(key,value,active) values('contact','{\"phone\":\"+923001234567\"}',false);end if;return new;end$$;create trigger fixture_early_insert before update on public.public_site_settings for each row execute function public.fixture_early_insert()")
        try{
          const before=await databaseState(),revision=(await snapshot(c)).revision
          assert.equal(revision.public.contact,null)
          await assert.rejects(save(c,'settings',{brandName:'Must roll back',phoneNumber:'+92 3278647667'},revision),{code:'40001'})
          assert.deepEqual(await databaseState(),before)
        }finally{await owner.query('drop trigger fixture_early_insert on public.public_site_settings;drop function public.fixture_early_insert()')}
      })
      await check('existing INSERT ON CONFLICT protection remains atomic',async()=>{
        await owner.query("create function public.fixture_insert_conflict() returns trigger language plpgsql as $$begin if new.key='contact' and pg_trigger_depth()=1 then insert into public.public_site_settings(key,value,active) values('contact','{\"phone\":\"+923001234567\"}',false);end if;return new;end$$;create trigger fixture_insert_conflict before insert on public.public_site_settings for each row execute function public.fixture_insert_conflict()")
        try{
          const before=await databaseState()
          await assert.rejects(save(c,'settings',{phoneNumber:'+92 3278647667'},(await snapshot(c)).revision),{code:'40001'})
          assert.deepEqual(await databaseState(),before)
        }finally{await owner.query('drop trigger fixture_insert_conflict on public.public_site_settings;drop function public.fixture_insert_conflict()')}
      })
      await check('untouched trigger-created projection cannot enter the returned revision',async()=>{
        await owner.query("create function public.fixture_untouched_insert() returns trigger language plpgsql as $$begin if new.key='settings' then insert into public.public_site_settings(key,value,active) values('commerce','{\"announcementEnabled\":false}',false);end if;return new;end$$;create trigger fixture_untouched_insert before update on public.public_site_settings for each row execute function public.fixture_untouched_insert()")
        try{
          const before=await databaseState()
          await assert.rejects(save(c,'settings',{footerDescription:'Must roll back untouched insertion'},(await snapshot(c)).revision),{code:'40001'})
          assert.deepEqual(await databaseState(),before)
        }finally{await owner.query('drop trigger fixture_untouched_insert on public.public_site_settings;drop function public.fixture_untouched_insert()')}
      })
      await check('concurrent insertion after revision validation blocks before existence check',async()=>{
        const result=await insertionAfterValidation(c,{phoneNumber:'+92 3278647667'},'contact',{phone:'+923001234567'})
        assert.equal(result.inserted.error?.code,'23505')
        assert.deepEqual(result.saved.revision,(await snapshot(c)).revision)
        assert.equal((await snapshot(c)).settings.phoneNumber,'+92 3278647667')
        const pub=(await databaseState()).public.find(x=>x.key==='contact')
        assert.equal(pub.active,true);assert.equal(pub.value.phone,'+92 3278647667')
      })
      await check('concurrent untouched absent-row insertion serializes after commit without acknowledgement',async()=>{
        const result=await insertionAfterValidation(c,{footerDescription:'Serialized before external change'},'commerce',{announcementEnabled:false})
        assert.equal(result.inserted.error,undefined)
        assert.equal(result.saved.revision.public.commerce,null)
        assert.notEqual((await snapshot(c)).revision.public.commerce,null)
        const before=await databaseState()
        await assert.rejects(save(c,'settings',{brandName:'Must reload external change'},result.saved.revision),{code:'40001'})
        assert.deepEqual(await databaseState(),before)
      })
      await check('pre-existing projection DML fails NOWAIT without deadlock or changes',async()=>{
        const d=await pool.connect(),revision=(await snapshot(c)).revision,before=await databaseState()
        try{
          await d.query("reset role;begin;update public.public_site_settings set value=value||'{\"fixtureOnly\":true}' where key='settings'")
          await assert.rejects(save(c,'settings',{brandName:'Conflict'},revision),{code:'40001',message:'RF_SETTINGS_PROJECTION_WRITE_CONFLICT'})
        }finally{await d.query('rollback');d.release()}
        assert.deepEqual(await databaseState(),before)
      })
      await check('checkout-style singleton then public FOR SHARE remains compatible',async()=>{
        const d=await service();let pending
        try{
          const revision=(await snapshot(c)).revision
          const pid=(await c.query('select pg_backend_pid() pid')).rows[0].pid
          const reader=(await d.query('select pg_backend_pid() pid')).rows[0].pid
          await d.query("begin;select id from public.site_settings where id='site' for share;select key from public.public_site_settings order by key for share")
          pending=save(c,'settings',{brandName:'Checkout-compatible save'},revision).then(value=>({value}),error=>({error}))
          await waitForBlock(pid,reader)
          await d.query('commit')
          const out=await pending;assert.equal(out.error,undefined);assert.deepEqual(out.value.revision,(await snapshot(c)).revision)
        }finally{await d.query('rollback');if(pending)await pending;d.release()}
      })
      await check('audit-trigger revision side effects roll back settings AND inserted audit',async()=>{
        await owner.query("create function public.fixture_audit_revision() returns trigger language plpgsql as $$begin update public.public_site_settings set value=value||'{\"fixtureOnly\":true}' where key='shipping';return new;end$$;create trigger fixture_audit_revision before insert on public.admin_audit_logs for each row execute function public.fixture_audit_revision()")
        try{
          const before=await databaseState()
          await assert.rejects(save(c,'settings',{brandName:'Audit must roll back'},(await snapshot(c)).revision),{code:'40001'})
          assert.deepEqual(await databaseState(),before)
        }finally{await owner.query('drop trigger fixture_audit_revision on public.admin_audit_logs;drop function public.fixture_audit_revision()')}
      })
      await check('same-transaction revisions, no-op and caller rollback',async()=>{
        const before=await databaseState();await c.query('begin')
        const s=await snapshot(c);const a=await save(c,'settings',{brandName:'Transaction one'},s.revision)
        const b=await save(c,'settings',{brandName:'Transaction two'},a.revision)
        assert.notDeepEqual(a.revision,b.revision);await c.query('rollback');assert.deepEqual(await databaseState(),before)
        const current=await snapshot(c);const n=await save(c,'settings',{brandName:current.settings.brandName},current.revision)
        assert.equal(n.changed,false);assert.deepEqual(n.revision,current.revision);assert.deepEqual(await databaseState(),before)
      })
      await check('independent public changes invalidate tokens; timezone does not',async()=>{
        const s=await snapshot(c);await owner.query("update public.public_site_settings set active=true where key='settings'")
        const before=await databaseState();await assert.rejects(save(c,'settings',{brandName:'Stale public state'},s.revision),{code:'40001'});assert.deepEqual(await databaseState(),before)
        const a=await snapshot(c);await c.query("set timezone='Asia/Karachi'");assert.deepEqual((await snapshot(c)).revision,a.revision)
        await save(c,'settings',{brandName:'Timezone safe'},a.revision)
      })
      await check('payments preserve private metadata and project only names/booleans',async()=>{
        const patch=[{name:'Cash on Delivery',active:false},{name:'Bank Transfer',active:true}]
        await save(c,'payments',patch,(await snapshot(c)).revision)
        const state=await databaseState();assert.equal(state.site[0].payments[0].privateAccount,'never-public')
        assert.deepEqual(state.public.find(x=>x.key==='payments').value,patch)
        assert.deepEqual(state.methods,beforeMigration.methods);assert.deepEqual(state.rates,beforeMigration.rates)
        assert.deepEqual(state.site[0].shipping,beforeMigration.site[0].shipping)
      })
      await check('browser EXECUTE denied even with forged service claim; legacy call unavailable',async()=>{
        for(const role of ['anon','authenticated']){
          const d=await pool.connect();try{
            await d.query(`set role ${role};select set_config('request.jwt.claim.role','service_role',false)`)
            await assert.rejects(snapshot(d),{code:'42501'})
            await assert.rejects(save(d,'settings',{brandName:'Denied'},(await snapshot(c)).revision),{code:'42501'})
          }finally{await d.query('reset role');d.release()}
        }
        await c.query("select set_config('request.jwt.claim.role','authenticated',false)")
        await assert.rejects(snapshot(c),{code:'42501'});await c.query("select set_config('request.jwt.claim.role','service_role',false)")
        await assert.rejects(c.query("select public.update_site_settings_section('settings','{}'::jsonb,'{}'::jsonb)"),{code:'42883'})
      })
      await check('missing singleton fails closed without insertion',async()=>{
        const revision=(await snapshot(c)).revision
        await owner.query("delete from public.site_settings where id='site'")
        const before=await databaseState()
        await assert.rejects(snapshot(c),{code:'55000'})
        await assert.rejects(save(c,'settings',{brandName:'No reset'},revision),{code:'55000'})
        assert.deepEqual(await databaseState(),before)
      })
    } finally {await c.query('rollback');c.release()}
  } finally {owner.release();await pool.end()}
})
