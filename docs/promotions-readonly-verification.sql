-- Inspection only. Prepared, not executed. No DDL, DML, permission changes or migrations.
begin transaction read only;

select current_database(), current_user;
select c.relname, pg_get_userbyid(c.relowner) as owner, c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as force_rls, c.relacl
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='promotions';

select column_name, data_type, udt_name, is_nullable, column_default
from information_schema.columns where table_schema='public' and table_name='promotions'
order by ordinal_position;

select conname, contype, pg_get_constraintdef(oid) as definition
from pg_constraint where conrelid=to_regclass('public.promotions') order by conname;
select indexname, indexdef from pg_indexes where schemaname='public' and tablename='promotions';
select policyname, permissive, roles, cmd, qual, with_check
from pg_policies where schemaname='public' and tablename='promotions';

select t.tgname, pg_get_triggerdef(t.oid) as trigger_definition, p.oid::regprocedure as function_name,
       p.prosecdef as security_definer, p.proconfig, pg_get_functiondef(p.oid) as function_definition
from pg_trigger t join pg_proc p on p.oid=t.tgfoid
where t.tgrelid=to_regclass('public.promotions') and not t.tgisinternal;

select coalesce(grantor.rolname,'PUBLIC') as grantor, coalesce(grantee.rolname,'PUBLIC') as grantee,
       a.privilege_type, a.is_grantable
from pg_class c join pg_namespace n on n.oid=c.relnamespace
cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
left join pg_roles grantor on grantor.oid=a.grantor left join pg_roles grantee on grantee.oid=a.grantee
where n.nspname='public' and c.relname='promotions';

select r.rolname, p.privilege, has_table_privilege(r.oid,'public.promotions',p.privilege) as effective_privilege
from pg_roles r cross join (values ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(privilege)
where r.rolname in ('anon','authenticated','service_role') order by r.rolname,p.privilege;
select r.rolname, case when current_setting('server_version_num')::integer >= 170000
  then has_table_privilege(r.oid,'public.promotions','MAINTAIN') else null end as effective_maintain
from pg_roles r where r.rolname in ('anon','authenticated','service_role');
select table_schema,table_name,column_name,grantee,privilege_type
from information_schema.column_privileges where table_schema='public' and table_name='promotions';
select key,description from public.permissions where key in ('homepage.manage','promotions.manage','products.read','catalog.read');

rollback;
