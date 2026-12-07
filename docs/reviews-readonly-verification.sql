-- Royal Fusion: focused public.reviews verification. PREPARED, NOT EXECUTED.
-- Run the ENTIRE file in a fresh Supabase SQL Editor query as postgres.
-- One result row / one JSON column: reviews_verification. Return its complete JSON.
-- Only SELECTs, catalog inspection and a read-only transaction; no role switching,
-- DDL, DML, migrations, application RPC execution or persistent settings changes.
-- query_to_xml executes ONLY the two fixed aggregate/permission SELECTs below.
-- This allows missing tables/columns to be reported instead of failing at parse time.
-- No review text, reviewer names, customer IDs, emails or credentials are returned.
-- Counts are captured only when the execution role has unrestricted visibility.
-- No SQL in this file repairs or changes any finding.
--
-- EXPECTATION SOURCES (distinct historical and release numbering streams):
-- * migrations/001_initial_schema.sql: table, enum, keys/check, index and trigger.
-- * migrations/002_launch_schema_foundation.sql: review policies, browser SELECT,
--   browser DML revocation, service_role table privileges.
-- * migrations/007_reviews_public_api_boundary.sql: a stricter API-only branch
--   (Approved-only policy; browser SELECT/INSERT/UPDATE/DELETE revoked).
-- * release-migrations/004_pre013_legacy_acl_hardening.sql and
--   docs/PRE013_LEGACY_ACL_HARDENING.md: remove browser TRUNCATE/REFERENCES/
--   TRIGGER/MAINTAIN while preserving every other existing grant and policy.
-- * release-migrations/005_post014_browser_default_acl_hardening.sql: future
--   postgres/public table defaults ONLY; no existing review ACL/policy change.
-- * backend/server/tests/support/release005NativeFixture.js reconstructs the reviewed
--   release baseline with 001/002/005/009 and subsequent releases, NOT historical
--   007_reviews_public_api_boundary.sql. Its catalog manifest retains browser
--   SELECT and the 002 Approved-OR-own-customer policy. SELECT alone is NOT drift.
-- * Later catalog/media/Finder releases do not normalize existing reviews ACLs.
--   New-table service_role CRUD normalization must not be assumed for reviews.
-- This is a focused diagnostic, not a replacement for full release manifests.

begin transaction isolation level repeatable read read only;

