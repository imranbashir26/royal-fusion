-- Release 016 POST: standalone read-only diagnostic, manual execution only.
-- Run the ENTIRE file as postgres in Supabase SQL Editor; return one JSON cell.
-- Do not invoke any writer. No business values, token hashes or personal IDs returned.
-- Compare existing_object_fingerprint and ALL complete data_fingerprints PRE vs POST.
-- PRE requires no consumed claims, no new functions, exact predecessors, verified-contact
-- column/locking privileges and no browser inheritance. POST requires 4 new functions,
-- exact definitions/security, 2 enabled evidence triggers and unchanged inventories.
-- Any incomplete fingerprint, unexpected object, mismatch or SQL error is NO-GO.
-- Save original 5 affected function definitions + ACLs privately before installation.
begin transaction isolation level repeatable read read only;
with expected(signature,pre_hash,post_hash,definer,rpc,is_new) as (values
 ('public.checkout_snapshot_write_guard_013()','97138bfa1f332bf905f6ff165ea7b44b849ec4de89c04700c185ef8b6ab3fbcd','0f87432410b8b67e782b5501cefe4ca1cac9c014e6bcbf8583b604185a2ce98b',false,false,false),
 ('public.fulfillment_v2_snapshot_014(uuid)','1d8205990507f4837643a0663cecae608ac72a6cd4153e446ec79dd476353874','256d709ffb8422634a954a8ed17bc246acb54af1d29fb024e5be5da16665ea32',true,false,false),
 ('public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)','208bbe27cba29dd3ce567672e3b7f2888dedbe0b828962650b0ddd582a77916e','0b3185576644c601e19d49e3c542d40591423e0105b3dd6ff4fe2aeb2e3dbffa',true,false,false),
 ('public.guard_v1_confirmation_007()','c600688f6176d86b9085ba966309323fd5c52001a2914ed4f09b566e924b61d3','1ee419f33b2bcd5390275f617f0f6b69ae6614a1312fb5f9cd18522e3dc71985',false,false,false),
 ('public.apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)','89ed0d10e8307513453b8b91ee036b38765d2b183599cb3fa3e7eb216d112912','86510016a07b90bf8adceb934f4d9669f0d774ff2bc9a373eacd83dfc6eec73c',true,false,false),
 ('public.guest_order_original_customer_016(uuid,uuid)',null,'f8421f19da7ea1858c99bb2b1f2a696f5ce0a5efda561c7b261b29ea54b4a626',false,false,true),
 ('public.guest_order_claim_evidence_guard_016()',null,'a226dd956b649b237cb233577398a1fe0aadf03556ff4abe660f1c2a9a0da08e',false,false,true),
 ('public.issue_guest_order_claim_016(uuid,text,text)',null,'6750a67f21636768af8ca2fbd3d08a6eecd6e73aa3c44fafe91b54980d98ef14',true,true,true),
 ('public.claim_guest_order_016(text,uuid,text)',null,'55957cf144ad8c641d7d8f859753286e963ae4bba814a5c88597f03ef360b90e',true,true,true)
), routines as materialized (
 select e.*,p.oid,p.proowner,p.prosecdef,p.proconfig,p.proacl,
  case when p.oid is not null then pg_get_functiondef(p.oid) end definition,
  encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex') body_hash
 from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
), inventory as materialized (
 select jsonb_build_object(
 'tables',(select jsonb_agg(jsonb_build_object('table',c.oid::regclass::text,'owner',c.relowner::regrole::text,
  'rls',c.relrowsecurity,'force_rls',c.relforcerowsecurity,'acl',c.relacl,
  'columns',(select jsonb_agg(jsonb_build_array(a.attnum,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attacl,pg_get_expr(d.adbin,d.adrelid)) order by a.attnum)
   from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
  'constraints',(select jsonb_agg(jsonb_build_array(k.conname,pg_get_constraintdef(k.oid),k.convalidated) order by k.conname) from pg_constraint k where k.conrelid=c.oid),
  'indexes',(select jsonb_agg(jsonb_build_array(pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready) order by i.indexrelid) from pg_index i where i.indrelid=c.oid),
  'policies',(select jsonb_agg(to_jsonb(p) order by p.polname) from pg_policy p where p.polrelid=c.oid),
  'original_triggers',(select jsonb_agg(jsonb_build_array(pg_get_triggerdef(t.oid),t.tgenabled) order by t.tgname) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal and t.tgname not in ('guest_order_claims_evidence_016','guest_order_claims_no_truncate_016')))
  order by c.relname) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'),
 'unchanged_functions',(select jsonb_agg(jsonb_build_array(p.oid::regprocedure::text,p.proowner,p.proconfig,p.proacl,p.prosecdef,p.prosrc) order by p.oid)
  from pg_proc p where p.pronamespace='public'::regnamespace and not exists(select 1 from routines r where r.oid=p.oid)),
 'modified_function_attributes',(select jsonb_agg(jsonb_build_array(signature,proowner,prosecdef,proconfig,proacl) order by signature) from routines where not is_new),
 'defaults',(select jsonb_agg(to_jsonb(d) order by d.oid) from pg_default_acl d)) value
), data_rows as materialized (
 select 'orders' name,to_jsonb(t) value from (select * from public.orders order by id limit 100001) t union all
 select 'claims',to_jsonb(t) from (select * from public.guest_order_claims order by id limit 100001) t union all
 select 'items',to_jsonb(t) from (select * from public.order_items order by id limit 100001) t union all
 select 'components',to_jsonb(t) from (select * from public.order_item_components order by id limit 100001) t union all
 select 'payments',to_jsonb(t) from (select * from public.payments order by id limit 100001) t union all
 select 'inventory',to_jsonb(t) from (select * from public.inventory_movements order by id limit 100001) t union all
 select 'variants',to_jsonb(t) from (select * from public.product_variants order by id limit 100001) t union all
 select 'history',to_jsonb(t) from (select * from public.order_status_history order by id limit 100001) t union all
 select 'audit',to_jsonb(t) from (select * from public.admin_audit_logs order by id limit 100001) t
), fingerprints as (
 select names.name,count(r.value) row_count,count(r.value)<=100000 complete,
 case when count(r.value)<=100000 then encode(sha256(convert_to(coalesce(jsonb_agg(r.value order by r.value->>'id') filter(where r.value is not null),'[]')::text,'UTF8')),'hex') end fingerprint
 from (values('orders'),('claims'),('items'),('components'),('payments'),('inventory'),('variants'),('history'),('audit')) names(name)
 left join data_rows r on r.name=names.name group by names.name
)
select jsonb_build_object(
 'phase','POST','server_version',current_setting('server_version'),'role',current_user,
 'install_state',case (select count(*) from routines where is_new and oid is not null) when 0 then 'not_installed' when 4 then 'all_four_functions_present' else 'PARTIAL_NO_GO' end,
 'exact_definitions_match',coalesce((select bool_and(case when 'POST'='PRE' then
  case when is_new then oid is null else body_hash=pre_hash end
  else oid is not null and body_hash=post_hash end) from routines),false),
 'new_function_name_count',(select count(*) from pg_proc where pronamespace='public'::regnamespace and proname in ('guest_order_original_customer_016','guest_order_claim_evidence_guard_016','issue_guest_order_claim_016','claim_guest_order_016')),
 'functions',(select jsonb_agg(jsonb_build_object('signature',r.signature,'exists',r.oid is not null,'owner',r.proowner::regrole::text,
 'security_definer',r.prosecdef,'configuration',r.proconfig,'acl',r.proacl,'body_hash',r.body_hash,'definition',r.definition,
 'effective_execute',(select jsonb_object_agg(role,has_function_privilege(role,r.oid,'EXECUTE')) from unnest(array['anon','authenticated','service_role']) role),
 'PUBLIC_execute',exists(select 1 from aclexplode(coalesce(r.proacl,acldefault('f',r.proowner))) a where a.grantee=0 and a.privilege_type='EXECUTE'),
 'new_security_matches',case when r.is_new and r.oid is not null then r.proowner='postgres'::regrole and r.prosecdef=r.definer
 and r.proconfig=case when r.rpc then array['search_path=""','lock_timeout=5s'] else array['search_path=""'] end
 and not has_function_privilege('anon',r.oid,'EXECUTE') and not has_function_privilege('authenticated',r.oid,'EXECUTE')
 and has_function_privilege('service_role',r.oid,'EXECUTE')=r.rpc
 and not exists(select 1 from aclexplode(coalesce(r.proacl,acldefault('f',r.proowner))) a where a.grantee not in ('postgres'::regrole,case when r.rpc then 'service_role'::regrole else 'postgres'::regrole end)) end) order by signature) from routines r),
 'new_triggers',(select coalesce(jsonb_agg(jsonb_build_object('definition',pg_get_triggerdef(t.oid),'enabled',t.tgenabled) order by t.tgname),'[]') from pg_trigger t
 where t.tgrelid='public.guest_order_claims'::regclass and t.tgname in ('guest_order_claims_evidence_016','guest_order_claims_no_truncate_016')),
 'existing_object_fingerprint',(select encode(sha256(convert_to(value::text,'UTF8')),'hex') from inventory),
 'table_security',(select value->'tables' from inventory),
 'data_fingerprints',(select jsonb_agg(to_jsonb(f) order by name) from fingerprints f),
 'claims',jsonb_build_object('total',(select count(*) from public.guest_order_claims),'consumed',(select count(*) from public.guest_order_claims where used_at is not null),
  'consumed_016',(select count(*) from public.guest_order_claims where used_at is not null and audit_metadata->'contractVersion'='16'::jsonb)),
 'verified_contact_prerequisite',exists(select 1 from pg_attribute where attrelid='auth.users'::regclass and attname='email_confirmed_at' and atttypid='timestamptz'::regtype and not attisdropped),
 'contact_lock_privileges',has_table_privilege('postgres','auth.users','SELECT') and has_any_column_privilege('postgres','auth.users','UPDATE'),
 'browser_privileged_inheritance',(select coalesce(jsonb_agg(jsonb_build_array(b.rolname,r.rolname)),'[]') from pg_roles b cross join pg_roles r
  where b.rolname in ('anon','authenticated') and b.oid<>r.oid and (r.rolname in ('postgres','service_role') or r.rolsuper or r.rolbypassrls or r.rolcreaterole)
  and (pg_has_role(b.oid,r.oid,'USAGE') or pg_has_role(b.oid,r.oid,'SET'))),
 'evidence_dependencies',(select jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'owner',p.proowner::regrole::text,'security_definer',p.prosecdef,'configuration',p.proconfig,'acl',p.proacl,'definition',pg_get_functiondef(p.oid)) order by p.oid)
 from pg_proc p where p.oid in ('public.protect_guest_order_claim()'::regprocedure,'public.write_auth_security_audit()'::regprocedure,'public.protect_admin_audit_log()'::regprocedure,'public.checkout_snapshot_validate_013()'::regprocedure,'auth.role()'::regprocedure))
) as guest_claim016_verification;
rollback;
