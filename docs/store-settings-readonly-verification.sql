-- Royal Fusion Store Settings: PREPARED ONLY; do not use this file as a repair.
-- Run the ENTIRE file in a fresh Supabase SQL Editor query as postgres.
-- One result row, one JSON column: store_settings_verification. Return the complete JSON.
-- SELECT/catalog inspection only, enclosed in a repeatable-read READ ONLY transaction.
-- No application function is invoked, including update_site_settings_section or checkout RPCs.
-- query_to_xml below executes only the four fixed, redacted SELECTs in data_queries.
-- Missing/inaccessible relations are reported; RLS-filtered data is not labelled complete.
-- Stored private JSON VALUES, contact details, bank details and credentials are not returned.
-- Full function/policy/default definitions ARE returned as requested: inspect unexpected
-- deployed definitions for embedded secrets before sharing the result outside your team.
-- No role switching, DDL, DML, SQL repairs, schema-cache reload or persistent SET commands.
--
-- REPOSITORY EXPECTATIONS: historical and release migration numbers are separate streams.
-- migrations/001_initial_schema.sql: site_settings JSON singleton storage and timestamp helper.
-- migrations/002_launch_schema_foundation.sql: public projection, shipping tables, constraints,
--   indexes, triggers, policies, browser SELECT/no DML and existing service_role ALL grants.
-- migrations/008_settings_projection_rpc.sql: optional historical application writer contract.
-- release-migrations/001_single_admin_expansion.sql: modern permission definitions.
-- release-migrations/004_pre013_legacy_acl_hardening.sql: remove browser Dxtm privileges;
--   preserve existing SELECT, all policies, service_role grants and function definitions/ACLs.
-- release-migrations/005_post014_browser_default_acl_hardening.sql: future table defaults only;
--   does NOT normalize existing table privileges or function EXECUTE defaults.
-- release-migrations/007_checked_v1_checkout.sql and 010_coupon_sale_comparison.sql:
--   authoritative payment precedence, shipping selection and after-discount >= threshold.
-- backend/server/tests/support/release005NativeFixture.js reconstructs the reviewed baseline
--   from historical 001/002/005/009 plus releases; it does NOT install historical settings 008.
-- Later media/Finder releases do not imply installation of the settings writer.
-- A missing writer is an application-readiness blocker, not by itself baseline ACL drift.
-- This focused report is NOT a full release-manifest/security certification.

begin transaction isolation level repeatable read read only;

