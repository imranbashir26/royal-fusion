-- Royal Fusion SEO Settings: PREPARED diagnostic, NOT a migration or repair.
-- Execute the ENTIRE file in a NEW Supabase SQL Editor query, as postgres.
-- One SELECT result row / one JSON column: seo_settings_verification.
-- Copy/export the COMPLETE JSON (not a screenshot or a truncated cell).
-- BEGIN must be the first command; do not nest this file in another transaction.
-- If execution fails, issue ROLLBACK in that same editor session before retrying.
-- Do not run just the central SELECT outside its READ ONLY transaction.
--
-- Uses only PostgreSQL catalog reads and three fixed SELECT-only data queries.
-- query_to_xml is used ONLY to defer parsing missing/drifted table shapes; none
-- of its SQL is built from stored values, function bodies or user input.
-- NO application function/RPC is invoked, even set_updated_at/has_permission.
-- No role switching, DDL, DML, function creation, UPDATE probe or persistent SET.
-- No profile/user IDs, names, emails, credentials, audit metadata or SEO copy is
-- returned. Authorization data is aggregate-only; SEO route identities are public.
-- Exact deployed function/default/policy definitions are required evidence. Treat
-- the output as internal security material: inspect unexpected definitions for
-- embedded secrets before forwarding it; this script does not redact definitions.
--
-- EXPECTATIONS (historical/release numbers are separate streams):
-- migrations/001_initial_schema.sql: timestamp helper and audit table.
-- migrations/002_launch_schema_foundation.sql: SEO table/columns/checks/unique
-- indexes/timestamp trigger, active public SELECT, backend-only DML, audit/RBAC.
-- release-migrations/001_single_admin_expansion.sql and
-- 003_single_admin_retirement.sql: canonical Admin + wildcard permission resolver,
-- active profile checks, protected authorization relationships and immutable audit.
-- Historical 003_auth_schema_hardening.sql is NOT assumed independently installed:
-- the reviewed release chain installs compatible controls through release 001.
-- release-migrations/004_pre013_legacy_acl_hardening.sql: remove existing browser
-- TRUNCATE/REFERENCES/TRIGGER/MAINTAIN; preserve intended DML, RLS and service ACLs.
-- release-migrations/005_post014_browser_default_acl_hardening.sql: future-table
-- postgres/public default ACLs ONLY; no existing SEO or FUNCTION-default repair.
-- Subsequent catalogue/media/Finder/settings releases do not replace this SEO
-- writer contract. Release 014 settings RPCs do NOT govern SEO or its auditing.
-- See SEO_SETTINGS_ASSESSMENT.md sections 4/9 and PRE013/POST014 hardening docs.
--
-- Expected last observed business state (5 Dec 2026): SEO total/active/inactive=0,
-- SEO-resource audits=0. Counts are observations, not an immutable release gate.
-- Expected security: postgres-owned ordinary table, RLS on/FORCE off, 14 columns;
-- anon/authenticated SELECT only, no browser DML/Dxtm/grant options/column grants;
-- no PUBLIC table rights. Existing service_role grants are NOT normalized to CRUD.
-- has_permission(text): latest release 003 definition, DEFINER, empty search_path,
-- no PUBLIC/anon EXECUTE; authenticated/service_role EXECUTE. No existing SEO RPC
-- is expected. Source/name/catalog dependency matching can discover candidates,
-- but cannot prove the absence of dynamically constructed or remote writers.
-- Mandatory transaction+audit behavior is a FUTURE design, not inferred here.
-- Local validation: native disposable PostgreSQL 17.11; results/instructions are
-- reported with this artifact. Isolated fixture coverage is not production proof.

begin transaction isolation level repeatable read read only;