with
context as materialized (
  select current_database() as database_name, current_user as execution_role,
    session_user as session_role, transaction_timestamp() as captured_at,
    current_setting('server_version') as server_version,
    current_setting('server_version_num')::integer as server_version_num,
    current_setting('transaction_read_only')::boolean as read_only
),
target as materialized (
  select c.*, n.nspname as schema_name, pg_get_userbyid(c.relowner) as owner_name
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'reviews'
),
columns as materialized (
  select a.*, format_type(a.atttypid, a.atttypmod) as formatted_type,
    ty.typname, ty.typtype, ty.typbasetype, tn.nspname as type_schema,
    pg_get_expr(d.adbin, d.adrelid, false) as default_sql
  from pg_attribute a join target t on t.oid = a.attrelid
  join pg_type ty on ty.oid = a.atttypid
  join pg_namespace tn on tn.oid = ty.typnamespace
  left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
  where a.attnum > 0 and not a.attisdropped
),
roles as materialized (
  select wanted.name as requested_role, r.*
  from (values ('anon'), ('authenticated'), ('service_role')) wanted(name)
  left join pg_roles r on r.rolname = wanted.name
),
privilege_names(name, minimum_version) as (
  values ('SELECT', 0), ('INSERT', 0), ('UPDATE', 0), ('DELETE', 0),
    ('TRUNCATE', 0), ('REFERENCES', 0), ('TRIGGER', 0), ('MAINTAIN', 170000)
),
table_acl as materialized (
  select case when t.relacl is null then 'implicit_owner_default' else 'stored_table_acl' end as source,
    x.grantor, x.grantee, x.privilege_type, x.is_grantable,
    coalesce(giver.rolname::text, 'oid:' || x.grantor::text) as grantor_name,
    case when x.grantee = 0 then 'PUBLIC'
      else coalesce(receiver.rolname::text, 'oid:' || x.grantee::text) end as grantee_name
  from target t
  cross join lateral aclexplode(coalesce(t.relacl, acldefault('r', t.relowner))) x
  left join pg_roles giver on giver.oid = x.grantor
  left join pg_roles receiver on receiver.oid = x.grantee
),
column_acl as materialized (
  select c.attname as column_name, x.privilege_type, x.is_grantable,
    coalesce(giver.rolname::text, 'oid:' || x.grantor::text) as grantor_name,
    case when x.grantee = 0 then 'PUBLIC'
      else coalesce(receiver.rolname::text, 'oid:' || x.grantee::text) end as grantee_name
  from columns c cross join lateral aclexplode(c.attacl) x
  left join pg_roles giver on giver.oid = x.grantor
  left join pg_roles receiver on receiver.oid = x.grantee
),
effective_table as materialized (
  select r.requested_role, p.name as privilege,
    case when r.oid is not null and t.oid is not null
      then has_table_privilege(r.oid, t.oid, p.name) end as allowed,
    case when r.oid is not null and t.oid is not null
      then has_table_privilege(r.oid, t.oid, p.name || ' WITH GRANT OPTION') end as grantable
  from roles r cross join privilege_names p cross join context ctx
  left join target t on true
  where ctx.server_version_num >= p.minimum_version
),
effective_columns as materialized (
  select r.requested_role, c.attname as column_name, c.attnum,
    jsonb_object_agg(p.name, case when r.oid is not null
      then has_column_privilege(r.oid, c.attrelid, c.attnum, p.name) end order by p.name) as privileges,
    jsonb_object_agg(p.name, case when r.oid is not null
      then has_column_privilege(r.oid, c.attrelid, c.attnum, p.name || ' WITH GRANT OPTION') end order by p.name) as grant_options
  from roles r cross join columns c
  cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')) p(name)
  group by r.requested_role, r.oid, c.attname, c.attnum
),
count_access as materialized (
  select ctx.read_only and exists (
    select 1 from target t join pg_roles invoker on invoker.rolname = current_user
    where t.relkind in ('r', 'p')
      and has_table_privilege(invoker.oid, t.oid, 'SELECT')
      and (not t.relrowsecurity or invoker.rolsuper or invoker.rolbypassrls
        or (invoker.oid = t.relowner and not t.relforcerowsecurity))
      and (select count(*) from columns where attname in ('status', 'featured')) = 2
      and exists(select 1 from columns where attname = 'featured'
        and (atttypid = 'boolean'::regtype or typbasetype = 'boolean'::regtype))
  ) as ready from context ctx
),
count_xml as materialized (
  select ready, case when ready then query_to_xml(
    $counts$select count(*) as total,
      count(*) filter (where status::text = 'Pending') as pending,
      count(*) filter (where status::text = 'Approved') as approved,
      count(*) filter (where status::text = 'Rejected') as rejected,
      count(*) filter (where featured is true) as featured,
      count(*) filter (where featured is true and status::text = 'Approved') as approved_featured,
      count(*) filter (where status is null or status::text not in ('Pending','Approved','Rejected')) as unexpected_status
      from public.reviews$counts$, false, false, '')
    else xmlparse(document '<table/>') end as payload from count_access
),
review_counts as materialized (
  select x.* from count_xml q cross join lateral xmltable('/table/row'
    passing q.payload columns total bigint path 'total', pending bigint path 'pending',
      approved bigint path 'approved', rejected bigint path 'rejected',
      featured bigint path 'featured', approved_featured bigint path 'approved_featured',
      unexpected_status bigint path 'unexpected_status') x
),
permission_access as materialized (
  select exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'permissions' and c.relkind in ('r', 'p')
      and has_table_privilege(current_user, c.oid, 'SELECT')
      and (select count(*) from pg_attribute a where a.attrelid = c.oid
        and a.attnum > 0 and not a.attisdropped and a.attname in ('key', 'description')) = 2
  ) as ready
),
permission_xml as materialized (
  select ready, case when ready then query_to_xml(
    $permissions$select key as permission_key, description from public.permissions
      where key in ('homepage.manage','reviews.manage') order by key$permissions$, true, false, '')
    else xmlparse(document '<table/>') end as payload from permission_access
),
permission_definitions as materialized (
  select x.* from permission_xml p cross join lateral xmltable('/table/row'
    passing p.payload columns permission_key text path 'permission_key', description text path 'description') x
)
select jsonb_build_object(
  'context', (select to_jsonb(c) from context c),
  'scope', 'Focused reviews diagnostic; no customer content; not a complete release-manifest certification.',
  'expected_release_baseline', jsonb_build_object(
    'owner', 'postgres', 'rls_enabled', true, 'rls_forced', false,
    'browser_table_privileges', jsonb_build_object('SELECT', true, 'INSERT', false,
      'UPDATE', false, 'DELETE', false, 'TRUNCATE', false, 'REFERENCES', false,
      'TRIGGER', false, 'MAINTAIN_on_PG17_plus', false),
    'browser_column_grants', 'No additional explicit column grants; effective column SELECT follows table SELECT.',
    'browser_grant_options', false,
    'public_table_grants', 'None',
    'service_role_table_privileges', 'Existing all-table grant preserved: SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER and MAINTAIN on PG17+; no grant option.',
    'role_security', 'anon/authenticated must not be superuser/BYPASSRLS or inherit/SET privileged roles; service_role has BYPASSRLS.',
    'policies', jsonb_build_array(
      jsonb_build_object('name', 'rf_reviews_public_read', 'command', 'SELECT',
        'roles', jsonb_build_array('anon','authenticated'), 'permissive', true,
        'using', 'status = Approved OR customer_id = auth.uid()', 'with_check', null),
      jsonb_build_object('name', 'rf_reviews_admin', 'command', 'ALL',
        'roles', jsonb_build_array('authenticated'), 'permissive', true,
        'using', 'public.has_permission(reviews.manage)', 'with_check', 'public.has_permission(reviews.manage)')
    ),
    'historical_007_distinction', 'Historical Migration 007 is stricter, but is not included in the reviewed release-native baseline reconstruction. Do not classify browser SELECT alone as drift or apply a repair from this report.',
    'future_table_defaults', 'Release 005 removes browser Dxtm defaults only; existing review ACLs are unchanged. Preserved service_role future-table Dxtm defaults do not replace its existing review grants.',
    'moderation_enum', jsonb_build_array('Approved','Pending','Rejected'),
    'rating_check', 'rating >= 1 AND rating <= 5',
    'relationships', 'product_id -> public.products(id) ON DELETE CASCADE; customer_id -> public.profiles(id) ON DELETE SET NULL',
    'indexes', jsonb_build_array('reviews_pkey','reviews_status_idx'),
    'application_trigger', 'reviews_set_updated_at BEFORE UPDATE FOR EACH ROW -> public.set_updated_at()',
    'counts', 'Inventory only; counts may change legitimately and are not a security pass/fail criterion.'
  ),
  'table', jsonb_build_object(
    'exists', exists(select 1 from target),
    'details', (select jsonb_build_object('schema', t.schema_name, 'name', t.relname,
      'kind', t.relkind, 'owner', t.owner_name, 'persistence', t.relpersistence,
      'is_partition', t.relispartition, 'rls_enabled', t.relrowsecurity,
      'rls_forced', t.relforcerowsecurity, 'raw_table_acl', t.relacl::text) from target t)
  ),
  'columns', coalesce((select jsonb_agg(jsonb_build_object(
    'position', c.attnum, 'name', c.attname, 'type', c.formatted_type,
    'type_schema', c.type_schema, 'type_name', c.typname,
    'not_null', c.attnotnull, 'default', c.default_sql,
    'identity', c.attidentity, 'generated', c.attgenerated,
    'raw_column_acl', c.attacl::text) order by c.attnum) from columns c), '[]'::jsonb),
  'constraints', coalesce((select jsonb_agg(jsonb_build_object(
    'name', k.conname, 'kind', k.contype, 'definition', pg_get_constraintdef(k.oid, false),
    'validated', k.convalidated, 'enforced', coalesce((to_jsonb(k)->>'conenforced')::boolean, true),
    'deferrable', k.condeferrable, 'initially_deferred', k.condeferred,
    'referenced_table', case when k.confrelid <> 0 then k.confrelid::regclass::text end)
    order by k.contype, k.conname) from pg_constraint k join target t on k.conrelid = t.oid), '[]'::jsonb),
  'incoming_foreign_keys', coalesce((select jsonb_agg(jsonb_build_object(
    'source_table', k.conrelid::regclass::text, 'name', k.conname,
    'definition', pg_get_constraintdef(k.oid, false), 'validated', k.convalidated)
    order by k.conrelid::regclass::text, k.conname)
    from pg_constraint k join target t on k.confrelid = t.oid where k.contype = 'f'), '[]'::jsonb),
  'enum_types', coalesce((select jsonb_agg(jsonb_build_object(
    'schema', n.nspname, 'name', ty.typname,
    'labels', (select jsonb_agg(e.enumlabel order by e.enumsortorder) from pg_enum e where e.enumtypid = ty.oid))
    order by n.nspname, ty.typname) from pg_type ty join pg_namespace n on n.oid = ty.typnamespace
    where ty.typtype = 'e' and exists(select 1 from columns c where c.atttypid = ty.oid or c.typbasetype = ty.oid)), '[]'::jsonb),
  'rls_policies', coalesce((select jsonb_agg(jsonb_build_object(
    'name', p.polname, 'permissive', p.polpermissive,
    'command', case p.polcmd when 'r' then 'SELECT' when 'a' then 'INSERT'
      when 'w' then 'UPDATE' when 'd' then 'DELETE' when '*' then 'ALL' else p.polcmd::text end,
    'roles', (select jsonb_agg(case when x.role_oid = 0 then 'PUBLIC'
      else coalesce(r.rolname::text, 'oid:' || x.role_oid::text) end order by x.role_oid)
      from unnest(p.polroles) x(role_oid) left join pg_roles r on r.oid = x.role_oid),
    'using', pg_get_expr(p.polqual, p.polrelid, false),
    'with_check', pg_get_expr(p.polwithcheck, p.polrelid, false)) order by p.polname)
    from pg_policy p join target t on p.polrelid = t.oid), '[]'::jsonb),
  'table_grants', coalesce((select jsonb_agg(jsonb_build_object(
    'source', a.source, 'grantor', a.grantor_name, 'grantee', a.grantee_name,
    'privilege', a.privilege_type, 'grantable', a.is_grantable)
    order by a.grantee_name, a.privilege_type, a.grantor_name) from table_acl a), '[]'::jsonb),
  'explicit_column_grants', coalesce((select jsonb_agg(jsonb_build_object(
    'column', a.column_name, 'grantor', a.grantor_name, 'grantee', a.grantee_name,
    'privilege', a.privilege_type, 'grantable', a.is_grantable)
    order by a.column_name, a.grantee_name, a.privilege_type, a.grantor_name) from column_acl a), '[]'::jsonb),
  'effective_privilege_note', 'has_*_privilege includes PUBLIC, ownership and immediately inherited role grants; RLS separately limits rows. SET-only memberships are reported separately and are never activated.',
  'effective_roles', (select jsonb_agg(jsonb_build_object(
    'role', r.requested_role, 'exists', r.oid is not null,
    'attributes', case when r.oid is not null then jsonb_build_object(
      'superuser', r.rolsuper, 'bypass_rls', r.rolbypassrls, 'inherit', r.rolinherit,
      'create_role', r.rolcreaterole, 'create_database', r.rolcreatedb, 'login', r.rolcanlogin) end,
    'schema_usage', case when r.oid is not null then has_schema_privilege(r.oid, to_regnamespace('public'), 'USAGE') end,
    'schema_create', case when r.oid is not null then has_schema_privilege(r.oid, to_regnamespace('public'), 'CREATE') end,
    'table_privileges', (select jsonb_object_agg(e.privilege, jsonb_build_object(
      'allowed', e.allowed, 'grantable', e.grantable) order by e.privilege)
      from effective_table e where e.requested_role = r.requested_role),
    'column_privileges', coalesce((select jsonb_agg(jsonb_build_object(
      'column', e.column_name, 'privileges', e.privileges, 'grant_options', e.grant_options) order by e.attnum)
      from effective_columns e where e.requested_role = r.requested_role), '[]'::jsonb),
    'direct_memberships', coalesce((select jsonb_agg(jsonb_build_object(
      'granted_role', granted.rolname, 'grantor', pg_get_userbyid(m.grantor),
      'admin_option', m.admin_option,
      'inherit_option_pg16_plus', to_jsonb(m)->'inherit_option',
      'set_option_pg16_plus', to_jsonb(m)->'set_option') order by granted.rolname)
      from pg_auth_members m join pg_roles granted on granted.oid = m.roleid where m.member = r.oid), '[]'::jsonb),
    'transitive_memberships', coalesce((select jsonb_agg(jsonb_build_object(
      'role', parent.rolname, 'privileges_immediately_inherited', pg_has_role(r.oid, parent.oid, 'USAGE'),
      'can_set_role', case when (select server_version_num from context) >= 160000
        then pg_has_role(r.oid, parent.oid, 'SET') else null end,
      'superuser', parent.rolsuper, 'bypass_rls', parent.rolbypassrls,
      'create_role', parent.rolcreaterole) order by parent.rolname)
      from pg_roles parent where r.oid is not null and parent.oid <> r.oid
        and pg_has_role(r.oid, parent.oid, 'MEMBER')), '[]'::jsonb)
    ) order by r.requested_role) from roles r),
  'indexes', coalesce((select jsonb_agg(jsonb_build_object(
    'name', idx.relname, 'definition', pg_get_indexdef(i.indexrelid),
    'primary', i.indisprimary, 'unique', i.indisunique, 'valid', i.indisvalid,
    'ready', i.indisready, 'live', i.indislive,
    'predicate', pg_get_expr(i.indpred, i.indrelid, false)) order by idx.relname)
    from pg_index i join target t on i.indrelid = t.oid join pg_class idx on idx.oid = i.indexrelid), '[]'::jsonb),
  'triggers_including_internal', coalesce((select jsonb_agg(jsonb_build_object(
    'name', tr.tgname, 'internal', tr.tgisinternal, 'enabled', tr.tgenabled,
    'definition', pg_get_triggerdef(tr.oid, false),
    'function', format('%I.%I(%s)', ns.nspname, f.proname, pg_get_function_identity_arguments(f.oid)),
    'function_owner', pg_get_userbyid(f.proowner), 'security_definer', f.prosecdef,
    'function_settings', f.proconfig,
    'updated_at_function_definition', case when ns.nspname = 'public' and f.proname = 'set_updated_at'
      then pg_get_functiondef(f.oid) end) order by tr.tgisinternal, tr.tgname)
    from pg_trigger tr join target t on tr.tgrelid = t.oid
    join pg_proc f on f.oid = tr.tgfoid join pg_namespace ns on ns.oid = f.pronamespace), '[]'::jsonb),
  'review_counts', jsonb_build_object('authoritative_full_table', (select ready from count_access),
    'unavailable_reason', case when not (select ready from count_access)
      then 'Requires the read-only transaction, a readable ordinary reviews table with status/featured columns, and an owner/bypass role not restricted by RLS.' end,
    'values', (select to_jsonb(c) from review_counts c)),
  'permission_definitions', jsonb_build_object('query_available', (select ready from permission_access),
    'execution_note', 'Run as postgres to avoid RLS-filtered permission definitions; no permission resolver is invoked.',
    'rows', coalesce((select jsonb_agg(to_jsonb(p) order by p.permission_key) from permission_definitions p), '[]'::jsonb),
    'both_required_keys_present', (select count(*) = 2 from permission_definitions)),
  'postgres_future_table_defaults_context_only', coalesce((select jsonb_agg(jsonb_build_object(
    'creator', pg_get_userbyid(d.defaclrole),
    'schema', case when d.defaclnamespace = 0 then '<global>' else d.defaclnamespace::regnamespace::text end,
    'object_type', d.defaclobjtype, 'raw_acl', d.defaclacl::text,
    'grants', (select jsonb_agg(jsonb_build_object('grantor', pg_get_userbyid(a.grantor),
      'grantee', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee)::text end,
      'privilege', a.privilege_type, 'grantable', a.is_grantable)
      order by a.grantee, a.privilege_type) from aclexplode(d.defaclacl) a))
    order by d.defaclnamespace) from pg_default_acl d
    where d.defaclrole = (select oid from pg_roles where rolname = 'postgres')
      and d.defaclnamespace in (0, to_regnamespace('public')) and d.defaclobjtype = 'r'), '[]'::jsonb),
  'interpretation', jsonb_build_array(
    'Inspect every policy and inherited/SET-capable role; true SELECT alone does not prove exposure of unapproved reviews.',
    'A table-level false does not rule out a column grant; inspect effective column privileges as well.',
    'Default ACLs affect future objects only and do not explain away unexpected existing review grants.',
    'RLS can allow an authenticated customer to read their own non-approved review in the reviewed release baseline; the public backend API separately restricts delivery to Approved reviews and eligible products.',
    'Do not apply Migration 007, change grants/policies, or implement curation based solely on this capture. Return the JSON for review first.'
  )
) as reviews_verification;

rollback;
