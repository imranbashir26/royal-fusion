-- PROPOSED Release 011 read-only inspection. Do not treat this as an installer.
-- Run the whole file before and after the separately approved migration, using
-- the postgres SQL Editor role. Save both result sets and compare every row.
-- Before migration, separately require the exact Release 010 full catalog hash
-- 127f33387da3b40f4663a2917b110e2b01f5837a55f99f7e63c539470c584c34
-- using the existing Release 006-010 catalog expression/verifier. A post-011
-- full catalog hash must be independently measured on PostgreSQL 17.11,
-- reviewed, and pinned in a successor manifest before claiming an exact
-- recognized post-011 database state. This file alone is not that manifest.
begin transaction isolation level repeatable read read only;
set local search_path = pg_catalog, public;
set local statement_timeout = '30s';

select current_user as sql_role,
       current_setting('server_version') as postgres_version,
       current_setting('transaction_read_only') as read_only,
       to_regclass('public.tester_packs') as pack_table;

select c.conname, c.contype, c.convalidated, c.conislocal,
       c.coninhcount, c.connoinherit, c.condeferrable,
       pg_get_constraintdef(c.oid, false) as definition
from pg_constraint c
where c.conrelid = to_regclass('public.tester_packs')
order by c.conname;

select count(*) as total_packs,
       count(*) filter (where mode = 'fixed') as fixed_packs,
       count(*) filter (where mode = 'configurable') as configurable_packs,
       min(minimum_units) filter (where mode = 'configurable') as lowest_minimum,
       max(minimum_units) filter (where mode = 'configurable') as highest_minimum,
       min(maximum_units) filter (where mode = 'configurable') as lowest_maximum,
       max(maximum_units) filter (where mode = 'configurable') as highest_maximum,
       count(*) filter (where mode = 'configurable' and
         (minimum_units is null or minimum_units < 2 or
          (maximum_units is not null and maximum_units < minimum_units))) as invalid_configurable_shapes,
       count(*) filter (where mode = 'fixed' and
         (minimum_units is not null or maximum_units is not null)) as invalid_fixed_shapes
from public.tester_packs;

with expected(signature) as (values
  ('public.tester_pack_definition_hash(uuid)'),
  ('public.save_tester_pack(uuid,jsonb,jsonb,text,text,uuid,text)'),
  ('public.checkout_v2_resolve(jsonb,boolean)')
)
select e.signature, p.oid is not null as present,
       case when p.oid is not null then
         encode(sha256(convert_to(replace(p.prosrc, E'\r\n', E'\n'), 'UTF8')), 'hex')
       end as body_sha256,
       owner.rolname as owner, p.prosecdef as security_definer,
       p.proconfig as function_config,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_execute
from expected e
left join pg_proc p on p.oid = to_regprocedure(e.signature)
left join pg_roles owner on owner.oid = p.proowner
order by e.signature;

select c.relname, c.relrowsecurity, c.relforcerowsecurity,
       owner.rolname as owner, c.relacl,
       (select coalesce(jsonb_agg(jsonb_build_array(p.polname, p.polcmd,
         pg_get_expr(p.polqual, p.polrelid), pg_get_expr(p.polwithcheck, p.polrelid))
         order by p.polname), '[]'::jsonb)
        from pg_policy p where p.polrelid = c.oid) as policies,
       (select coalesce(jsonb_agg(jsonb_build_array(t.tgname,
         pg_get_triggerdef(t.oid, false), t.tgenabled)
         order by t.tgname), '[]'::jsonb)
        from pg_trigger t where t.tgrelid = c.oid and not t.tgisinternal) as triggers
from pg_class c
join pg_roles owner on owner.oid = c.relowner
where c.oid = to_regclass('public.tester_packs');

rollback;