with recursive
context as materialized (
  select pg_catalog.current_database() as database_name, current_user as execution_role,
    session_user as session_role, pg_catalog.transaction_timestamp() as captured_at,
    pg_catalog.current_setting('server_version') as server_version,
    pg_catalog.current_setting('server_version_num')::integer as server_version_num,
    pg_catalog.current_setting('transaction_read_only')::boolean as read_only,
    pg_catalog.current_setting('transaction_isolation') as isolation_level
),
targets(name, purpose) as (
  values ('seo_settings','seo'), ('admin_audit_logs','audit'),
    ('roles','authorization'), ('permissions','authorization'),
    ('role_permissions','authorization'), ('user_roles','authorization'),
    ('profiles','authorization'), ('auth_bootstrap_state','authorization_dependencies')
),
relations as materialized (
  select wanted.name as target_name, wanted.purpose, c.*, n.nspname as schema_name
  from targets wanted left join pg_catalog.pg_namespace n on n.nspname='public'
  left join pg_catalog.pg_class c on c.relnamespace=n.oid and c.relname=wanted.name
),
columns as materialized (
  select r.target_name, a.*, ty.typtype, ty.typbasetype, tn.nspname as type_schema,
    ty.typname as type_name, pg_catalog.format_type(a.atttypid,a.atttypmod) as formatted_type,
    pg_catalog.pg_get_expr(d.adbin,d.adrelid,false) as default_sql
  from relations r join pg_catalog.pg_attribute a on a.attrelid=r.oid
  join pg_catalog.pg_type ty on ty.oid=a.atttypid
  join pg_catalog.pg_namespace tn on tn.oid=ty.typnamespace
  left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
  where a.attnum>0 and not a.attisdropped
),
roles as materialized (
  select wanted.name as requested_role, r.*
  from (values ('anon'),('authenticated'),('service_role')) wanted(name)
  left join pg_catalog.pg_roles r on r.rolname=wanted.name
),
role_paths(root, role_oid, path) as (
  select r.oid, r.oid, array[r.oid] from roles r where r.oid is not null
  union all
  select p.root, m.roleid, p.path || m.roleid
  from role_paths p join pg_catalog.pg_auth_members m on m.member=p.role_oid
  where not m.roleid=any(p.path)
),
privilege_names(name, minimum_version) as (
  values ('SELECT',0),('INSERT',0),('UPDATE',0),('DELETE',0),('TRUNCATE',0),
    ('REFERENCES',0),('TRIGGER',0),('MAINTAIN',170000)
),
table_acl as materialized (
  select r.target_name, r.relacl is null as uses_implicit_acl, x.*
  from relations r cross join lateral
    pg_catalog.aclexplode(coalesce(r.relacl,pg_catalog.acldefault('r',r.relowner))) x
),
column_acl as materialized (
  select c.target_name, c.attname as column_name, x.*
  from columns c cross join lateral pg_catalog.aclexplode(c.attacl) x
),
effective_tables as materialized (
  select t.target_name, r.requested_role, p.name as privilege,
    case when t.oid is not null and r.oid is not null
      then pg_catalog.has_table_privilege(r.oid,t.oid,p.name) end as allowed,
    case when t.oid is not null and r.oid is not null
      then pg_catalog.has_table_privilege(r.oid,t.oid,p.name||' WITH GRANT OPTION') end as grantable
  from relations t cross join roles r cross join privilege_names p cross join context ctx
  where ctx.server_version_num>=p.minimum_version
),
effective_columns as materialized (
  select c.target_name, r.requested_role, c.attname as column_name, c.attnum,
    pg_catalog.jsonb_object_agg(p.name,case when r.oid is not null
      then pg_catalog.has_column_privilege(r.oid,c.attrelid,c.attnum,p.name) end order by p.name) as privileges,
    pg_catalog.jsonb_object_agg(p.name,case when r.oid is not null
      then pg_catalog.has_column_privilege(r.oid,c.attrelid,c.attnum,p.name||' WITH GRANT OPTION') end order by p.name) as grant_options
  from columns c cross join roles r
  cross join (values ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(name)
  group by c.target_name,r.requested_role,r.oid,c.attrelid,c.attname,c.attnum
),
relation_visibility as materialized (
  select t.target_name, t.oid is not null as exists,
    coalesce(t.relkind in ('r','p') and pg_catalog.has_table_privilege(invoker.oid,t.oid,'SELECT')
      and (not t.relrowsecurity or invoker.rolsuper or invoker.rolbypassrls
        or (invoker.oid=t.relowner and not t.relforcerowsecurity)),false) as unrestricted
  from relations t join pg_catalog.pg_roles invoker on invoker.rolname=current_user
),
required_columns(target_name,column_name,expected_type) as (
  values ('seo_settings','page_key','text'),('seo_settings','route_path','text'),
    ('seo_settings','active','boolean'),('seo_settings','updated_at','timestamp with time zone'),
    ('admin_audit_logs','admin_id','uuid'),('admin_audit_logs','action','text'),
    ('admin_audit_logs','resource','text'),('admin_audit_logs','permission_key','text'),
    ('admin_audit_logs','request_id','text'),('permissions','id','uuid'),
    ('permissions','key','text'),('permissions','description','text'),
    ('roles','id','uuid'),('roles','key','text'),('roles','active','boolean'),
    ('role_permissions','role_id','uuid'),('role_permissions','permission_id','uuid'),
    ('user_roles','user_id','uuid'),('user_roles','role_id','uuid'),('user_roles','active','boolean'),
    ('profiles','id','uuid'),('profiles','status','status')
),
data_shape as materialized (
  select q.*,c.attnum,c.formatted_type,
    coalesce(case when q.expected_type='status' then c.typtype='e' or c.formatted_type in ('text','character varying')
      else c.formatted_type=q.expected_type end,false) as matches
  from required_columns q left join columns c on c.target_name=q.target_name and c.attname=q.column_name
),
-- These are fixed, bounded/redacted SELECTs; no stored statement is evaluated.
data_queries(purpose, required_tables, statement) as (
  values
  ('seo_inventory',array['seo_settings'],$seo$
    select jsonb_build_object(
      'total',count(*),'active',count(*) filter(where active),'inactive',count(*) filter(where not active),
      'route_identity_limit',1000,'route_identities_truncated',count(*)>1000,
      'route_identities',coalesce((select jsonb_agg(jsonb_build_object('page_key',page_key,
        'route_path',route_path,'active',active,'updated_at',updated_at) order by route_path,page_key)
        from (select page_key,route_path,active,updated_at from public.seo_settings order by route_path,page_key limit 1000) q),'[]'::jsonb),
      'unexpected_route_count',count(*) filter(where route_path not in
        ('/','/shop','/collections','/attars','/about','/contact','/privacy-policy','/terms-and-conditions','/shipping-policy','/returns-refunds')),
      'case_insensitive_duplicate_route_groups',(select count(*) from (select lower(route_path)
        from public.seo_settings group by lower(route_path) having count(*)>1) d),
      'case_insensitive_duplicate_key_groups',(select count(*) from (select lower(page_key)
        from public.seo_settings group by lower(page_key) having count(*)>1) d)
    )::text as report from public.seo_settings
  $seo$),
  ('seo_audit_counts',array['admin_audit_logs'],$audit$
    select jsonb_build_object(
      'scope','resource=seo_settings OR action LIKE seo.% OR permission_key=seo.manage',
      'total_in_scope',count(*),'resource_seo_settings',count(*) filter(where resource='seo_settings'),
      'action_seo_update',count(*) filter(where action='seo.update'),
      'permission_seo_manage',count(*) filter(where permission_key='seo.manage'),
      'missing_request_id',count(*) filter(where request_id is null or btrim(request_id)=''),
      'null_actor',count(*) filter(where admin_id is null),'distinct_actor_count',count(distinct admin_id)
    )::text as report from public.admin_audit_logs
    where resource='seo_settings' or action like 'seo.%' or permission_key='seo.manage'
  $audit$),
  ('authorization_summary',array['permissions','roles','role_permissions','user_roles','profiles'],$auth$
    select jsonb_build_object(
      'permission_definitions',(select coalesce(jsonb_agg(jsonb_build_object('key',key,'description',description) order by key),'[]')
        from public.permissions where key in ('*','seo.manage','audit.read')),
      'permission_role_bindings',(select coalesce(jsonb_agg(jsonb_build_object('role_key',r.key,'role_active',r.active,
        'permission_key',p.key) order by r.key,p.key),'[]') from public.roles r
        join public.role_permissions rp on rp.role_id=r.id join public.permissions p on p.id=rp.permission_id
        where p.key in ('*','seo.manage','audit.read')),
      'canonical_admin_role_count',(select count(*) from public.roles where key='admin'),
      'active_canonical_admin_role_count',(select count(*) from public.roles where key='admin' and active),
      'active_admin_wildcard_binding_count',(select count(*) from public.roles r
        join public.role_permissions rp on rp.role_id=r.id join public.permissions p on p.id=rp.permission_id
        where r.key='admin' and r.active and p.key='*'),
      'active_admin_assignment_count',(select count(*) from public.user_roles ur join public.roles r on r.id=ur.role_id
        where ur.active and r.active and r.key='admin'),
      'eligible_canonical_actor_count',(select count(distinct ur.user_id) from public.user_roles ur
        join public.roles r on r.id=ur.role_id join public.profiles pr on pr.id=ur.user_id
        join public.role_permissions rp on rp.role_id=r.id join public.permissions p on p.id=rp.permission_id
        where ur.active and r.active and r.key='admin' and pr.status::text='Active' and p.key='*'),
      'active_admin_assignments_without_active_profile',(select count(*) from public.user_roles ur
        join public.roles r on r.id=ur.role_id left join public.profiles pr on pr.id=ur.user_id
        where ur.active and r.active and r.key='admin' and (pr.id is null or pr.status::text<>'Active')),
      'active_legacy_role_assignment_count',(select count(*) from public.user_roles ur join public.roles r on r.id=ur.role_id
        where ur.active and r.active and r.key in ('owner_admin','shop_manager','order_manager','content_editor','blog_writer'))
    )::text as report
  $auth$)
),
data_readiness as materialized (
  select q.*,not exists(select 1 from pg_catalog.unnest(q.required_tables) t(name)
    left join relation_visibility v on v.target_name=t.name where not coalesce(v.unrestricted,false))
    and not exists(select 1 from data_shape s where s.target_name=any(q.required_tables) and not s.matches) as ready
  from data_queries q
),
data_xml as materialized (
  select q.purpose,q.ready,case when q.ready then pg_catalog.query_to_xml(q.statement,false,false,'')
    else xmlparse(document '<table/>') end as payload from data_readiness q
),
data_reports as materialized (
  select q.purpose,q.ready,x.report::jsonb as report from data_xml q
  left join lateral xmltable('/table/row' passing q.payload columns report text path 'report') x on true
),
expected_functions(signature) as (
  values ('public.set_updated_at()'),('public.has_permission(text)'),('public.protect_admin_audit_log()'),
    ('auth.uid()'),('auth.role()')
),
seo_routine_candidates as materialized (
  select p.oid,pg_catalog.jsonb_build_object(
    'name_matches',p.proname ~* 'seo|search_engine',
    'source_mentions_relation',p.prosrc ~* '(^|[^a-z0-9_])seo_settings([^a-z0-9_]|$)',
    'catalog_relation_dependency',exists(select 1 from pg_catalog.pg_depend d
      where d.classid='pg_catalog.pg_proc'::regclass and d.objid=p.oid
        and d.refclassid='pg_catalog.pg_class'::regclass
        and d.refobjid in(select oid from relations where target_name='seo_settings'))) as discovery
  from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.prokind in ('f','p') and (
    p.proname ~* 'seo|search_engine' or p.prosrc ~* '(^|[^a-z0-9_])seo_settings([^a-z0-9_]|$)'
    or exists(select 1 from pg_catalog.pg_depend d where d.classid='pg_catalog.pg_proc'::regclass
      and d.objid=p.oid and d.refclassid='pg_catalog.pg_class'::regclass
      and d.refobjid in(select oid from relations where target_name='seo_settings')))
),
function_seeds as materialized (
  select p.oid from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where p.prokind in ('f','p') and (
    (n.nspname='public' and p.proname in ('set_updated_at','has_permission','protect_admin_audit_log'))
    or p.oid in(select pg_catalog.to_regprocedure(signature) from expected_functions)
    or p.oid in(select oid from seo_routine_candidates)
    or p.oid in(select tgfoid from pg_catalog.pg_trigger where tgrelid in(select oid from relations))
    or p.oid in(select d.refobjid from pg_catalog.pg_depend d where d.refclassid='pg_catalog.pg_proc'::regclass and (
      (d.classid='pg_catalog.pg_policy'::regclass and d.objid in(select oid from pg_catalog.pg_policy where polrelid in(select oid from relations)))
      or (d.classid='pg_catalog.pg_attrdef'::regclass and d.objid in(select oid from pg_catalog.pg_attrdef where adrelid in(select oid from relations)))
      or (d.classid='pg_catalog.pg_constraint'::regclass and d.objid in(select oid from pg_catalog.pg_constraint where conrelid in(select oid from relations)))))
  )
),
function_oids(oid) as (
  select oid from function_seeds
  union
  select d.refobjid from function_oids f join pg_catalog.pg_depend d
    on d.classid='pg_catalog.pg_proc'::regclass and d.objid=f.oid and d.refclassid='pg_catalog.pg_proc'::regclass
  join pg_catalog.pg_proc p on p.oid=d.refobjid join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where p.prokind in ('f','p') and n.nspname in ('public','auth')
),
functions as materialized (
  select p.*,n.nspname as schema_name,l.lanname as language_name
  from function_oids f join pg_catalog.pg_proc p on p.oid=f.oid
  join pg_catalog.pg_namespace n on n.oid=p.pronamespace join pg_catalog.pg_language l on l.oid=p.prolang
),
function_reports as materialized (
  select f.oid,pg_catalog.jsonb_build_object(
    'signature',f.oid::regprocedure::text,'schema',f.schema_name,'name',f.proname,
    'kind',f.prokind,'identity_arguments',pg_catalog.pg_get_function_identity_arguments(f.oid),
    'arguments_with_defaults',pg_catalog.pg_get_function_arguments(f.oid),'result',pg_catalog.pg_get_function_result(f.oid),
    'owner',pg_catalog.pg_get_userbyid(f.proowner),'language',f.language_name,
    'security_mode',case when f.prosecdef then 'DEFINER' else 'INVOKER' end,
    'configuration',f.proconfig,'configured_search_path',(select substr(v,13) from pg_catalog.unnest(f.proconfig) v where v like 'search_path=%'),
    'search_path_uses_session_default',not exists(select 1 from pg_catalog.unnest(f.proconfig) v where v like 'search_path=%'),
    'volatility',f.provolatile,'strict',f.proisstrict,'leakproof',f.proleakproof,'parallel',f.proparallel,
    'definition',pg_catalog.pg_get_functiondef(f.oid),'stored_acl',f.proacl::text,
    'acl_source',case when f.proacl is null then 'implicit_function_default' else 'stored_function_acl' end,
    'acl_entries',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'grantor',pg_catalog.pg_get_userbyid(a.grantor),
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from pg_catalog.aclexplode(coalesce(f.proacl,pg_catalog.acldefault('f',f.proowner))) a),'[]'::jsonb),
    'PUBLIC_execute',exists(select 1 from pg_catalog.aclexplode(coalesce(f.proacl,pg_catalog.acldefault('f',f.proowner))) a
      where a.grantee=0 and a.privilege_type='EXECUTE'),
    'effective_execute',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.requested_role,
      'exists',r.oid is not null,'execute',case when r.oid is not null then pg_catalog.has_function_privilege(r.oid,f.oid,'EXECUTE') end,
      'grantable',case when r.oid is not null then pg_catalog.has_function_privilege(r.oid,f.oid,'EXECUTE WITH GRANT OPTION') end,
      'schema_usage',case when r.oid is not null then pg_catalog.has_schema_privilege(r.oid,f.pronamespace,'USAGE') end)
      order by r.requested_role) from roles r),
    'catalog_function_dependencies',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'referenced',pg_catalog.pg_describe_object(d.refclassid,d.refobjid,d.refobjsubid),'dependency_type',d.deptype)
      order by d.refclassid,d.refobjid,d.refobjsubid) from pg_catalog.pg_depend d
      where d.classid='pg_catalog.pg_proc'::regclass and d.objid=f.oid),'[]'::jsonb)
  ) as report from functions f
),
default_creators as materialized (
  select r.oid,r.rolname from pg_catalog.pg_roles r where r.rolname='postgres'
    or r.oid in(select defaclrole from pg_catalog.pg_default_acl where defaclobjtype='f')
),
future_function_acl as materialized (
  select creator.oid as creator_oid,creator.rolname as creator_name,a.*
  from default_creators creator cross join lateral pg_catalog.aclexplode(
    coalesce((select d.defaclacl from pg_catalog.pg_default_acl d where d.defaclrole=creator.oid and d.defaclnamespace=0 and d.defaclobjtype='f'),
      pg_catalog.acldefault('f',creator.oid)) ||
    coalesce((select d.defaclacl from pg_catalog.pg_default_acl d join pg_catalog.pg_namespace n on n.oid=d.defaclnamespace
      where d.defaclrole=creator.oid and n.nspname='public' and d.defaclobjtype='f'),'{}'::aclitem[])) a
),
seo_expected_columns(name,type_name) as (
  values ('id','uuid'),('page_key','text'),('route_path','text'),('title','text'),('description','text'),
    ('canonical_url','text'),('robots','text'),('og_title','text'),('og_description','text'),
    ('og_image_cloudinary_public_id','text'),('og_image_secure_url','text'),('active','boolean'),
    ('created_at','timestamp with time zone'),('updated_at','timestamp with time zone')
)
select pg_catalog.jsonb_build_object(
  'diagnostic','Royal Fusion SEO Settings read-only verification v1',
  'context',(select pg_catalog.to_jsonb(c) from context c),
  -- Fail rather than report success if a caller ran only SELECT or nested this
  -- file inside an incompatible transaction. No application function is called.
  'transaction_contract_satisfied',(select 1 / (read_only and isolation_level='repeatable read')::integer=1 from context),
  'scope','Security catalog and aggregate inventory only; no repair, application function invocation or Release 014 SEO guarantee.',
  'comparison_expectations',pg_catalog.jsonb_build_object(
    'sources',pg_catalog.jsonb_build_array('migrations/001_initial_schema.sql','migrations/002_launch_schema_foundation.sql',
      'release-migrations/001_single_admin_expansion.sql','release-migrations/003_single_admin_retirement.sql',
      'release-migrations/004_pre013_legacy_acl_hardening.sql','release-migrations/005_post014_browser_default_acl_hardening.sql'),
    'seo_table',pg_catalog.jsonb_build_object('owner','postgres','relkind','r','RLS',true,'FORCE_RLS',false,
      'columns',14,'PUBLIC_table_rights',false,'explicit_browser_column_grants',false,
      'browser_table_rights','SELECT only; no INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN or grant options',
      'service_role','Preserve existing reviewed ALL grants; do not assume normalization from new-table migrations.',
      'policies','rf_seo_public_read SELECT anon/authenticated USING active; rf_seo_admin ALL authenticated USING/WITH CHECK has_permission(seo.manage).',
      'unique_indexes','Primary key id; unique page_key plus lower(page_key) and lower(route_path); all valid/ready/live.',
      'trigger','seo_settings_set_updated_at BEFORE UPDATE FOR EACH ROW, enabled O, public.set_updated_at().'),
    'functions',pg_catalog.jsonb_build_object(
      'has_permission(text)','Release 003 canonical admin + active profile/assignment + wildcard; postgres, stable SQL, DEFINER, empty search_path; PUBLIC/anon execute false; authenticated/service_role true.',
      'set_updated_at()','Historical plpgsql trigger function, INVOKER, new.updated_at=now(), returns new; no function-level search_path pin in Migration 001. PUBLIC EXECUTE may remain from historical defaults; do not invent a denial expectation.',
      'protect_admin_audit_log()','postgres, volatile plpgsql, DEFINER, empty search_path; raises 42501 RF_AUDIT_LOG_IMMUTABLE; no PUBLIC/anon/authenticated execute. Compare actual service ACL against reviewed defaults.',
      'unexpected_overloads','Return every same-named overload; compare to approved exact signatures.',
      'SEO_RPC','None expected; discoveries are candidates, not executed or automatically approved.'),
    'authorization','Canonical active admin + wildcard + active profile; one eligible actor expected after reviewed single-admin retirement. Explicit seo.manage alone is not the current backend admission rule.',
    'audit','postgres/RLS; rf_audit_read authenticated has_permission(audit.read), no browser mutations; admin_audit_logs_immutable BEFORE UPDATE OR DELETE row trigger. This is not a TRUNCATE trigger or proof of atomic SEO auditing.',
    'defaults','Release 005 changes eight future-table browser Dxtm grants only. Reviewed postgres/public TABLES post-state: eight owner privileges and four service_role Dxtm privileges, twelve nondelegable entries, no browser tuples. FUNCTION defaults are separate and preserved. Missing global FUNCTION ACL means built-in owner+PUBLIC EXECUTE; schema defaults add to global ACLs.',
    'last_observed_counts',pg_catalog.jsonb_build_object('date','2026-12-05','seo_total',0,'seo_active',0,'seo_inactive',0,'seo_resource_audits',0),
    'independent_definition_comparison_required',true,'overall_security_approval','NOT ISSUED by this diagnostic'),
  'catalog_checks',pg_catalog.jsonb_build_object(
    'seo_table_exists',exists(select 1 from relations where target_name='seo_settings' and oid is not null),
    'seo_owner_is_postgres',(select pg_catalog.pg_get_userbyid(relowner)='postgres' from relations where target_name='seo_settings'),
    'seo_rls_enabled',(select relrowsecurity from relations where target_name='seo_settings'),
    'seo_force_rls_matches_baseline',(select not relforcerowsecurity from relations where target_name='seo_settings'),
    'seo_column_shape_matches',not exists(select 1 from seo_expected_columns e left join columns c
      on c.target_name='seo_settings' and c.attname=e.name where c.attnum is null or c.formatted_type<>e.type_name or not c.attnotnull)
      and (select count(*)=14 from columns where target_name='seo_settings'),
    'all_seo_indexes_valid_ready_live',exists(select 1 from pg_catalog.pg_index where indrelid=(select oid from relations where target_name='seo_settings'))
      and not exists(select 1 from pg_catalog.pg_index where indrelid=(select oid from relations where target_name='seo_settings') and not(indisvalid and indisready and indislive)),
    'browser_table_mutations_or_grant_options_present',exists(select 1 from effective_tables where target_name='seo_settings'
      and requested_role in ('anon','authenticated') and ((privilege<>'SELECT' and allowed) or grantable)),
    'browser_column_mutations_present',exists(select 1 from effective_columns where target_name='seo_settings'
      and requested_role in ('anon','authenticated') and ((privileges->>'INSERT')::boolean or (privileges->>'UPDATE')::boolean or (privileges->>'REFERENCES')::boolean)),
    'PUBLIC_seo_table_grants_present',exists(select 1 from table_acl where target_name='seo_settings' and grantee=0),
    'PUBLIC_seo_column_grants_present',exists(select 1 from column_acl where target_name='seo_settings' and grantee=0),
    'seo_routine_candidate_count',(select count(*) from seo_routine_candidates)),
  'role_security',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'role',r.requested_role,'exists',r.oid is not null,'superuser',r.rolsuper,'bypass_rls',r.rolbypassrls,
    'inherit',r.rolinherit,'login',r.rolcanlogin,
    'reachable_roles',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',inherited.rolname,
      'privileges_usable_now',pg_catalog.pg_has_role(r.oid,inherited.oid,'USAGE'),
      'membership',pg_catalog.pg_has_role(r.oid,inherited.oid,'MEMBER'),
      'can_set_role',case when ctx.server_version_num>=160000 then pg_catalog.pg_has_role(r.oid,inherited.oid,'SET') end)
      order by inherited.rolname) from pg_catalog.pg_roles inherited where inherited.oid in(select role_oid from role_paths where root=r.oid)),'[]'::jsonb),
    'membership_edges',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'member',pg_catalog.pg_get_userbyid(m.member),'parent',pg_catalog.pg_get_userbyid(m.roleid),
      'grantor',pg_catalog.pg_get_userbyid(m.grantor),'admin_option',m.admin_option,
      'inherit_option',pg_catalog.to_jsonb(m)->'inherit_option','set_option',pg_catalog.to_jsonb(m)->'set_option')
      order by m.member,m.roleid,m.grantor) from pg_catalog.pg_auth_members m
      where m.member in(select role_oid from role_paths where root=r.oid)),'[]'::jsonb))
    order by r.requested_role) from roles r cross join context ctx),
  'schema_security',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('schema',n.nspname,
    'owner',pg_catalog.pg_get_userbyid(n.nspowner),'stored_acl',n.nspacl::text,
    'acl_entries',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantor',pg_catalog.pg_get_userbyid(a.grantor),
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from pg_catalog.aclexplode(coalesce(n.nspacl,pg_catalog.acldefault('n',n.nspowner))) a),
    'effective',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.requested_role,
      'USAGE',case when r.oid is not null then pg_catalog.has_schema_privilege(r.oid,n.oid,'USAGE') end,
      'CREATE',case when r.oid is not null then pg_catalog.has_schema_privilege(r.oid,n.oid,'CREATE') end)
      order by r.requested_role) from roles r)) order by n.nspname)
    from pg_catalog.pg_namespace n where n.nspname in ('public','auth')),
  'tables',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'name',r.target_name,'purpose',r.purpose,'exists',r.oid is not null,'kind',r.relkind,
    'owner',pg_catalog.pg_get_userbyid(r.relowner),'RLS',r.relrowsecurity,'FORCE_RLS',r.relforcerowsecurity,
    'reloptions',r.reloptions,'invoker_unrestricted_count_access',(select unrestricted from relation_visibility where target_name=r.target_name),
    'columns',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('position',c.attnum,'name',c.attname,
      'type',c.formatted_type,'type_schema',c.type_schema,'type_name',c.type_name,'type_kind',c.typtype,
      'not_null',c.attnotnull,'default_sql',c.default_sql,'identity',c.attidentity,'generated',c.attgenerated,
      'enum_labels',case when c.typtype='e' then (select pg_catalog.jsonb_agg(e.enumlabel order by e.enumsortorder)
        from pg_catalog.pg_enum e where e.enumtypid=c.atttypid) end,
      'domain_constraints',case when c.typtype='d' then (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'name',d.conname,'definition',pg_catalog.pg_get_constraintdef(d.oid,false),'validated',d.convalidated)
        order by d.conname) from pg_catalog.pg_constraint d where d.contypid=c.atttypid) end,
      'collation',case when c.attcollation<>0 then c.attcollation::regcollation::text end)
      order by c.attnum) from columns c where c.target_name=r.target_name),'[]'::jsonb),
    'constraints',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',c.conname,'type',c.contype,
      'definition',pg_catalog.pg_get_constraintdef(c.oid,false),'validated',c.convalidated,'deferrable',c.condeferrable,
      'initially_deferred',c.condeferred,'columns',c.conkey,'referenced_table',c.confrelid::regclass::text,
      'referenced_columns',c.confkey,'dependent_index',nullif(c.conindid,0)::regclass::text)
      order by c.conname) from pg_catalog.pg_constraint c where c.conrelid=r.oid),'[]'::jsonb),
    'incoming_foreign_keys',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('source',c.conrelid::regclass::text,
      'name',c.conname,'definition',pg_catalog.pg_get_constraintdef(c.oid,false),'validated',c.convalidated)
      order by c.conrelid,c.conname) from pg_catalog.pg_constraint c where c.contype='f' and c.confrelid=r.oid),'[]'::jsonb),
    'indexes',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',i.indexrelid::regclass::text,
      'definition',pg_catalog.pg_get_indexdef(i.indexrelid),'unique',i.indisunique,'primary',i.indisprimary,
      'exclusion',i.indisexclusion,'valid',i.indisvalid,'ready',i.indisready,'live',i.indislive,
      'nulls_not_distinct',pg_catalog.to_jsonb(i)->'indnullsnotdistinct',
      'expression',pg_catalog.pg_get_expr(i.indexprs,i.indrelid,false),'predicate',pg_catalog.pg_get_expr(i.indpred,i.indrelid,false))
      order by i.indexrelid::regclass::text) from pg_catalog.pg_index i where i.indrelid=r.oid),'[]'::jsonb),
    'policies',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',p.polname,'permissive',p.polpermissive,
      'command',case p.polcmd when '*' then 'ALL' when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' else p.polcmd::text end,
      'roles',(select pg_catalog.jsonb_agg(case when x=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(x)::text end order by x) from pg_catalog.unnest(p.polroles) x),
      'using',pg_catalog.pg_get_expr(p.polqual,p.polrelid,false),'with_check',pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid,false),
      'function_dependencies',coalesce((select pg_catalog.jsonb_agg(d.refobjid::regprocedure::text order by d.refobjid)
        from pg_catalog.pg_depend d where d.classid='pg_catalog.pg_policy'::regclass and d.objid=p.oid and d.refclassid='pg_catalog.pg_proc'::regclass),'[]'::jsonb))
      order by p.polname) from pg_catalog.pg_policy p where p.polrelid=r.oid),'[]'::jsonb),
    'stored_table_acl',r.relacl::text,'table_acl_source',case when r.relacl is null then 'implicit_owner_default' else 'stored_table_acl' end,
    'table_acl_entries',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantor',pg_catalog.pg_get_userbyid(a.grantor),
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from table_acl a where a.target_name=r.target_name),'[]'::jsonb),
    'explicit_column_acls',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('column',a.column_name,
      'grantor',pg_catalog.pg_get_userbyid(a.grantor),'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.column_name,a.grantee,a.privilege_type)
      from column_acl a where a.target_name=r.target_name),'[]'::jsonb),
    'effective_table_privileges',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',e.requested_role,
      'privilege',e.privilege,'allowed',e.allowed,'grantable',e.grantable) order by e.requested_role,e.privilege)
      from effective_tables e where e.target_name=r.target_name),'[]'::jsonb),
    'effective_column_privileges',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',e.requested_role,
      'column',e.column_name,'privileges',e.privileges,'grant_options',e.grant_options) order by e.requested_role,e.attnum)
      from effective_columns e where e.target_name=r.target_name),'[]'::jsonb),
    'triggers',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',t.tgname,'internal',t.tgisinternal,
      'enabled',t.tgenabled,'definition',pg_catalog.pg_get_triggerdef(t.oid,false),'type_bits',t.tgtype,
      'function',t.tgfoid::regprocedure::text,'function_report_oid',t.tgfoid,
      'constraint_oid',t.tgconstraint,'deferrable',t.tgdeferrable,'initially_deferred',t.tginitdeferred,
      'when_expression_tree',t.tgqual::text,'old_transition_table',t.tgoldtable,'new_transition_table',t.tgnewtable)
      order by t.tgname) from pg_catalog.pg_trigger t where t.tgrelid=r.oid),'[]'::jsonb))
    order by r.target_name) from relations r),
  'expected_function_presence',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('signature',signature,
    'exists',pg_catalog.to_regprocedure(signature) is not null) order by signature) from expected_functions),
  'functions',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('oid',f.oid,'details',f.report)
    order by f.report->>'signature') from function_reports f),'[]'::jsonb),
  'seo_rpc_candidates',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('function_oid',s.oid,
    'signature',s.oid::regprocedure::text,'discovery',s.discovery,'function_report_included',true)
    order by s.oid::regprocedure::text) from seo_routine_candidates s),'[]'::jsonb),
  'relevant_default_acls',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'creator',pg_catalog.pg_get_userbyid(d.defaclrole),'schema',case when d.defaclnamespace=0 then 'GLOBAL' else n.nspname end,
    'object_type',d.defaclobjtype,'stored_acl',d.defaclacl::text,
    'entries',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantor',pg_catalog.pg_get_userbyid(a.grantor),
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from pg_catalog.aclexplode(d.defaclacl) a)) order by d.defaclrole,d.defaclnamespace,d.defaclobjtype)
    from pg_catalog.pg_default_acl d left join pg_catalog.pg_namespace n on n.oid=d.defaclnamespace
    where (d.defaclobjtype='f' and (d.defaclnamespace=0 or n.nspname in ('public','auth')))
      or (d.defaclobjtype='r' and (d.defaclnamespace=0 or n.nspname='public'))),'[]'::jsonb),
  'projected_future_public_function_defaults',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'creator',c.rolname,'PUBLIC_execute',exists(select 1 from future_function_acl a where a.creator_oid=c.oid and a.grantee=0 and a.privilege_type='EXECUTE'),
    'effective_acl_execute',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.requested_role,
      'execute',case when r.oid is not null then r.rolsuper or exists(select 1 from future_function_acl a
        where a.creator_oid=c.oid and a.privilege_type='EXECUTE' and (a.grantee=0 or a.grantee=r.oid
          or pg_catalog.pg_has_role(r.oid,a.grantee,'USAGE'))) end) order by r.requested_role) from roles r))
    order by c.rolname) from default_creators c),
  'aggregate_data',(select pg_catalog.jsonb_object_agg(d.purpose,pg_catalog.jsonb_build_object('collected',d.ready,
    'reason',case when d.ready then 'Complete snapshot counts; route identity array explicitly bounded.' else 'Missing/incompatible table columns or invoker lacks unrestricted SELECT visibility.' end,
    'result',d.report) order by d.purpose) from data_reports d),
  'data_shape_checks',(select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(s) order by s.target_name,s.column_name) from data_shape s),
  'audit_and_authorization_dependencies',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'dependent',pg_catalog.pg_describe_object(d.classid,d.objid,d.objsubid),
    'referenced',pg_catalog.pg_describe_object(d.refclassid,d.refobjid,d.refobjsubid),'dependency_type',d.deptype)
    order by d.classid,d.objid,d.objsubid,d.refclassid,d.refobjid,d.refobjsubid)
    from pg_catalog.pg_depend d where (d.refclassid='pg_catalog.pg_class'::regclass
      and d.refobjid in(select oid from relations where purpose in ('audit','authorization','authorization_dependencies')))
      or (d.refclassid='pg_catalog.pg_proc'::regclass and d.refobjid in(select oid from functions)
        and d.classid in ('pg_catalog.pg_trigger'::regclass,'pg_catalog.pg_policy'::regclass))),'[]'::jsonb),
  'limitations',pg_catalog.jsonb_build_array(
    'No automatic overall PASS: compare exact function/policy/constraint definitions and effective grants to the approved release baseline.',
    'Privileges include inherited rights but do not execute authorization functions or impersonate JWT users; table SELECT permission is not a proof of RLS row visibility.',
    'No live updated_at probe, mutation, writer/trigger invocation, audit atomicity claim or transaction-concurrency exercise is performed.',
    'Missing or restricted data sources are not counted as zero. Metadata inspection is complete for available objects; route identities are capped at 1000 with explicit truncation.',
    'Catalog dependencies do not enumerate every SQL/plpgsql dynamic reference. Candidate discovery uses names/source/catalog links; remote or dynamically assembled writers remain a manual review boundary.',
    'Inherited privileges may come from login roles not used by PostgREST; this reports PostgreSQL capabilities, not an HTTP authorization test.',
    'Function defaults are creator-specific; schema defaults add to global/hardwired defaults, not member-role defaults. Explicit REVOKE on new writers remains necessary.',
    'Audit row immutability does not by itself prohibit TRUNCATE or make separate REST writes atomic. No audit contents or administrator personal fields are returned.'
  )
) as seo_settings_verification;

rollback;
