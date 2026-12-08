-- Release 017 POST: standalone manual read-only catalog/security/data diagnostic.
-- Execute the entire file as postgres in Supabase SQL Editor. One JSON cell; ROLLBACK.
-- No writer invocation, raw ciphertext, token hashes, settings values or personal IDs.
-- Compare existing_object_fingerprint and all NINE complete business_fingerprints.
-- Require exact Release 016 hashes; PRE requires new objects absent, POST exact new objects.
-- Unavailable REST discovery is not an absence proof; this catalog diagnostic is mandatory.
begin transaction isolation level repeatable read read only;
with old_expected(signature,hash) as (values
 ('public.checkout_snapshot_write_guard_013()','0f87432410b8b67e782b5501cefe4ca1cac9c014e6bcbf8583b604185a2ce98b'),
 ('public.fulfillment_v2_snapshot_014(uuid)','256d709ffb8422634a954a8ed17bc246acb54af1d29fb024e5be5da16665ea32'),
 ('public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)','0b3185576644c601e19d49e3c542d40591423e0105b3dd6ff4fe2aeb2e3dbffa'),
 ('public.guard_v1_confirmation_007()','1ee419f33b2bcd5390275f617f0f6b69ae6614a1312fb5f9cd18522e3dc71985'),
 ('public.apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)','86510016a07b90bf8adceb934f4d9669f0d774ff2bc9a373eacd83dfc6eec73c'),
 ('public.guest_order_original_customer_016(uuid,uuid)','f8421f19da7ea1858c99bb2b1f2a696f5ce0a5efda561c7b261b29ea54b4a626'),
 ('public.guest_order_claim_evidence_guard_016()','a226dd956b649b237cb233577398a1fe0aadf03556ff4abe660f1c2a9a0da08e'),
 ('public.issue_guest_order_claim_016(uuid,text,text)','6750a67f21636768af8ca2fbd3d08a6eecd6e73aa3c44fafe91b54980d98ef14'),
 ('public.claim_guest_order_016(text,uuid,text)','55957cf144ad8c641d7d8f859753286e963ae4bba814a5c88597f03ef360b90e')
), new_expected(signature,hash,rpc) as (values
 ('public.guest_confirmation_service_017(text)','5ca936eb73bd53f1430b19766359f14f31497882f9a671038794de4a192720ef',false),
 ('public.guest_confirmation_dto_017(public.guest_order_confirmations)','8e18d5ba5cbb358535077efbfb96201c4f6d62ee4b0fc8d8dcf00d5f4aeb044f',false),
 ('public.guest_confirmation_audit_017(public.guest_order_confirmations,text,text,uuid,bigint)','bec34818e5da0d0a215445547b85dff2c8746f2f6891218f0c68180f4449fecc',false),
 ('public.guest_confirmation_guard_017()','f6e418aaa06bd8b384d9d374d1ed2e26938d2e2d490c3b88e94a28d48d4dd6ca',false),
 ('public.guest_confirmation_save_017(public.guest_order_confirmations,text,text,uuid)','17c85cfc71d850c2899b3d7144786d2fffb4d332b3a7092ab18ec0669ce8fed8',false),
 ('public.guest_confirmation_intent_017()','c3c21856300d2251f468a752d54501056ae0060eea718d2e9d5ac282dd6619e3',false),
 ('public.guest_confirmation_locked_017(uuid,uuid,bigint)','f2a7aa4cba4221132d96b1ac5645e7812c21fe80d1d198b88a1dc964d3be6a93',false),
 ('public.guest_confirmation_refresh_017(public.guest_order_confirmations,text)','63dc743b0ecedbb15fd9db663295398a1e0f82a3fa86a321cb0ca1dd84a9b1a6',false),
 ('public.guest_confirmation_purge_017(integer,text)','d874477ffe793e48c3c7ea9d2ab52fa72e9c9be5823f05aa81f67274264536c9',true),
 ('public.guest_confirmation_lease_017(uuid,integer,text)','fc2a22da5e76dc2a789f4ca4ac9e20509b57f69621a9b0019214f389569668b3',true),
 ('public.guest_confirmation_prepare_017(uuid,uuid,bigint,jsonb,text)','2d7702c5f63b9ccc44be1f96ed5ed3bccbe1d20e06ee38f50c63dbda5cb897e6',true),
 ('public.guest_confirmation_register_017(uuid,uuid,bigint,text)','3ecbb90a4344546cda12f9d108d70493bfa8a1311f2c3f2a2618323885985cf0',true),
 ('public.guest_confirmation_attempt_017(uuid,uuid,bigint,uuid,text)','0c18d286d462a3f16ac98b1f458ae9cead3997569a5689319368824e26d10556',true),
 ('public.guest_confirmation_snapshot_017(uuid,uuid,bigint,uuid,text)','79a4b7020e4be6fca4d810e0ed7a937dd3ce3325a06a6cfc5fca7bc1e0c4584d',true),
 ('public.guest_confirmation_result_017(uuid,uuid,bigint,uuid,text,uuid,integer,text)','669bff4971508a984cfdecce80577ce3dab6966c67ecbdea3e04441d0ad64366',true),
 ('public.guest_confirmation_recover_017(uuid,uuid,bigint,text,uuid,text)','9852529fe37aaa58d0b08b59d12f2c122f4ac8c72baf2e1e52310ab9eb451839',true)
), old_routines as materialized (
 select e.*,p.oid,p.proowner,p.prosecdef,p.proconfig,p.proacl,
 encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex') actual
 from old_expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
), routines as materialized (
 select e.*,p.oid,p.proowner,p.prosecdef,p.proconfig,p.proacl,
 encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex') actual,
 case when p.oid is not null then pg_get_functiondef(p.oid) end definition
 from new_expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
), inventory as materialized (
 select jsonb_build_object('tables',(
 select jsonb_agg(jsonb_build_object('table',c.relname,'owner',c.relowner,'rls',c.relrowsecurity,'force',c.relforcerowsecurity,'acl',c.relacl,
 'columns',(select jsonb_agg(jsonb_build_array(a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attacl,pg_get_expr(d.adbin,d.adrelid)) order by a.attnum)
 from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
 'constraints',(select jsonb_agg(jsonb_build_array(k.conname,pg_get_constraintdef(k.oid),k.convalidated) order by k.conname) from pg_constraint k where k.conrelid=c.oid),
 'indexes',(select jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready) order by i.indexrelid) from pg_index i where i.indrelid=c.oid),
 'policies',(select jsonb_agg(to_jsonb(p) order by p.polname) from pg_policy p where p.polrelid=c.oid),
 'triggers',(select jsonb_agg(jsonb_build_array(pg_get_triggerdef(t.oid),t.tgenabled) order by t.tgname) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal and t.tgname<>'guest_confirmation_intent_017')) order by c.relname)
 from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and c.relname<>'guest_order_confirmations'),
 'functions',(select jsonb_agg(jsonb_build_array(p.oid::regprocedure::text,p.proowner,p.prosecdef,p.proconfig,p.proacl,p.prosrc) order by p.oid)
 from pg_proc p where p.pronamespace='public'::regnamespace and p.proname not like 'guest_confirmation_%_017'),
 'defaults',(select jsonb_agg(to_jsonb(a) order by a.oid) from pg_default_acl a)) value
), data_rows as materialized (
 select 'orders' name,to_jsonb(t) value from (select * from public.orders order by id limit 100001) t union all
 select 'claims' name,to_jsonb(t) value from (select * from public.guest_order_claims order by id limit 100001) t union all
 select 'items' name,to_jsonb(t) value from (select * from public.order_items order by id limit 100001) t union all
 select 'components' name,to_jsonb(t) value from (select * from public.order_item_components order by id limit 100001) t union all
 select 'payments' name,to_jsonb(t) value from (select * from public.payments order by id limit 100001) t union all
 select 'inventory' name,to_jsonb(t) value from (select * from public.inventory_movements order by id limit 100001) t union all
 select 'variants' name,to_jsonb(t) value from (select * from public.product_variants order by id limit 100001) t union all
 select 'history' name,to_jsonb(t) value from (select * from public.order_status_history order by id limit 100001) t union all
 select 'audit' name,to_jsonb(t) value from (select * from public.admin_audit_logs order by id limit 100001) t
), fingerprints as (
 select n.name,count(r.value) row_count,count(r.value)<=100000 complete,
 case when count(r.value)<=100000 then encode(sha256(convert_to(coalesce(jsonb_agg(r.value order by r.value->>'id') filter(where r.value is not null),'[]')::text,'UTF8')),'hex') end fingerprint
 from (values ('orders'),('claims'),('items'),('components'),('payments'),('inventory'),('variants'),('history'),('audit')) n(name) left join data_rows r on r.name=n.name group by n.name
), outbox as (select c.* from pg_class c where c.oid=to_regclass('public.guest_order_confirmations')),
 triggers as (select t.*,pg_get_triggerdef(t.oid) definition from pg_trigger t where not t.tgisinternal
 and t.tgname in ('guest_confirmation_intent_017','guest_confirmation_guard_017','guest_confirmation_no_truncate_017'))