with
context as materialized (
  select current_database() as database_name, current_user as execution_role,
    session_user as session_role, transaction_timestamp() as captured_at,
    current_setting('server_version') as server_version,
    current_setting('server_version_num')::integer as server_version_num,
    current_setting('transaction_read_only')::boolean as read_only,
    current_setting('transaction_isolation') as isolation_level
),
targets(name) as (
  values ('site_settings'), ('public_site_settings'), ('shipping_methods'), ('shipping_rates')
),
relations as materialized (
  select wanted.name, c.*, n.nspname as schema_name
  from targets wanted left join pg_namespace n on n.nspname = 'public'
  left join pg_class c on c.relnamespace = n.oid and c.relname = wanted.name
),
columns as materialized (
  select r.name as table_name, a.*, format_type(a.atttypid,a.atttypmod) as formatted_type,
    pg_get_expr(d.adbin,d.adrelid,false) as default_sql
  from relations r join pg_attribute a on a.attrelid = r.oid
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where a.attnum > 0 and not a.attisdropped
),
roles as materialized (
  select wanted.name as requested_role, r.*
  from (values ('PUBLIC'),('anon'),('authenticated'),('service_role')) wanted(name)
  left join pg_roles r on r.rolname = wanted.name and wanted.name <> 'PUBLIC'
),
privileges(name, minimum_version) as (
  values ('SELECT',0),('INSERT',0),('UPDATE',0),('DELETE',0),('TRUNCATE',0),
    ('REFERENCES',0),('TRIGGER',0),('MAINTAIN',170000)
),
table_acl as materialized (
  select r.name as table_name, x.*,
    case when r.relacl is null then 'implicit_owner_default' else 'stored_acl' end as source
  from relations r cross join lateral aclexplode(coalesce(r.relacl,acldefault('r',r.relowner))) x
  where r.oid is not null
),
column_acl as materialized (
  select c.table_name, c.attname as column_name, x.*
  from columns c cross join lateral aclexplode(c.attacl) x
),
effective_table as materialized (
  select t.name as table_name, r.requested_role, p.name as privilege,
    case when t.oid is null then null
      when r.requested_role = 'PUBLIC' then exists(select 1 from table_acl a
        where a.table_name=t.name and a.grantee=0 and a.privilege_type=p.name)
      when r.oid is not null then has_table_privilege(r.oid,t.oid,p.name) end as allowed,
    case when t.oid is null then null
      when r.requested_role = 'PUBLIC' then exists(select 1 from table_acl a
        where a.table_name=t.name and a.grantee=0 and a.privilege_type=p.name and a.is_grantable)
      when r.oid is not null then has_table_privilege(r.oid,t.oid,p.name||' WITH GRANT OPTION') end as grantable
  from relations t cross join roles r cross join privileges p cross join context ctx
  where ctx.server_version_num >= p.minimum_version
),
effective_column as materialized (
  select c.table_name, c.attname as column_name, c.attnum, r.requested_role, p.name as privilege,
    case when r.requested_role='PUBLIC' then
      exists(select 1 from table_acl a where a.table_name=c.table_name and a.grantee=0 and a.privilege_type=p.name)
      or exists(select 1 from column_acl a where a.table_name=c.table_name and a.column_name=c.attname and a.grantee=0 and a.privilege_type=p.name)
      when r.oid is not null then has_column_privilege(r.oid,c.attrelid,c.attnum,p.name) end as allowed,
    case when r.requested_role='PUBLIC' then
      exists(select 1 from table_acl a where a.table_name=c.table_name and a.grantee=0 and a.privilege_type=p.name and a.is_grantable)
      or exists(select 1 from column_acl a where a.table_name=c.table_name and a.column_name=c.attname and a.grantee=0 and a.privilege_type=p.name and a.is_grantable)
      when r.oid is not null then has_column_privilege(r.oid,c.attrelid,c.attnum,p.name||' WITH GRANT OPTION') end as grantable
  from columns c cross join roles r
  cross join (values ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) p(name)
),
functions as materialized (
  select p.*, n.nspname as schema_name, l.lanname as language,
    pg_get_function_identity_arguments(p.oid) as identity_arguments,
    pg_get_function_arguments(p.oid) as complete_arguments,
    pg_get_function_result(p.oid) as result_type,
    pg_get_functiondef(p.oid) as definition
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  join pg_language l on l.oid=p.prolang
  where p.prokind in ('f','p') and (
    (n.nspname='public' and (
      p.proname ~* '(settings|shipping)'
      or p.prosrc ~* '\m(site_settings|public_site_settings|shipping_methods|shipping_rates)\M'
    ))
    or p.oid in (select tgfoid from pg_trigger where tgrelid in (select oid from relations))
    or p.oid in (select d.refobjid from pg_depend d
      where d.classid='pg_policy'::regclass and d.refclassid='pg_proc'::regclass
        and d.objid in (select oid from pg_policy where polrelid in (select oid from relations)))
  )
),
function_acl as materialized (
  select f.oid as function_oid, x.*,
    case when f.proacl is null then 'implicit_function_default_including_PUBLIC_EXECUTE'
      else 'stored_acl' end as source
  from functions f cross join lateral aclexplode(coalesce(f.proacl,acldefault('f',f.proowner))) x
),
effective_function as materialized (
  select f.oid as function_oid, r.requested_role,
    case when r.requested_role='PUBLIC' then exists(select 1 from function_acl a
      where a.function_oid=f.oid and a.grantee=0 and a.privilege_type='EXECUTE')
      when r.oid is not null then has_function_privilege(r.oid,f.oid,'EXECUTE') end as execute,
    case when r.requested_role='PUBLIC' then exists(select 1 from function_acl a
      where a.function_oid=f.oid and a.grantee=0 and a.privilege_type='EXECUTE' and a.is_grantable)
      when r.oid is not null then has_function_privilege(r.oid,f.oid,'EXECUTE WITH GRANT OPTION') end as grantable,
    case when r.requested_role='PUBLIC' then exists(
      select 1 from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a
      where n.oid=f.pronamespace and a.grantee=0 and a.privilege_type='USAGE')
      when r.oid is not null then has_schema_privilege(r.oid,f.pronamespace,'USAGE') end as schema_usage
  from functions f cross join roles r
),
-- Fixed SELECTs only. to_jsonb(row) tolerates missing JSON section columns without
-- returning those row values. Only field names, shapes and approved scalar amounts/states escape.
data_queries(table_name, sql_text) as (
  values
  ('site_settings',$site$
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',j->'id','updated_at',j->'updated_at',
      'sections',(select jsonb_object_agg(s,jsonb_build_object('type',jsonb_typeof(j->s),
        'keys',coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(
          case when jsonb_typeof(j->s)='object' then j->s else '{}'::jsonb end) k),'[]'::jsonb)))
        from unnest(array['settings','homepage','shipping','seo','public_settings','private_settings']) s),
      'shipping_display',(select jsonb_object_agg(k,jsonb_build_object('type',jsonb_typeof(j->'shipping'->k),
        'value',case when jsonb_typeof(j->'shipping'->k)='number' then j->'shipping'->k end))
        from unnest(array['defaultShippingFee','freeShippingAbove']) k),
      'payment_array_type',jsonb_typeof(j->'payments'),
      'supported_payments',coalesce((select jsonb_agg(jsonb_build_object('position',ord,'name',p->>'name',
        'active_type',coalesce(jsonb_typeof(p->'active'),'missing'),
        'active',case when jsonb_typeof(p->'active')='boolean' then p->'active' end,
        'additional_field_names',coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(
          case when jsonb_typeof(p)='object' then p else '{}'::jsonb end) k where k not in ('name','active')),'[]'::jsonb)) order by ord)
        from jsonb_array_elements(case when jsonb_typeof(j->'payments')='array' then j->'payments' else '[]'::jsonb end)
          with ordinality e(p,ord) where p->>'name' in ('Cash on Delivery','Bank Transfer')),'[]'::jsonb),
      'unsupported_payment_entry_count',(select count(*) from jsonb_array_elements(
        case when jsonb_typeof(j->'payments')='array' then j->'payments' else '[]'::jsonb end) e(p)
        where coalesce(p->>'name','') not in ('Cash on Delivery','Bank Transfer'))
    ) order by j->>'id'),'[]'::jsonb)::text as report
    from (select to_jsonb(t) j from public.site_settings t) q
  $site$),
  ('public_site_settings',$projection$
    select coalesce(jsonb_agg(jsonb_build_object(
      'key',j->'key','active',j->'active','updated_at',j->'updated_at',
      'value_type',jsonb_typeof(j->'value'),
      'value_keys',coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(
        case when jsonb_typeof(j->'value')='object' then j->'value' else '{}'::jsonb end) k),'[]'::jsonb),
      'shipping_display',case when j->>'key'='shipping' then
        (select jsonb_object_agg(k,jsonb_build_object('type',jsonb_typeof(j->'value'->k),
          'value',case when jsonb_typeof(j->'value'->k)='number' then j->'value'->k end))
        from unnest(array['defaultShippingFee','freeShippingAbove']) k) end,
      'commerce_flags',case when j->>'key'='commerce' then
        (select jsonb_object_agg(k,jsonb_build_object('type',coalesce(jsonb_typeof(j->'value'->k),'missing'),
          'value',case when jsonb_typeof(j->'value'->k)='boolean' then j->'value'->k end))
        from unnest(array['codEnabled','bankTransferEnabled','announcementEnabled']) k) end,
      'legacy_shipping_display',case when j->>'key'='commerce' then
        (select jsonb_object_agg(k,jsonb_build_object('type',jsonb_typeof(j->'value'->k),
          'value',case when jsonb_typeof(j->'value'->k)='number' then j->'value'->k end))
        from unnest(array['shippingFee','shippingThreshold']) k) end,
      'supported_payments',case when j->>'key'='payments' then coalesce((
        select jsonb_agg(jsonb_build_object('position',ord,'name',p->>'name',
          'active_type',coalesce(jsonb_typeof(p->'active'),'missing'),
          'active',case when jsonb_typeof(p->'active')='boolean' then p->'active' end,
          'additional_field_names',coalesce((select jsonb_agg(k order by k) from jsonb_object_keys(
            case when jsonb_typeof(p)='object' then p else '{}'::jsonb end) k where k not in ('name','active')),'[]'::jsonb)) order by ord)
        from jsonb_array_elements(case when jsonb_typeof(j->'value')='array' then j->'value' else '[]'::jsonb end)
          with ordinality e(p,ord) where p->>'name' in ('Cash on Delivery','Bank Transfer')),'[]'::jsonb) end,
      'unsupported_payment_entry_count',case when j->>'key'='payments' then (select count(*)
        from jsonb_array_elements(case when jsonb_typeof(j->'value')='array' then j->'value' else '[]'::jsonb end) e(p)
        where coalesce(p->>'name','') not in ('Cash on Delivery','Bank Transfer')) end
    ) order by j->>'key'),'[]'::jsonb)::text as report
    from (select to_jsonb(t) j from public.public_site_settings t) q
  $projection$),
  ('shipping_methods',$methods$
    select jsonb_build_object(
      'records',coalesce((select jsonb_agg(jsonb_build_object(
        'id',j->'id','code',j->'code','name',j->'name','base_fee',j->'base_fee',
        'free_shipping_threshold',j->'free_shipping_threshold','active',j->'active',
        'display_order',j->'display_order','estimated_days_min',j->'estimated_days_min',
        'estimated_days_max',j->'estimated_days_max','created_at',j->'created_at','updated_at',j->'updated_at')
        order by j->>'id') from (select to_jsonb(m) j from public.shipping_methods m) q),'[]'::jsonb),
      'checkout_default_method_id',(select id from public.shipping_methods where active
        order by display_order,created_at,id limit 1)
    )::text as report
  $methods$),
  ('shipping_rates',$rates$
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',j->'id','shipping_method_id',j->'shipping_method_id','scope_type',j->'scope_type',
      'scope_value',j->'scope_value','fee',j->'fee','minimum_subtotal',j->'minimum_subtotal',
      'active',j->'active','created_at',j->'created_at','updated_at',j->'updated_at')
      order by j->>'id'),'[]'::jsonb)::text as report
    from (select to_jsonb(t) j from public.shipping_rates t) q
  $rates$)
),
data_access as materialized (
  select q.*, r.oid is not null as relation_exists,
    coalesce(r.relkind in ('r','p') and has_table_privilege(current_user,r.oid,'SELECT')
      and (not r.relrowsecurity or invoker.rolsuper or invoker.rolbypassrls
        or (invoker.oid=r.relowner and not r.relforcerowsecurity)),false) as unrestricted_select,
    q.table_name <> 'shipping_methods' or (
      (select count(*) from columns c where c.table_name=q.table_name
        and c.attname in ('id','active','display_order','created_at'))=4
      and exists(select 1 from columns c where c.table_name=q.table_name
        and c.attname='active' and c.atttypid='boolean'::regtype)) as data_shape_ready
  from data_queries q join relations r on r.name=q.table_name
  join pg_roles invoker on invoker.rolname=current_user
),
data_xml as materialized (
  select d.table_name, d.relation_exists, d.unrestricted_select, d.data_shape_ready,
    case when ctx.read_only and d.unrestricted_select and d.data_shape_ready
      then query_to_xml(d.sql_text,false,false,'') else xmlparse(document '<table/>') end as payload
  from data_access d cross join context ctx
),
snapshots as materialized (
  select d.table_name, d.relation_exists, d.unrestricted_select, d.data_shape_ready,
    x.report::jsonb as data
  from data_xml d left join lateral xmltable('/table/row' passing d.payload
    columns report text path 'report') x on true
),
payment_candidates as materialized (
  select name,
    (select p from snapshots s cross join lateral jsonb_array_elements(
      case when jsonb_typeof(s.data)='array' then s.data else '[]'::jsonb end) entries(j)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(j->'supported_payments')='array'
        then j->'supported_payments' else '[]'::jsonb end) p
      where s.table_name='site_settings' and j->>'id'='site' and p->>'name'=name
      order by (p->>'position')::bigint limit 1) as private_entry,
    (select p from snapshots s cross join lateral jsonb_array_elements(
      case when jsonb_typeof(s.data)='array' then s.data else '[]'::jsonb end) entries(j)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(j->'supported_payments')='array'
        then j->'supported_payments' else '[]'::jsonb end) p
      where s.table_name='public_site_settings' and j->>'key'='payments' and p->>'name'=name
      order by (p->>'position')::bigint limit 1) as public_entry,
    (select j->'commerce_flags'->case when name='Cash on Delivery' then 'codEnabled' else 'bankTransferEnabled' end
      from snapshots s cross join lateral jsonb_array_elements(
        case when jsonb_typeof(s.data)='array' then s.data else '[]'::jsonb end) entries(j)
      where s.table_name='public_site_settings' and j->>'key'='commerce') as commerce_entry,
    (select count(*) from snapshots s cross join lateral jsonb_array_elements(
      case when jsonb_typeof(s.data)='array' then s.data else '[]'::jsonb end) entries(j)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(j->'supported_payments')='array'
        then j->'supported_payments' else '[]'::jsonb end) p
      where s.table_name='site_settings' and j->>'id'='site' and p->>'name'=name) as private_matches,
    (select count(*) from snapshots s cross join lateral jsonb_array_elements(
      case when jsonb_typeof(s.data)='array' then s.data else '[]'::jsonb end) entries(j)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(j->'supported_payments')='array'
        then j->'supported_payments' else '[]'::jsonb end) p
      where s.table_name='public_site_settings' and j->>'key'='payments' and p->>'name'=name) as public_matches
  from (values ('Cash on Delivery'),('Bank Transfer')) wanted(name)
),
payment_selection as materialized (
  select p.*, case
    when coalesce(private_entry->>'active_type','missing') not in ('missing','null') then 'site_settings.payments'
    when coalesce(public_entry->>'active_type','missing') not in ('missing','null') then 'public_site_settings.payments'
    when coalesce(commerce_entry->>'type','missing') not in ('missing','null') then 'public_site_settings.commerce'
    else 'not_configured' end as selected_source
  from payment_candidates p
),
writer as materialized (
  select f.* from functions f where f.schema_name='public'
    and f.proname='update_site_settings_section' and f.prokind='f'
    and oidvectortypes(f.proargtypes)='text, jsonb, jsonb'
),
configuration_checks as materialized (
  select
    (select bool_and(unrestricted_select and data_shape_ready) from snapshots) as complete_capture,
    (select data from snapshots where table_name='site_settings') as private_rows,
    (select data from snapshots where table_name='public_site_settings') as public_rows,
    (select data from snapshots where table_name='shipping_methods') as methods,
    (select data from snapshots where table_name='shipping_rates') as rates
)
select jsonb_build_object(
  'context',(select to_jsonb(c) from context c),
  'scope','Focused settings catalog and redacted configuration capture; no RPC execution; not a release certification.',
  'expected_release_baseline',jsonb_build_object(
    'references',jsonb_build_array(
      'backend/supabase/migrations/001_initial_schema.sql',
      'backend/supabase/migrations/002_launch_schema_foundation.sql',
      'backend/supabase/migrations/008_settings_projection_rpc.sql',
      'backend/supabase/release-migrations/001_single_admin_expansion.sql',
      'backend/supabase/release-migrations/004_pre013_legacy_acl_hardening.sql',
      'backend/supabase/release-migrations/005_post014_browser_default_acl_hardening.sql',
      'backend/supabase/release-migrations/007_checked_v1_checkout.sql',
      'backend/supabase/release-migrations/010_coupon_sale_comparison.sql',
      'backend/server/tests/support/release005NativeFixture.js'),
    'table_owner','postgres','rls_enabled',true,'rls_forced',false,
    'PUBLIC_table_or_column_grants','None',
    'anon','No site_settings privileges; SELECT only on active public settings/shipping rows through RLS.',
    'authenticated','Table SELECT on all four, subject to RLS; no INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN or grant options.',
    'column_grants','No extra explicit grants; effective column SELECT follows table SELECT.',
    'service_role','Existing ALL table grant is preserved, including Dxtm on PG17; do not assume new-table CRUD normalization applies to these legacy tables.',
    'roles','Browser roles must not bypass RLS, be superusers or inherit/SET privileged roles; service_role BYPASSRLS is expected.',
    'table_policies',jsonb_build_object(
      'site_settings',jsonb_build_array('rf_private_settings_admin_read: SELECT authenticated, has_permission(settings.manage)',
        'rf_private_settings_admin_write: ALL authenticated, USING/WITH CHECK has_permission(settings.manage)'),
      'public_site_settings',jsonb_build_array('rf_public_settings_read: SELECT anon/authenticated, USING active',
        'rf_public_settings_admin: ALL authenticated, USING/WITH CHECK has_permission(settings.manage)'),
      'shipping_methods',jsonb_build_array('rf_shipping_methods_public_read: SELECT anon/authenticated, USING active',
        'rf_shipping_methods_admin: ALL authenticated, USING/WITH CHECK has_permission(shipping.manage)'),
      'shipping_rates',jsonb_build_array('rf_shipping_rates_public_read: SELECT anon/authenticated, USING active',
        'rf_shipping_rates_admin: ALL authenticated, USING/WITH CHECK has_permission(shipping.manage)')),
    'triggers','002 installs BEFORE UPDATE set_updated_at triggers on public_site_settings, shipping_methods and shipping_rates. site_settings timestamp updates are explicit in historical writer 008.',
    'writer_application_requirement',jsonb_build_object('signature','public.update_site_settings_section(text,jsonb,jsonb)',
      'returns','void','owner','postgres','security','INVOKER','search_path','public',
      'EXECUTE','PUBLIC/anon/authenticated false; service_role true; no grant options for those roles',
      'internal_guard','auth.role() must equal service_role',
      'locking','Create site singleton if absent, then FOR UPDATE on id=site',
      'merge','Shallow JSON object merges; private payment metadata retained; public payment array replaced; touched public rows activated',
      'revision','No expected revision argument or compare-and-swap check in repository 008',
      'atomicity','One function call updates a private section and its public projection in one transaction; NOT all sections together and NOT shipping_methods/rates.'),
    'historical_vs_release','The reviewed release baseline reconstruction excludes historical 008. Missing writer is a readiness blocker, not proof of ACL drift or authorization to install it.',
    'future_defaults','Release 005 changes future table defaults only. It does not replace existing table ACLs, install the writer or alter function EXECUTE defaults.',
    'approved_shipping',jsonb_build_object('base_fee',200,'free_shipping_threshold',5000,
      'basis','Merchandise subtotal AFTER discounts; free at >= threshold; delivery excluded.'),
    'prior_read_only_observation','2026-12-04: site singleton; matching private/public 200/5000; one active standard-pakistan method; no rates; both supported payment methods true. Recheck rather than assuming unchanged.'),
  'tables',coalesce((select jsonb_agg(jsonb_build_object(
    'name',r.name,'exists',r.oid is not null,'oid',r.oid,'relation_kind',r.relkind,
    'owner',pg_get_userbyid(r.relowner),'rls_enabled',r.relrowsecurity,'rls_forced',r.relforcerowsecurity,
    'raw_acl',r.relacl::text,
    'baseline_flags_NOT_full_certification',jsonb_build_object(
      'owner_rls_match',case when r.oid is not null then pg_get_userbyid(r.relowner)='postgres'
        and r.relrowsecurity and not r.relforcerowsecurity end,
      'PUBLIC_has_table_privilege',exists(select 1 from effective_table e where e.table_name=r.name
        and e.requested_role='PUBLIC' and e.allowed),
      'browser_has_nonSELECT_table_privilege',exists(select 1 from effective_table e where e.table_name=r.name
        and e.requested_role in ('anon','authenticated') and e.privilege<>'SELECT' and e.allowed),
      'browser_has_nonSELECT_column_privilege',exists(select 1 from effective_column e where e.table_name=r.name
        and e.requested_role in ('anon','authenticated') and e.privilege<>'SELECT' and e.allowed),
      'browser_has_grant_option',exists(select 1 from effective_table e where e.table_name=r.name
        and e.requested_role in ('anon','authenticated') and e.grantable)
        or exists(select 1 from effective_column e where e.table_name=r.name
          and e.requested_role in ('anon','authenticated') and e.grantable),
      'anon_SELECT_matches',case when r.oid is not null then
        (select e.allowed from effective_table e where e.table_name=r.name and e.requested_role='anon' and e.privilege='SELECT')
          = (r.name<>'site_settings') end,
      'authenticated_SELECT',(select e.allowed from effective_table e where e.table_name=r.name
        and e.requested_role='authenticated' and e.privilege='SELECT'),
      'service_role_missing_expected_privileges',coalesce((select jsonb_agg(e.privilege order by e.privilege)
        from effective_table e where e.table_name=r.name and e.requested_role='service_role'
          and e.allowed is not true),'[]'::jsonb)),
    'columns',coalesce((select jsonb_agg(jsonb_build_object('name',c.attname,'position',c.attnum,
      'type',c.formatted_type,'not_null',c.attnotnull,'default',c.default_sql,
      'identity',c.attidentity,'generated',c.attgenerated,
      'collation',case when c.attcollation<>0 then c.attcollation::regcollation::text end,
      'raw_acl',c.attacl::text) order by c.attnum) from columns c where c.table_name=r.name),'[]'::jsonb),
    'constraints',coalesce((select jsonb_agg(jsonb_build_object('name',k.conname,'type',k.contype,
      'definition',pg_get_constraintdef(k.oid,false),'validated',k.convalidated,
      'deferrable',k.condeferrable,'initially_deferred',k.condeferred,
      'referenced_relation',case when k.confrelid<>0 then k.confrelid::regclass::text end)
      order by k.conname) from pg_constraint k where k.conrelid=r.oid),'[]'::jsonb),
    'indexes',coalesce((select jsonb_agg(jsonb_build_object('name',ic.relname,
      'definition',pg_get_indexdef(i.indexrelid),'unique',i.indisunique,'primary',i.indisprimary,
      'valid',i.indisvalid,'ready',i.indisready,'predicate',pg_get_expr(i.indpred,i.indrelid))
      order by ic.relname) from pg_index i join pg_class ic on ic.oid=i.indexrelid where i.indrelid=r.oid),'[]'::jsonb),
    'triggers',coalesce((select jsonb_agg(jsonb_build_object('name',t.tgname,'enabled',t.tgenabled,
      'internal',t.tgisinternal,'definition',pg_get_triggerdef(t.oid,false),
      'function',t.tgfoid::regprocedure::text,'constraint_oid',t.tgconstraint)
      order by t.tgname) from pg_trigger t where t.tgrelid=r.oid),'[]'::jsonb),
    'policies',coalesce((select jsonb_agg(jsonb_build_object('name',p.polname,
      'command',case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE' when 'd' then 'DELETE' else 'ALL' end,
      'permissive',p.polpermissive,'roles',(select jsonb_agg(case when x=0 then 'PUBLIC' else pg_get_userbyid(x)::text end order by x) from unnest(p.polroles) x),
      'using',pg_get_expr(p.polqual,p.polrelid,false),'with_check',pg_get_expr(p.polwithcheck,p.polrelid,false))
      order by p.polname) from pg_policy p where p.polrelid=r.oid),'[]'::jsonb),
    'explicit_table_grants',coalesce((select jsonb_agg(jsonb_build_object('source',a.source,
      'grantor',pg_get_userbyid(a.grantor),'grantee',case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from table_acl a where a.table_name=r.name),'[]'::jsonb),
    'explicit_column_grants',coalesce((select jsonb_agg(jsonb_build_object('column',a.column_name,
      'grantor',pg_get_userbyid(a.grantor),'grantee',case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.column_name,a.grantee,a.privilege_type)
      from column_acl a where a.table_name=r.name),'[]'::jsonb),
    'effective_table_privileges',coalesce((select jsonb_agg(to_jsonb(e)-'table_name' order by e.requested_role,e.privilege)
      from effective_table e where e.table_name=r.name),'[]'::jsonb),
    'effective_column_privileges',coalesce((select jsonb_agg(to_jsonb(e)-'table_name'-'attnum' order by e.requested_role,e.attnum,e.privilege)
      from effective_column e where e.table_name=r.name),'[]'::jsonb)
  ) order by r.name) from relations r),'[]'::jsonb),
  'roles_and_inheritance',coalesce((select jsonb_agg(jsonb_build_object('name',r.requested_role,
    'exists',r.oid is not null,'is_pseudo_role',r.requested_role='PUBLIC',
    'superuser',r.rolsuper,'bypass_rls',r.rolbypassrls,'inherit',r.rolinherit,
    'create_role',r.rolcreaterole,'login',r.rolcanlogin,
    'public_schema_usage',case when r.oid is not null then has_schema_privilege(r.oid,'public','USAGE') end,
    'memberships',coalesce((select jsonb_agg(jsonb_build_object('role',parent.rolname,
      'member_direct_or_indirect',pg_has_role(r.oid,parent.oid,'MEMBER'),
      'privileges_inherited_now',pg_has_role(r.oid,parent.oid,'USAGE'),
      'can_set_role',case when ctx.server_version_num>=160000 then pg_has_role(r.oid,parent.oid,'SET') end,
      'superuser',parent.rolsuper,'bypass_rls',parent.rolbypassrls) order by parent.rolname)
      from pg_roles parent where r.oid is not null and parent.oid<>r.oid
        and pg_has_role(r.oid,parent.oid,'MEMBER')),'[]'::jsonb)
  ) order by r.requested_role) from roles r cross join context ctx),'[]'::jsonb),
  'function_inventory',coalesce((select jsonb_agg(jsonb_build_object(
    'schema',f.schema_name,'name',f.proname,'oid',f.oid,'kind',f.prokind,
    'identity',f.oid::regprocedure::text,'identity_arguments',f.identity_arguments,
    'complete_arguments',f.complete_arguments,'returns',f.result_type,'owner',pg_get_userbyid(f.proowner),
    'language',f.language,'security_mode',case when f.prosecdef then 'DEFINER' else 'INVOKER' end,
    'volatility',f.provolatile,'parallel',f.proparallel,'strict',f.proisstrict,
    'configured_search_path',(select substring(setting from length('search_path=')+1)
      from unnest(f.proconfig) setting where setting like 'search_path=%' limit 1),
    'other_configuration_keys',coalesce((select jsonb_agg(split_part(setting,'=',1) order by setting)
      from unnest(f.proconfig) setting where setting not like 'search_path=%'),'[]'::jsonb),
    'raw_acl',f.proacl::text,'definition',f.definition,
    'explicit_execute_grants',coalesce((select jsonb_agg(jsonb_build_object('source',a.source,
      'grantor',pg_get_userbyid(a.grantor),'grantee',case when a.grantee=0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee)
      from function_acl a where a.function_oid=f.oid),'[]'::jsonb),
    'effective_execute',coalesce((select jsonb_agg((to_jsonb(e)-'function_oid')||
      jsonb_build_object('execute_and_schema_usage',e.execute and e.schema_usage) order by e.requested_role)
      from effective_function e where e.function_oid=f.oid),'[]'::jsonb),
    'source_hints_NOT_proofs',jsonb_build_object(
      'for_update',f.definition ~* '\mfor\s+update\M',
      'for_share',f.definition ~* '\mfor\s+share\M',
      'json_merge_operator',strpos(f.prosrc,'||')>0,
      'private_settings_reference',f.prosrc ~* '\msite_settings\M',
      'public_projection_reference',f.prosrc ~* '\mpublic_site_settings\M',
      'revision_or_expected_timestamp_reference',f.prosrc ~* '(expected.*(revision|updated_at)|revision|compare.and.swap)',
      'auth_role_guard_mention',f.prosrc ~* 'auth\.role\s*\('
    )
  ) order by f.schema_name,f.proname,f.identity_arguments) from functions f),'[]'::jsonb),
  'settings_writer_readiness',jsonb_build_object(
    'exact_required_signature','public.update_site_settings_section(text,jsonb,jsonb)',
    'exact_function_exists',exists(select 1 from writer),
    'all_named_overloads',coalesce((select jsonb_agg(f.oid::regprocedure::text order by f.identity_arguments)
      from functions f where f.schema_name='public' and f.proname='update_site_settings_section'),'[]'::jsonb),
    'returns_void',(select result_type='void' from writer),
    'security_invoker',(select not prosecdef from writer),
    'owner_is_postgres',(select pg_get_userbyid(proowner)='postgres' from writer),
    'service_role_has_execute',(select e.execute from writer w join effective_function e on e.function_oid=w.oid where e.requested_role='service_role'),
    'PUBLIC_or_browser_has_execute',exists(select 1 from writer w join effective_function e on e.function_oid=w.oid
      where e.requested_role in ('PUBLIC','anon','authenticated') and e.execute),
    'parameter_names',(select proargnames from writer),
    'atomicity','Review complete deployed definition plus triggers/dependencies. A matching historical 008 FUNCTION executes private-section and public-projection writes atomically in the caller transaction. Metadata/text hints do not prove all branches, authorization, lost-update safety or a multi-section transaction.',
    'rest_advertisement','Catalog presence, EXECUTE and schema USAGE are prerequisites, not proof of PostgREST exposure/cache freshness. No RPC or schema-cache reload was executed.',
    'missing_function_action','Stop settings mutations; review this report. No installation, repair, grant change or migration is authorized by this diagnostic.'),
  'redacted_configuration',coalesce((select jsonb_object_agg(s.table_name,jsonb_build_object(
    'relation_exists',s.relation_exists,'unrestricted_select',s.unrestricted_select,
    'data_shape_ready',s.data_shape_ready,'data',s.data)) from snapshots s),'{}'::jsonb),
  'configuration_checks', (select jsonb_build_object(
    'complete_unrestricted_capture',c.complete_capture,
    'singleton_is_exactly_site',case when c.complete_capture then
      jsonb_array_length(c.private_rows)=1 and c.private_rows->0->>'id'='site' end,
    'private_display_matches_200_5000',case when c.complete_capture then coalesce((
      select j->'shipping_display'->'defaultShippingFee'->'value'='200'::jsonb
        and j->'shipping_display'->'freeShippingAbove'->'value'='5000'::jsonb
      from jsonb_array_elements(c.private_rows) entries(j) where j->>'id'='site'),false) end,
    'active_public_display_matches_200_5000',case when c.complete_capture then coalesce((
      select j->'active'='true'::jsonb
        and j->'shipping_display'->'defaultShippingFee'->'value'='200'::jsonb
        and j->'shipping_display'->'freeShippingAbove'->'value'='5000'::jsonb
      from jsonb_array_elements(c.public_rows) entries(j) where j->>'key'='shipping'),false) end,
    'checkout_default_method_matches_200_5000',case when c.complete_capture then coalesce((
      select j->'active'='true'::jsonb and j->'base_fee'='200'::jsonb
        and j->'free_shipping_threshold'='5000'::jsonb
      from jsonb_array_elements(c.methods->'records') entries(j)
      where j->'id'=c.methods->'checkout_default_method_id'),false) end,
    'active_shipping_rate_count',case when c.complete_capture then
      (select count(*) from jsonb_array_elements(c.rates) entries(j) where j->'active'='true'::jsonb) end,
    'qualification','A matching base method is not proof of every destination quote. Inspect all active rates, invalid values and duplicate payment entries; no quote or mutation RPC was called.'
  ) from configuration_checks c),
  'supported_payment_states',coalesce((select jsonb_agg(jsonb_build_object('name',p.name,
    'selected_source',p.selected_source,'private_matches',p.private_matches,'public_matches',p.public_matches,
    'selected_type',case p.selected_source when 'site_settings.payments' then p.private_entry->>'active_type'
      when 'public_site_settings.payments' then p.public_entry->>'active_type'
      when 'public_site_settings.commerce' then p.commerce_entry->>'type' else 'missing' end,
    'enabled_as_repository_checkout_interprets',case when
      (select bool_and(unrestricted_select and data_shape_ready) from snapshots
        where table_name in ('site_settings','public_site_settings')) then
      coalesce(case p.selected_source when 'site_settings.payments' then p.private_entry->'active'
        when 'public_site_settings.payments' then p.public_entry->'active'
        when 'public_site_settings.commerce' then p.commerce_entry->'value' else null end='true'::jsonb,false) end,
    'note','Configuration only; does not enable ordering. Duplicate/invalid entries require review. Checkout reads payment/commerce rows regardless of their public active flag; the public settings mapper filters active rows.'
  ) order by p.name) from payment_selection p),'[]'::jsonb),
  'shipping_interpretation',jsonb_build_object(
    'authoritative_storage','shipping_methods and shipping_rates; site/public shipping JSON is display configuration.',
    'method_selection','Active method ordered by display_order, created_at, id. V1 additionally supports a requested valid method.',
    'rate_selection','Eligible city before province before default; minimum_subtotal descending; ambiguous top-ranked rates fail. Exact quote depends on destination, discounted subtotal and coupon.',
    'threshold','Merchandise subtotal minus discount >= free_shipping_threshold, excluding delivery; supported free-shipping coupon can also waive delivery.',
    'failure','Missing/invalid authoritative configuration must not be replaced with frontend display defaults.',
    'verification','Inspect captured method/rate records against approved 200/5000 and display JSON; no checkout quote/order RPC was executed.'),
  'default_acl_context_NOT_existing_privileges',coalesce((select jsonb_agg(jsonb_build_object(
    'creator',pg_get_userbyid(d.defaclrole),'schema',case when d.defaclnamespace=0 then '<global>' else d.defaclnamespace::regnamespace::text end,
    'object_type',d.defaclobjtype,'raw_acl',d.defaclacl::text) order by d.defaclrole,d.defaclnamespace,d.defaclobjtype)
    from pg_default_acl d where d.defaclrole in (select oid from pg_roles where rolname in ('postgres','supabase_admin'))
      and d.defaclnamespace in (0,to_regnamespace('public')) and d.defaclobjtype in ('r','f')),'[]'::jsonb),
  'limitations',jsonb_build_array(
    'Run as postgres in a fresh query. Incomplete visibility is reported; an absent redacted snapshot is not evidence of an empty table.',
    'PUBLIC is a pseudo-role: its reported privileges are ACL grants applicable to everyone. Named-role effective checks include PUBLIC, ownership and inherited privileges; they do not evaluate row-level policies.',
    'Function discovery uses names, direct source references, table triggers and policy dependencies. Dynamically constructed SQL, indirect call chains and external effects may require manual review.',
    'Source hints are not a parser or behavioral/concurrency test. Read the full writer and related definitions before assessing locking, merges and revision checks.',
    'No function is called and no mutation, atomicity, cache refresh or HTTP exposure test is performed. No server credentials/JWT claims are printed.',
    'Permission definitions remain in public.permissions and the existing protected API enforces settings.manage. Modern settings.public.manage/settings.private.manage/payments.configure names do not by themselves authorize this endpoint.',
    'Retain full approved release verification separately. Do not normalize legacy service_role ALL grants to new-table CRUD rules based on this report.'
  )
) as store_settings_verification;

rollback;
