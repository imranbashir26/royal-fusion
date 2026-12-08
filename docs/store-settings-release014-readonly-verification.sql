-- Release 014 prerequisite AND post-migration diagnostic. PREPARED ONLY.
-- Run entire file as postgres in a fresh Supabase SQL Editor query. One JSON result.
-- Catalog/SELECT only. Does NOT call the writer, snapshot reader, auth or checkout RPCs.
-- Can run before installation: absent Release 014 functions are reported, not invoked.
-- Complements docs/store-settings-readonly-verification.sql (full four-table baseline).
-- Administrator relationships are aggregate counts only: no user UUID, name, email,
-- credentials, audit event contents or private settings values are returned.
begin transaction isolation level repeatable read read only;
with expected(signature) as (
  values ('public.settings_snapshot_014()'),
    ('public.update_site_settings_section(text,jsonb,jsonb,uuid,text)')
), functions as materialized (
  select e.signature,p.* from expected e left join pg_catalog.pg_proc p
    on p.oid=pg_catalog.to_regprocedure(e.signature)
), roles as materialized (
  select wanted.name,r.* from (values ('anon'),('authenticated'),('service_role')) wanted(name)
  left join pg_catalog.pg_roles r on r.rolname=wanted.name
), prerequisite_tables(name,required_service_privileges) as (
  values ('user_roles',array['SELECT','UPDATE']),('roles',array['SELECT','UPDATE']),
    ('profiles',array['SELECT','UPDATE']),('role_permissions',array['SELECT','UPDATE']),
    ('permissions',array['SELECT','UPDATE']),('admin_audit_logs',array['SELECT','INSERT'])
), prerequisite_relations as materialized (
  select wanted.*,c.*,n.nspname from prerequisite_tables wanted
  left join pg_catalog.pg_namespace n on n.nspname='public'
  left join pg_catalog.pg_class c on c.relnamespace=n.oid and c.relname=wanted.name
), required_authorization_columns(table_name,column_name,expected_type) as (
  values ('user_roles','user_id','uuid'),('user_roles','role_id','uuid'),('user_roles','active','boolean'),
    ('roles','id','uuid'),('roles','key','text'),('roles','active','boolean'),
    ('profiles','id','uuid'),('profiles','status','status'),
    ('role_permissions','role_id','uuid'),('role_permissions','permission_id','uuid'),
    ('permissions','id','uuid'),('permissions','key','text')
), authorization_columns as materialized (
  select wanted.*,a.attnum,a.atttypid,t.typtype,
    case wanted.expected_type
      when 'uuid' then a.atttypid='uuid'::regtype
      when 'boolean' then a.atttypid='boolean'::regtype
      when 'text' then a.atttypid in ('text'::regtype,'character varying'::regtype)
      when 'status' then a.atttypid in ('text'::regtype,'character varying'::regtype) or t.typtype='e'
    end as type_matches
  from required_authorization_columns wanted join prerequisite_relations r on r.name=wanted.table_name
  left join pg_catalog.pg_attribute a on a.attrelid=r.oid and a.attname=wanted.column_name and a.attnum>0 and not a.attisdropped
  left join pg_catalog.pg_type t on t.oid=a.atttypid
), authorization_readiness as materialized (
  select (select pg_catalog.bool_and(coalesce(c.type_matches,false)) from authorization_columns c)
    and not exists(select 1 from prerequisite_relations r join pg_catalog.pg_roles invoker on invoker.rolname=current_user
      where r.name<>'admin_audit_logs' and not coalesce(r.relkind in ('r','p')
        and pg_catalog.has_table_privilege(invoker.oid,r.oid,'SELECT')
        and (not r.relrowsecurity or invoker.rolsuper or invoker.rolbypassrls
          or (invoker.oid=r.relowner and not r.relforcerowsecurity)),false)) as ready
), authorization_xml as materialized (
  select ready,case when ready then pg_catalog.query_to_xml($counts$
    select jsonb_build_object(
      'relevant_permission_keys',(select coalesce(jsonb_agg(p.key order by p.key),'[]') from public.permissions p
        where p.key in ('*','settings.manage','settings.public.manage','settings.private.manage','payments.configure')),
      'admin_role_count',(select count(*) from public.roles where key='admin'),
      'active_admin_role_count',(select count(*) from public.roles where key='admin' and active),
      'wildcard_permission_count',(select count(*) from public.permissions where key='*'),
      'active_admin_wildcard_binding_count',(select count(*) from public.roles r
        join public.role_permissions rp on rp.role_id=r.id join public.permissions pe on pe.id=rp.permission_id
        where r.key='admin' and r.active and pe.key='*'),
      'active_admin_assignment_count',(select count(*) from public.user_roles ur join public.roles r on r.id=ur.role_id
        where ur.active and r.active and r.key='admin'),
      'eligible_actor_count',(select count(distinct ur.user_id) from public.user_roles ur join public.roles r on r.id=ur.role_id
        join public.profiles pr on pr.id=ur.user_id join public.role_permissions rp on rp.role_id=r.id
        join public.permissions pe on pe.id=rp.permission_id
        where ur.active and r.active and r.key='admin' and pr.status::text='Active' and pe.key='*'),
      'active_admin_assignments_without_active_profile',(select count(*) from public.user_roles ur
        join public.roles r on r.id=ur.role_id left join public.profiles pr on pr.id=ur.user_id
        where ur.active and r.active and r.key='admin' and (pr.id is null or pr.status::text<>'Active')),
      'admin_nonwildcard_permission_keys',(select coalesce(jsonb_agg(k order by k),'[]') from (
        select distinct pe.key k from public.roles r join public.role_permissions rp on rp.role_id=r.id
        join public.permissions pe on pe.id=rp.permission_id where r.key='admin' and pe.key<>'*') q)
    )::text as report
  $counts$,false,false,'') else xmlparse(document '<table/>') end as payload from authorization_readiness
), prerequisite_functions as materialized (
  select p.* from pg_catalog.pg_proc p where p.prokind in ('f','p') and (
    p.oid in (pg_catalog.to_regprocedure('public.protect_admin_audit_log()'),pg_catalog.to_regprocedure('public.has_permission(text)'),pg_catalog.to_regprocedure('auth.role()'))
    or p.oid in (select tgfoid from pg_catalog.pg_trigger where tgrelid in (select oid from prerequisite_relations) and not tgisinternal)
    or p.oid in (select d.refobjid from pg_catalog.pg_depend d where d.classid='pg_policy'::regclass
      and d.refclassid='pg_proc'::regclass and d.objid in (select oid from pg_catalog.pg_policy where polrelid in (select oid from prerequisite_relations)))
  )
)
select pg_catalog.jsonb_build_object(
  'captured_at',pg_catalog.transaction_timestamp(),'execution_role',current_user,
  'read_only',current_setting('transaction_read_only')::boolean,
  'functions',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'signature',f.signature,'exists',f.oid is not null,'owner',pg_catalog.pg_get_userbyid(f.proowner),
    'security_invoker',not f.prosecdef,'configuration',f.proconfig,
    'definition',case when f.oid is not null then pg_catalog.pg_get_functiondef(f.oid) end,
    'PUBLIC_execute',case when f.oid is not null then exists(select 1 from
      pg_catalog.aclexplode(coalesce(f.proacl,pg_catalog.acldefault('f',f.proowner))) a
      where a.grantee=0 and a.privilege_type='EXECUTE') end,
    'effective_execute',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.name,
      'execute',case when f.oid is not null then pg_catalog.has_function_privilege(r.name,f.oid,'EXECUTE') end,
      'grantable',case when f.oid is not null then pg_catalog.has_function_privilege(r.name,f.oid,'EXECUTE WITH GRANT OPTION') end,
      'schema_usage',pg_catalog.has_schema_privilege(r.name,'public','USAGE')) order by r.name) from roles r),
    'explicit_grants',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'grantor',pg_catalog.pg_get_userbyid(a.grantor),
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from pg_catalog.aclexplode(f.proacl) a),'[]'::jsonb)
  ) order by f.signature) from functions f),
  'legacy_three_argument_overload_absent',pg_catalog.to_regprocedure('public.update_site_settings_section(text,jsonb,jsonb)') is null,
  'all_named_writer_overloads',(select coalesce(pg_catalog.jsonb_agg(p.oid::regprocedure::text order by p.oid),'[]'::jsonb)
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='update_site_settings_section'),
  'site_identities',(select coalesce(pg_catalog.jsonb_agg(s.id order by s.id),'[]'::jsonb) from public.site_settings s),
  'private_setting_keys',(select coalesce(pg_catalog.jsonb_agg(k order by k),'[]'::jsonb)
    from public.site_settings s cross join lateral pg_catalog.jsonb_object_keys(
      case when pg_catalog.jsonb_typeof(s.settings)='object' then s.settings else '{}'::jsonb end) k where s.id='site'),
  'public_rows',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'key',p.key,'active',p.active,'updated_at',p.updated_at,'value_type',pg_catalog.jsonb_typeof(p.value)) order by p.key),'[]'::jsonb)
    from public.public_site_settings p),
  'shipping_methods',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',m.id,'code',m.code,'base_fee',m.base_fee,'free_shipping_threshold',m.free_shipping_threshold,'active',m.active)
    order by m.id),'[]'::jsonb) from public.shipping_methods m),
  'shipping_rates',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'id',r.id,'shipping_method_id',r.shipping_method_id,'fee',r.fee,'active',r.active)
    order by r.id),'[]'::jsonb) from public.shipping_rates r),
  'private_shipping_display',(select pg_catalog.jsonb_build_object(
    'defaultShippingFee',case when pg_catalog.jsonb_typeof(s.shipping->'defaultShippingFee')='number' then s.shipping->'defaultShippingFee' end,
    'freeShippingAbove',case when pg_catalog.jsonb_typeof(s.shipping->'freeShippingAbove')='number' then s.shipping->'freeShippingAbove' end)
    from public.site_settings s where s.id='site'),
  'public_shipping_display',(select pg_catalog.jsonb_build_object(
    'defaultShippingFee',case when pg_catalog.jsonb_typeof(p.value->'defaultShippingFee')='number' then p.value->'defaultShippingFee' end,
    'freeShippingAbove',case when pg_catalog.jsonb_typeof(p.value->'freeShippingAbove')='number' then p.value->'freeShippingAbove' end)
    from public.public_site_settings p where p.key='shipping'),
  'supported_private_payment_states',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'name',x->>'name','active',case when pg_catalog.jsonb_typeof(x->'active')='boolean' then x->'active' end) order by n),'[]'::jsonb)
    from public.site_settings s cross join lateral pg_catalog.jsonb_array_elements(
      case when pg_catalog.jsonb_typeof(s.payments)='array' then s.payments else '[]'::jsonb end) with ordinality e(x,n)
    where s.id='site' and x->>'name' in ('Cash on Delivery','Bank Transfer')),
  'supported_public_payment_states',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'name',x->>'name','active',case when pg_catalog.jsonb_typeof(x->'active')='boolean' then x->'active' end) order by n),'[]'::jsonb)
    from public.public_site_settings p cross join lateral pg_catalog.jsonb_array_elements(
      case when pg_catalog.jsonb_typeof(p.value)='array' then p.value else '[]'::jsonb end) with ordinality e(x,n)
    where p.key='payments' and x->>'name' in ('Cash on Delivery','Bank Transfer')),
  'audit',(select pg_catalog.jsonb_build_object(
    'service_select',case when r.oid is not null then pg_catalog.has_table_privilege('service_role',r.oid,'SELECT') end,
    'service_insert',case when r.oid is not null then pg_catalog.has_table_privilege('service_role',r.oid,'INSERT') end,
    'immutable_trigger_attachment_matches',exists(select 1 from pg_catalog.pg_trigger t
      where t.tgrelid=r.oid and t.tgname='admin_audit_logs_immutable' and not t.tgisinternal
        and t.tgenabled='O' and t.tgtype=27 and t.tgqual is null and t.tgnargs=0
        and t.tgfoid=pg_catalog.to_regprocedure('public.protect_admin_audit_log()')),
    'immutable_triggers',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',t.tgname,
      'enabled',t.tgenabled,'definition',pg_catalog.pg_get_triggerdef(t.oid,false)))
      from pg_catalog.pg_trigger t where t.tgrelid=r.oid and t.tgname='admin_audit_logs_immutable'))
    from prerequisite_relations r where r.name='admin_audit_logs'),
  'administrator_relationships',(select pg_catalog.jsonb_build_object('complete_unrestricted_read',a.ready,
    'shape_checks',(select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) order by table_name,column_name) from authorization_columns c),
    'counts',x.report::jsonb,
    'expected','One active admin role, wildcard definition/binding and eligible active assigned administrator; no nonwildcard admin bundle or invalid active assignment. No personal identities are returned.')
    from authorization_xml a left join lateral xmltable('/table/row' passing a.payload columns report text path 'report') x on true),
  'authorization_and_audit_tables',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'name',r.name,'exists',r.oid is not null,'owner',pg_catalog.pg_get_userbyid(r.relowner),
    'rls_enabled',r.relrowsecurity,'rls_forced',r.relforcerowsecurity,
    'required_service_privileges',r.required_service_privileges,
    'required_service_privileges_present',case when r.oid is not null then not exists(select 1
      from pg_catalog.unnest(r.required_service_privileges) privilege
      where not pg_catalog.has_table_privilege('service_role',r.oid,privilege)) end,
    'columns',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',a.attname,'type',pg_catalog.format_type(a.atttypid,a.atttypmod),
      'not_null',a.attnotnull) order by a.attnum) from pg_catalog.pg_attribute a where a.attrelid=r.oid and a.attnum>0 and not a.attisdropped),
    'constraints',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',c.conname,'definition',pg_catalog.pg_get_constraintdef(c.oid,false)) order by c.conname)
      from pg_catalog.pg_constraint c where c.conrelid=r.oid),
    'explicit_table_grants',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('grantor',pg_catalog.pg_get_userbyid(a.grantor),
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from pg_catalog.aclexplode(coalesce(r.relacl,pg_catalog.acldefault('r',r.relowner))) a),
    'explicit_column_grants',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('column',c.attname,
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by c.attnum,a.grantee,a.privilege_type)
      from pg_catalog.pg_attribute c cross join lateral pg_catalog.aclexplode(c.attacl) a
      where c.attrelid=r.oid and c.attnum>0 and not c.attisdropped),
    'effective_table_privileges',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',who.name,'privilege',privilege,
      'allowed',case when r.oid is not null and who.oid is not null then pg_catalog.has_table_privilege(who.oid,r.oid,privilege) end,
      'grantable',case when r.oid is not null and who.oid is not null then pg_catalog.has_table_privilege(who.oid,r.oid,privilege||' WITH GRANT OPTION') end)
      order by who.name,privilege) from roles who cross join pg_catalog.unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) privilege),
    'effective_column_privileges',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',who.name,'column',c.attname,
      'SELECT',case when who.oid is not null then pg_catalog.has_column_privilege(who.oid,r.oid,c.attnum,'SELECT') end,
      'INSERT',case when who.oid is not null then pg_catalog.has_column_privilege(who.oid,r.oid,c.attnum,'INSERT') end,
      'UPDATE',case when who.oid is not null then pg_catalog.has_column_privilege(who.oid,r.oid,c.attnum,'UPDATE') end,
      'REFERENCES',case when who.oid is not null then pg_catalog.has_column_privilege(who.oid,r.oid,c.attnum,'REFERENCES') end)
      order by who.name,c.attnum) from pg_catalog.pg_attribute c cross join roles who where c.attrelid=r.oid and c.attnum>0 and not c.attisdropped),
    'policies',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',p.polname,'command',p.polcmd,'permissive',p.polpermissive,
      'roles',(select pg_catalog.jsonb_agg(case when x=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(x)::text end order by x) from pg_catalog.unnest(p.polroles) x),
      'using',pg_catalog.pg_get_expr(p.polqual,p.polrelid,false),'with_check',pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid,false)) order by p.polname)
      from pg_catalog.pg_policy p where p.polrelid=r.oid),
    'triggers',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',t.tgname,'enabled',t.tgenabled,'internal',t.tgisinternal,
      'definition',pg_catalog.pg_get_triggerdef(t.oid,false),'function',t.tgfoid::regprocedure::text) order by t.tgname)
      from pg_catalog.pg_trigger t where t.tgrelid=r.oid)
  ) order by r.name) from prerequisite_relations r),
  'prerequisite_function_definitions',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'signature',p.oid::regprocedure::text,'owner',pg_catalog.pg_get_userbyid(p.proowner),
    'security_definer',p.prosecdef,'configuration',p.proconfig,'definition',pg_catalog.pg_get_functiondef(p.oid),
    'raw_acl',p.proacl::text,
    'explicit_grants',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'grantee',case when a.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end,
      'privilege',a.privilege_type,'grantable',a.is_grantable) order by a.grantee,a.privilege_type)
      from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a),
    'effective_execute',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',who.name,
      'allowed',case when who.oid is not null then pg_catalog.has_function_privilege(who.oid,p.oid,'EXECUTE') end)
      order by who.name) from roles who)) order by p.oid::regprocedure::text) from prerequisite_functions p),
  'database_roles_and_inheritance',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',who.name,'exists',who.oid is not null,
    'superuser',who.rolsuper,'bypass_rls',who.rolbypassrls,'inherit',who.rolinherit,'create_role',who.rolcreaterole,
    'schema_usage_public',case when who.oid is not null then pg_catalog.has_schema_privilege(who.oid,'public','USAGE') end,
    'schema_usage_auth',case when who.oid is not null and pg_catalog.to_regnamespace('auth') is not null then pg_catalog.has_schema_privilege(who.oid,'auth','USAGE') end,
    'membership',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',parent.rolname,
      'member',pg_catalog.pg_has_role(who.oid,parent.oid,'MEMBER'),'inherited_now',pg_catalog.pg_has_role(who.oid,parent.oid,'USAGE'),
      'can_set',pg_catalog.pg_has_role(who.oid,parent.oid,'SET'),'superuser',parent.rolsuper,'bypass_rls',parent.rolbypassrls) order by parent.rolname)
      from pg_catalog.pg_roles parent where who.oid is not null and parent.oid<>who.oid and pg_catalog.pg_has_role(who.oid,parent.oid,'MEMBER'))
  ) order by who.name) from roles who),
  'concurrency_contract',pg_catalog.jsonb_build_object(
    'barrier','Singleton FOR UPDATE, public_site_settings SHARE ROW EXCLUSIVE NOWAIT, ordered public FOR UPDATE; barrier held until caller transaction ends.',
    'checkout','ACCESS SHARE and ROW SHARE remain compatible; existing checkout takes singleton before public FOR SHARE.',
    'branching','Validated expected-absent keys INSERT only; no later SELECT can switch them to UPDATE.',
    'revision','Untouched projection revisions must remain equal; final post-audit snapshot must equal the returned revision.',
    'conflict','40001; all function settings/audit writes roll back. No blind automatic retry.'),
  'expected',pg_catalog.jsonb_build_object('functions',2,'writer_overloads',1,'owner','postgres',
    'security','INVOKER','search_path','empty; all application references schema-qualified',
    'execute','PUBLIC/anon/authenticated false; service_role true with no grant option',
    'business_data','Unchanged from approved pre-release capture: 200/5000; both supported methods enabled; all publication flags preserved.'),
  'limitations','No RPC execution, mutation, HTTP exposure, runtime authorization or concurrency test. Compare pre/post baseline JSON; metadata alone cannot prove complete behavioral safety. Review unexpected function literals before sharing.'
) as store_settings_release014_verification;
rollback;
