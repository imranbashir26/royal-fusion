-- READ ONLY. Execute manually in Supabase SQL Editor after the approved Release 018 installation.
-- PostgreSQL 17 diagnostic only: catalog reads and aggregate row count; no customer values.
-- All effective privilege predicates include PUBLIC grants and inherited privileges.
-- Membership reachability is NOT equivalent to SET ROLE: inspect the separate SET result.
begin transaction isolation level repeatable read read only;
with recursive
relation as (
  select c.* from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relname='fragrance_requests'
), functions as (
  -- Include all named overloads so unexpected signatures cannot disappear from the report.
  select p.* from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('submit_fragrance_request_018','fragrance_request_statistics_018')
), checked_roles as (
  select oid,rolname from pg_catalog.pg_roles where rolname in ('anon','authenticated','service_role')
), table_privileges(privilege) as (
  values ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')
), column_privileges(privilege) as (
  values ('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')
), browser_paths(source_oid,target_oid,path_oids,path_names,steps,inherit_path,set_path) as (
  select r.oid,r.oid,array[r.oid],array[r.rolname::text],'[]'::jsonb,true,true
  from checked_roles r where r.rolname in ('anon','authenticated')
  union all
  select p.source_oid,m.roleid,p.path_oids || m.roleid,p.path_names || target.rolname::text,
    p.steps || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'member',member.rolname,'grantedRole',target.rolname,'grantor',pg_catalog.pg_get_userbyid(m.grantor),
      'inheritOption',m.inherit_option,'setOption',m.set_option,'adminOption',m.admin_option)),
    p.inherit_path and m.inherit_option,p.set_path and m.set_option
  from browser_paths p join pg_catalog.pg_auth_members m on m.member=p.target_oid
  join pg_catalog.pg_roles target on target.oid=m.roleid
  join pg_catalog.pg_roles member on member.oid=m.member
  where not m.roleid=any(p.path_oids)
), privileged_roles as (
  select r.oid,r.rolname from pg_catalog.pg_roles r
  where r.rolname in ('service_role','postgres','pg_read_all_data','pg_write_all_data',
      'pg_maintain','pg_database_owner','pg_read_server_files','pg_write_server_files',
      'pg_execute_server_program','pg_signal_backend','pg_checkpoint')
    or r.rolsuper or r.rolbypassrls or r.rolcreaterole or r.rolcreatedb
    or exists(select 1 from relation c where c.relowner=r.oid
      or exists(select 1 from table_privileges v where pg_catalog.has_table_privilege(r.oid,c.oid,v.privilege))
      or pg_catalog.has_any_column_privilege(r.oid,c.oid,'SELECT, INSERT, UPDATE, REFERENCES'))
    or exists(select 1 from functions f where f.proowner=r.oid
      or pg_catalog.has_function_privilege(r.oid,f.oid,'EXECUTE'))
), relevant_role_ids as (
  select oid from checked_roles union select oid from privileged_roles
  union select target_oid from browser_paths
), relevant_memberships as (
  -- Include grants to/from relevant roles, even when an edge disallows inheritance or SET.
  select m.* from pg_catalog.pg_auth_members m
  where m.member in(select oid from relevant_role_ids) or m.roleid in(select oid from relevant_role_ids)
), reported_role_ids as (
  select oid from relevant_role_ids
  union select member from relevant_memberships union select roleid from relevant_memberships
)
select pg_catalog.jsonb_build_object(
  'phase','POST',
  'execution',pg_catalog.jsonb_build_object('serverVersion',current_setting('server_version'),
    'currentRole',current_user,'sessionRole',session_user,
    'isolation',current_setting('transaction_isolation'),'readOnly',current_setting('transaction_read_only')),
  'expected','PRE: table/all named RPCs absent. POST: postgres ownership; RLS enabled, FORCE disabled; no policies; service SELECT/INSERT and RPC EXECUTE only, without grant options; no browser/PUBLIC access or privileged role-switching path.',
  'requiredRoles',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',n.name,'exists',r.oid is not null) order by n.name)
    from (values ('anon'),('authenticated'),('service_role'),('postgres')) n(name)
    left join pg_catalog.pg_roles r on r.rolname=n.name),
  'table',coalesce((select pg_catalog.jsonb_build_object(
    'kind',c.relkind,'owner',pg_catalog.pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,
    'acl',c.relacl,
    'expandedAcl',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'grantor',pg_catalog.pg_get_userbyid(x.grantor),
      'grantee',case when x.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(x.grantee) end,
      'privilege',x.privilege_type,'grantable',x.is_grantable) order by x.grantee,x.privilege_type)
      from pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) x),
    'effectivePrivileges',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.rolname,
      'privileges',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'privilege',v.privilege,'allowed',pg_catalog.has_table_privilege(r.oid,c.oid,v.privilege),
        'grantable',pg_catalog.has_table_privilege(r.oid,c.oid,v.privilege || ' WITH GRANT OPTION')) order by v.privilege)
        from table_privileges v)) order by r.rolname) from checked_roles r),
    'columns',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'name',a.attname,'type',pg_catalog.format_type(a.atttypid,a.atttypmod),'notNull',a.attnotnull,
      'generated',a.attgenerated,'default',pg_catalog.pg_get_expr(d.adbin,d.adrelid),
      'explicitAcl',a.attacl,
      'expandedExplicitAcl',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'grantor',pg_catalog.pg_get_userbyid(x.grantor),
        'grantee',case when x.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(x.grantee) end,
        'privilege',x.privilege_type,'grantable',x.is_grantable) order by x.grantee,x.privilege_type),'[]'::jsonb)
        from pg_catalog.aclexplode(a.attacl) x),
      'effectivePrivileges',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.rolname,
        'privileges',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'privilege',v.privilege,'allowed',pg_catalog.has_column_privilege(r.oid,c.oid,a.attnum,v.privilege),
          'grantable',pg_catalog.has_column_privilege(r.oid,c.oid,a.attnum,v.privilege || ' WITH GRANT OPTION')) order by v.privilege)
          from column_privileges v)) order by r.rolname) from checked_roles r)
      ) order by a.attnum)
      from pg_catalog.pg_attribute a left join pg_catalog.pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
      where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
    'constraints',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',k.conname,
      'validated',k.convalidated,'definition',pg_catalog.pg_get_constraintdef(k.oid,true)) order by k.conname)
      from pg_catalog.pg_constraint k where k.conrelid=c.oid),
    'indexes',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'definition',pg_catalog.pg_get_indexdef(i.indexrelid),'valid',i.indisvalid,'ready',i.indisready,'unique',i.indisunique)
      order by i.indexrelid) from pg_catalog.pg_index i where i.indrelid=c.oid),
    'policies',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',p.polname,
      'command',p.polcmd,'permissive',p.polpermissive,
      'roles',(select pg_catalog.jsonb_agg(case when role_oid=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(role_oid) end order by role_oid) from unnest(p.polroles) role_oid),
      'using',pg_catalog.pg_get_expr(p.polqual,p.polrelid),'check',pg_catalog.pg_get_expr(p.polwithcheck,p.polrelid)) order by p.polname),'[]'::jsonb)
      from pg_catalog.pg_policy p where p.polrelid=c.oid),
    'triggers',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',t.tgname,
      'enabled',t.tgenabled,'internal',t.tgisinternal,'definition',pg_catalog.pg_get_triggerdef(t.oid,true)) order by t.tgname),'[]'::jsonb)
      from pg_catalog.pg_trigger t where t.tgrelid=c.oid)
    ) from relation c),'null'::jsonb),
  'functions',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'signature',p.oid::regprocedure::text,'kind',p.prokind,'owner',pg_catalog.pg_get_userbyid(p.proowner),
    'securityDefiner',p.prosecdef,'configuration',p.proconfig,
    'definition',pg_catalog.pg_get_functiondef(p.oid),'acl',p.proacl,
    'expandedAcl',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'grantor',pg_catalog.pg_get_userbyid(x.grantor),
      'grantee',case when x.grantee=0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(x.grantee) end,
      'privilege',x.privilege_type,'grantable',x.is_grantable) order by x.grantee,x.privilege_type)
      from pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) x),
    'effectiveExecute',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.rolname,
      'execute',pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE'),
      'grantable',pg_catalog.has_function_privilege(r.oid,p.oid,'EXECUTE WITH GRANT OPTION')) order by r.rolname)
      from checked_roles r)) order by p.oid::regprocedure::text) from functions p),'[]'::jsonb),
  'roles',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('role',r.rolname,
    'superuser',r.rolsuper,'inheritDefault',r.rolinherit,'bypassRls',r.rolbypassrls,
    'createRole',r.rolcreaterole,'createDatabase',r.rolcreatedb,'canLogin',r.rolcanlogin,
    'privilegedTarget',r.oid in(select oid from privileged_roles)) order by r.rolname)
    from pg_catalog.pg_roles r where r.oid in(select oid from reported_role_ids)),
  'memberships',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'member',pg_catalog.pg_get_userbyid(m.member),'grantedRole',pg_catalog.pg_get_userbyid(m.roleid),
    'grantor',pg_catalog.pg_get_userbyid(m.grantor),'inheritOption',m.inherit_option,
    'setOption',m.set_option,'adminOption',m.admin_option) order by m.member,m.roleid,m.grantor),'[]'::jsonb)
    from relevant_memberships m),
  'browserRoleExposure',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'source',s.rolname,'target',t.rolname,'sameRole',s.oid=t.oid,
    'directMembership',exists(select 1 from pg_catalog.pg_auth_members m where m.member=s.oid and m.roleid=t.oid),
    'memberDirectOrTransitive',pg_catalog.pg_has_role(s.oid,t.oid,'MEMBER'),
    'privilegesAvailableWithoutSetRole',pg_catalog.pg_has_role(s.oid,t.oid,'USAGE'),
    'canSetRole',pg_catalog.pg_has_role(s.oid,t.oid,'SET'),
    'membershipPaths',(select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'path',p.path_names,'allEdgesInherit',p.inherit_path,'allEdgesSet',p.set_path,'steps',p.steps)
      order by p.path_names::text,p.steps::text),'[]'::jsonb)
      from browser_paths p where p.source_oid=s.oid and p.target_oid=t.oid)
    ) order by s.rolname,t.rolname)
    from checked_roles s cross join pg_catalog.pg_roles t
    where s.rolname in ('anon','authenticated')
      and t.oid in(select oid from reported_role_ids)),
  'permissionDefinitions',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'key',p.key,'description',p.description) order by p.key)
    from public.permissions p where p.key in ('*','contact_messages.manage')),
  'completedRequestCount',case when exists(select 1 from relation where relkind in ('r','p')) then
    ((pg_catalog.xpath('/table/row/total/text()',pg_catalog.query_to_xml(
      'select count(*) as total from public.fragrance_requests',false,false,'')))[1]::text)::bigint
    else null end
) as fragrance_requests_release018_verification;
rollback;