select jsonb_build_object('phase','POST','server_version',current_setting('server_version'),'role',current_user,'timezone',current_setting('TimeZone'),
 'install_state',case when not exists(select 1 from outbox) and not exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_confirmation_%_017') and not exists(select 1 from triggers) then 'absent'
 when exists(select 1 from outbox) and (select count(*) from routines where oid is not null)=16 and (select count(*) from triggers)=3 then 'installed' else 'PARTIAL_NO_GO' end,
 'exact_definitions_match',coalesce((select bool_and(oid is not null and actual=hash) from old_routines),false)
 and coalesce((select bool_and(oid is not null and actual=hash) from routines),false)
 and (select count(*) from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_confirmation_%_017')=16,
 'new_name_count',(select count(*) from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_confirmation_%_017'),
 'release016',(select jsonb_agg(jsonb_build_object('signature',signature,'matches',actual=hash,'hash',actual,'owner',proowner::regrole::text,'mode',prosecdef,'configuration',proconfig,'acl',proacl) order by signature) from old_routines),
 'new_functions',(select jsonb_agg(jsonb_build_object('signature',r.signature,'hash',r.actual,'definition',r.definition,'owner',r.proowner::regrole::text,'mode',r.prosecdef,'configuration',r.proconfig,'acl',r.proacl,
 'effective_execute',(select jsonb_object_agg(role,has_function_privilege(role,r.oid,'EXECUTE')) from unnest(array['anon','authenticated','service_role']) role),
 'security_matches',r.oid is not null and r.proowner='postgres'::regrole and r.prosecdef=r.rpc
 and r.proconfig=case when r.rpc then array['search_path=""','lock_timeout=5s'] else array['search_path=""'] end
 and not exists(select 1 from aclexplode(coalesce(r.proacl,acldefault('f',r.proowner))) a where a.grantee not in ('postgres'::regrole,case when r.rpc then 'service_role'::regrole else 'postgres'::regrole end))
 and not has_function_privilege('anon',r.oid,'EXECUTE') and not has_function_privilege('authenticated',r.oid,'EXECUTE') and has_function_privilege('service_role',r.oid,'EXECUTE')=r.rpc) order by r.signature) from routines r),
 'outbox_security',jsonb_build_object('exists',exists(select 1 from outbox),'safe',coalesce((select c.relowner='postgres'::regrole and c.relrowsecurity and not c.relforcerowsecurity
 and not exists(select 1 from pg_policy p where p.polrelid=c.oid)
 and not exists(select 1 from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>'postgres'::regrole)
 and not exists(select 1 from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and a.attacl is not null)
 and not exists(select 1 from unnest(array['anon','authenticated','service_role']) role cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) privilege where has_table_privilege(role,c.oid,privilege)) from outbox c),false),
 'explicit_acl',(select relacl from outbox),
 'columns',(select jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attacl,pg_get_expr(d.adbin,d.adrelid)) order by a.attnum)
 from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=to_regclass('public.guest_order_confirmations') and a.attnum>0 and not a.attisdropped),
 'constraints',(select jsonb_agg(jsonb_build_array(k.conname,pg_get_constraintdef(k.oid),k.convalidated) order by k.conname) from pg_constraint k where k.conrelid=to_regclass('public.guest_order_confirmations')),
 'indexes',(select jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready) order by i.indexrelid) from pg_index i where i.indrelid=to_regclass('public.guest_order_confirmations'))),
 'new_triggers',(select coalesce(jsonb_agg(jsonb_build_object('definition',definition,'enabled',tgenabled,'kind',tgtype,'function',tgfoid::regprocedure::text,'matches',tgenabled='O' and tgqual is null and tgnargs=0 and (case tgname when 'guest_confirmation_intent_017' then tgrelid='public.orders'::regclass and tgtype=5 and tgfoid=to_regprocedure('public.guest_confirmation_intent_017()') when 'guest_confirmation_guard_017' then tgrelid=to_regclass('public.guest_order_confirmations') and tgtype=27 and tgfoid=to_regprocedure('public.guest_confirmation_guard_017()') when 'guest_confirmation_no_truncate_017' then tgrelid=to_regclass('public.guest_order_confirmations') and tgtype=34 and tgfoid=to_regprocedure('public.guest_confirmation_guard_017()') else false end)) order by tgname),'[]') from triggers),
 'existing_object_fingerprint',(select encode(sha256(convert_to(value::text,'UTF8')),'hex') from inventory),
 'business_fingerprints',(select jsonb_agg(to_jsonb(f) order by name) from fingerprints f),
 'outbox_counts',(select jsonb_build_object('total',count(*),'recoverable',count(*) filter(where ciphertext is not null),'attempted',count(*) filter(where attempt_count>0)) from public.guest_order_confirmations),
 'authorization',jsonb_build_object('eligible_canonical_admin_count',(select count(distinct ur.user_id) from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles p on p.id=ur.user_id join public.role_permissions rp on rp.role_id=r.id join public.permissions pe on pe.id=rp.permission_id where ur.active and r.active and r.key='admin' and p.status='Active' and pe.key='*'),
 'owner_read_lock_privileges',(select bool_and(has_table_privilege('postgres','public.'||t,'SELECT') and has_any_column_privilege('postgres','public.'||t,'UPDATE')) from unnest(array['user_roles','roles','profiles','role_permissions','permissions']) t)),
 'browser_privileged_inheritance',(select coalesce(jsonb_agg(jsonb_build_array(b.rolname,r.rolname)),'[]') from pg_roles b cross join pg_roles r where b.rolname in ('anon','authenticated') and (r.rolname in ('postgres','service_role') or r.rolsuper or r.rolbypassrls or r.rolcreaterole) and (b.oid=r.oid or pg_has_role(b.oid,r.oid,'USAGE') or pg_has_role(b.oid,r.oid,'SET'))),
 'audit_protection',(select jsonb_agg(jsonb_build_object('trigger',pg_get_triggerdef(t.oid),'enabled',t.tgenabled,'function',pg_get_functiondef(t.tgfoid),'owner',p.proowner::regrole::text,'mode',p.prosecdef,'configuration',p.proconfig,'acl',p.proacl)) from pg_trigger t join pg_proc p on p.oid=t.tgfoid where t.tgrelid='public.admin_audit_logs'::regclass and t.tgname='admin_audit_logs_immutable')
) as guest_confirmation017_verification;
rollback;
