-- Release 015 PRE/POST diagnostic. Run the ENTIRE file as postgres in a fresh
-- Supabase SQL Editor query, only when read-only execution is separately authorized.
-- One JSON result: seo_release015_verification. Ends with ROLLBACK.
-- No RPC/helper invocation, writer call, role switch, DDL, DML or repairs.
-- Requires the independently verified SEO/audit/RBAC tables; use the full
-- seo-settings-readonly-verification.sql for missing-object/security diagnosis.
-- Before installation: install_state=not_installed, both exact functions absent.
-- After installation: both functions present and security_matches true, no extra
-- overloads. Compare existing_object_fingerprint and data_fingerprints to PRE.
-- Counts/data should remain unchanged: the migration does not populate SEO/audit.
-- Never compare a disposable fixture fingerprint to a production fingerprint.
-- Full definitions are internal security evidence; no business content or actors
-- are returned, but inspect unexpected source literals before sharing output.
begin transaction isolation level repeatable read read only;
with expected(signature) as (
  values ('public.seo_snapshot_015(uuid,text)'),
    ('public.update_seo_page_015(text,jsonb,jsonb,uuid,text,text)')
), functions as materialized (
  select e.signature,p.* from expected e left join pg_catalog.pg_proc p on p.oid=pg_catalog.to_regprocedure(e.signature)
), existing_objects as materialized (
  select pg_catalog.jsonb_build_object(
    'tables',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'name',c.relname,'owner',c.relowner,'RLS',c.relrowsecurity,'FORCE_RLS',c.relforcerowsecurity,'acl',c.relacl,
      'columns',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(a.attnum,a.attname,pg_catalog.format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attacl,
        pg_catalog.pg_get_expr(d.adbin,d.adrelid,false)) order by a.attnum)
        from pg_catalog.pg_attribute a left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
      'constraints',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(k.conname,pg_catalog.pg_get_constraintdef(k.oid,false),k.convalidated)
        order by k.conname) from pg_catalog.pg_constraint k where k.conrelid=c.oid),
      'indexes',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(pg_catalog.pg_get_indexdef(i.indexrelid),i.indisvalid,i.indisready,i.indislive)
        order by i.indexrelid) from pg_catalog.pg_index i where i.indrelid=c.oid),
      'policies',(select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(p) order by p.polname) from pg_catalog.pg_policy p where p.polrelid=c.oid),
      'triggers',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(pg_catalog.pg_get_triggerdef(t.oid,false),t.tgenabled)
        order by t.tgname) from pg_catalog.pg_trigger t where t.tgrelid=c.oid)) order by c.relname)
      from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname in ('seo_settings','admin_audit_logs','profiles','roles','user_roles','role_permissions','permissions')),
    'helpers',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(p.oid::regprocedure::text,pg_catalog.pg_get_functiondef(p.oid),p.proowner,p.proacl,p.proconfig)
      order by p.oid) from pg_catalog.pg_proc p where p.oid in (
        pg_catalog.to_regprocedure('public.set_updated_at()'),pg_catalog.to_regprocedure('public.has_permission(text)'),
        pg_catalog.to_regprocedure('public.protect_admin_audit_log()'),pg_catalog.to_regprocedure('auth.role()'))),
    'schema_acls',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(n.nspname,n.nspowner,n.nspacl) order by n.nspname)
      from pg_catalog.pg_namespace n where n.nspname in ('public','auth')),
    'default_acls',(select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(d) order by d.oid) from pg_catalog.pg_default_acl d)) as value
), seo_rows as materialized (
  select pg_catalog.to_jsonb(s)||pg_catalog.jsonb_build_object(
    'created_at',pg_catalog.to_char(s.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    'updated_at',pg_catalog.to_char(s.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) as value
  from public.seo_settings s
), seo_audit as materialized (
  select pg_catalog.to_jsonb(a)||pg_catalog.jsonb_build_object(
    'created_at',pg_catalog.to_char(a.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) as value
  from public.admin_audit_logs a where a.resource='seo_settings' or a.action like 'seo.%' or a.permission_key='seo.manage'
)
select pg_catalog.jsonb_build_object(
  'captured_at',pg_catalog.transaction_timestamp(),'execution_role',current_user,
  'transaction_contract_satisfied',1 / (current_user='postgres' and current_setting('transaction_read_only')::boolean
    and current_setting('transaction_isolation')='repeatable read')::integer=1,
  'install_state',case (select count(*) from functions where oid is not null) when 0 then 'not_installed' when 2 then 'both_exact_signatures_present' else 'partial_or_drift' end,
  'new_name_overload_count',(select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('seo_snapshot_015','update_seo_page_015')),
  'functions',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('signature',f.signature,'exists',f.oid is not null,
    'owner',pg_catalog.pg_get_userbyid(f.proowner),'security_invoker',not f.prosecdef,'configuration',f.proconfig,
    'definition',case when f.oid is not null then pg_catalog.pg_get_functiondef(f.oid) end,
    'security_matches',case when f.oid is not null then f.proowner='postgres'::regrole and not f.prosecdef
      and f.proconfig=array['search_path=""']::text[]
      and not exists(select 1 from pg_catalog.aclexplode(coalesce(f.proacl,pg_catalog.acldefault('f',f.proowner))) a
        where a.grantee not in ('postgres'::regrole,'service_role'::regrole) or a.is_grantable)
      and not pg_catalog.has_function_privilege('anon',f.oid,'EXECUTE')
      and not pg_catalog.has_function_privilege('authenticated',f.oid,'EXECUTE')
      and pg_catalog.has_function_privilege('service_role',f.oid,'EXECUTE') end,
    'acl_entries',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantor',pg_catalog.pg_get_userbyid(a.grantor),
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from pg_catalog.aclexplode(coalesce(f.proacl,pg_catalog.acldefault('f',f.proowner))) a),
    'effective_execute',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.name,
      'execute',case when f.oid is not null then pg_catalog.has_function_privilege(r.name,f.oid,'EXECUTE') end) order by r.name)
      from (values('anon'),('authenticated'),('service_role')) r(name))) order by f.signature) from functions f),
  'existing_object_fingerprint',(select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(value::text,'UTF8')),'hex') from existing_objects),
  'counts',pg_catalog.jsonb_build_object('seo_total',(select count(*) from public.seo_settings),
    'seo_active',(select count(*) from public.seo_settings where active),
    'seo_inactive',(select count(*) from public.seo_settings where not active),'seo_audit_total',(select count(*) from seo_audit)),
  'data_fingerprints',pg_catalog.jsonb_build_object(
    'seo',(select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(pg_catalog.jsonb_agg(value order by value->>'id'),'[]'::jsonb)::text,'UTF8')),'hex') from seo_rows),
    'seo_audit',(select pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(coalesce(pg_catalog.jsonb_agg(value order by value->>'id'),'[]'::jsonb)::text,'UTF8')),'hex') from seo_audit)),
  'limitations',pg_catalog.jsonb_build_array('Source/ACL/state comparison only: no function invocation or HTTP authorization verification.',
    'Existing-object hash is same-database PRE/POST evidence, not a cross-version catalog approval.',
    'Other administrative activity may legitimately change data fingerprints; investigate differences, never repair automatically.',
    'The original SEO-specific full diagnostic remains required for full security/authorization prerequisite review.')
) as seo_release015_verification;
rollback;
