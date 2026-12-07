-- PROPOSED Release 015. Prepare/review locally; separate database release approval.
-- Functions only. No existing table/helper/ACL/RLS/default or business-row changes.
-- Release 014 is NOT an SEO writer. Existing application adapters are not changed.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = pg_catalog, public;

do $preflight$
declare t text; who text; privilege_name text; relation pg_catalog.pg_class%rowtype;
begin
  if current_user<>'postgres' or current_setting('server_version_num')::integer not between 170000 and 179999 then
    raise exception 'RF_SEO015_POSTGRES_PG17_REQUIRED';
  end if;
  if (select count(*) from pg_catalog.pg_roles where rolname in ('anon','authenticated','service_role'))<>3
    or not (select rolbypassrls and not rolsuper from pg_catalog.pg_roles where rolname='service_role') then
    raise exception 'RF_SEO015_ROLE_PREREQUISITE';
  end if;
  if exists(select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('seo_snapshot_015','update_seo_page_015')) then
    raise exception 'RF_SEO015_FUNCTION_ALREADY_EXISTS';
  end if;
  foreach t in array array['seo_settings','admin_audit_logs','profiles','roles','user_roles','role_permissions','permissions'] loop
    select c.* into relation from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t;
    if not found or relation.relkind<>'r' or relation.relowner<>'postgres'::regrole
      or not relation.relrowsecurity or relation.relforcerowsecurity then
      raise exception 'RF_SEO015_TABLE_PREREQUISITE: %',t;
    end if;
    if not pg_catalog.has_table_privilege('service_role',relation.oid,'SELECT') then
      raise exception 'RF_SEO015_SERVICE_READ_REQUIRED: %',t;
    end if;
    if t not in ('seo_settings','admin_audit_logs') and not pg_catalog.has_table_privilege('service_role',relation.oid,'UPDATE') then
      raise exception 'RF_SEO015_AUTHORIZATION_LOCK_PRIVILEGE: %',t;
    end if;
  end loop;
  if not pg_catalog.has_table_privilege('service_role','public.seo_settings','INSERT,UPDATE')
    or not pg_catalog.has_table_privilege('service_role','public.admin_audit_logs','INSERT')
    or not pg_catalog.has_function_privilege('service_role','auth.role()','EXECUTE') then
    raise exception 'RF_SEO015_SERVICE_WRITE_PREREQUISITE';
  end if;
  -- has_table_privilege with a list means ANY, so check each required bit too.
  foreach privilege_name in array array['INSERT','UPDATE'] loop
    if not pg_catalog.has_table_privilege('service_role','public.seo_settings',privilege_name) then
      raise exception 'RF_SEO015_SERVICE_WRITE_PREREQUISITE';
    end if;
  end loop;
  if (select count(*) from pg_catalog.pg_attribute where attrelid='public.seo_settings'::regclass and attnum>0 and not attisdropped)<>14
    or exists(select 1 from (values ('id','uuid'),('page_key','text'),('route_path','text'),('title','text'),
      ('description','text'),('canonical_url','text'),('robots','text'),('og_title','text'),('og_description','text'),
      ('og_image_cloudinary_public_id','text'),('og_image_secure_url','text'),('active','boolean'),
      ('created_at','timestamp with time zone'),('updated_at','timestamp with time zone')) e(name,type_name)
      left join pg_catalog.pg_attribute a on a.attrelid='public.seo_settings'::regclass and a.attname=e.name and a.attnum>0 and not a.attisdropped
      where a.attnum is null or not a.attnotnull or pg_catalog.format_type(a.atttypid,a.atttypmod)<>e.type_name) then
    raise exception 'RF_SEO015_COLUMN_PREREQUISITE';
  end if;
  if not exists(select 1 from pg_catalog.pg_index where indrelid='public.seo_settings'::regclass and indisprimary and indisvalid and indisready and indislive)
    or (select count(*) from pg_catalog.pg_index where indrelid='public.seo_settings'::regclass and indisunique and indisvalid and indisready and indislive)<>4
    or not exists(select 1 from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid=i.indexrelid
      where i.indrelid='public.seo_settings'::regclass and c.relname='seo_settings_page_key_lower_uidx')
    or not exists(select 1 from pg_catalog.pg_index i join pg_catalog.pg_class c on c.oid=i.indexrelid
      where i.indrelid='public.seo_settings'::regclass and c.relname='seo_settings_route_lower_uidx') then
    raise exception 'RF_SEO015_INDEX_PREREQUISITE';
  end if;
  foreach t in array array['seo_settings','admin_audit_logs'] loop
    if exists(select 1 from pg_catalog.pg_class c cross join lateral pg_catalog.aclexplode(coalesce(c.relacl,pg_catalog.acldefault('r',c.relowner))) a
      where c.oid=('public.'||t)::regclass and a.grantee=0)
      or exists(select 1 from pg_catalog.pg_attribute c cross join lateral pg_catalog.aclexplode(c.attacl) a
        where c.attrelid=('public.'||t)::regclass and c.attnum>0 and not c.attisdropped and a.grantee in (0,'anon'::regrole,'authenticated'::regrole)) then
      raise exception 'RF_SEO015_PUBLIC_OR_COLUMN_ACL_DRIFT: %',t;
    end if;
    foreach who in array array['anon','authenticated'] loop
      foreach privilege_name in array array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
        if pg_catalog.has_table_privilege(who,('public.'||t)::regclass,privilege_name)
          or pg_catalog.has_table_privilege(who,('public.'||t)::regclass,privilege_name||' WITH GRANT OPTION') then
          raise exception 'RF_SEO015_BROWSER_PRIVILEGE_DRIFT: % %',t,who;
        end if;
      end loop;
      if pg_catalog.has_table_privilege(who,('public.'||t)::regclass,'SELECT WITH GRANT OPTION') then
        raise exception 'RF_SEO015_BROWSER_GRANT_OPTION';
      end if;
    end loop;
  end loop;
  if not exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.seo_settings'::regclass
    and tgname='seo_settings_set_updated_at' and tgfoid='public.set_updated_at()'::regprocedure
    and tgtype=19 and tgenabled='O' and not tgisinternal and tgqual is null and tgnargs=0)
    or not exists(select 1 from pg_catalog.pg_trigger where tgrelid='public.admin_audit_logs'::regclass
      and tgname='admin_audit_logs_immutable' and tgfoid='public.protect_admin_audit_log()'::regprocedure
      and tgtype=27 and tgenabled='O' and not tgisinternal and tgqual is null and tgnargs=0) then
    raise exception 'RF_SEO015_TRIGGER_PREREQUISITE';
  end if;
end;
$preflight$;

-- Service-only, read-only-in-behavior contract. VOLATILE deliberately sees writes
-- made earlier in the writer. Authorization, rows and revisions come from ONE
-- SELECT snapshot; GET readers take no row/table write locks.
create function public.seo_snapshot_015(p_actor_id uuid, p_canonical_origin text) returns jsonb
language plpgsql security invoker set search_path = '' as $snapshot$
declare result jsonb;
begin
  if current_user<>'service_role' or coalesce(auth.role(),'')<>'service_role' then
    raise exception using errcode='42501',message='RF_SEO_SERVICE_REQUIRED';
  end if;
  -- This release pins the already approved temporary origin. A future domain
  -- cutover requires a reviewed function replacement AND trusted server config.
  if p_canonical_origin is distinct from 'https://royalfusion.vercel.app' then
    raise exception using errcode='22023',message='RF_SEO_CANONICAL_CONFIGURATION';
  end if;
  with mapping(page_key,route_path,position) as (values
    ('home','/',0),('shop','/shop',1),('collections','/collections',2),('attars','/attars',3),('about','/about',4),('contact','/contact',5)
  ), eligibility as materialized (
    select exists(select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
      join public.profiles pr on pr.id=ur.user_id join public.role_permissions rp on rp.role_id=r.id
      join public.permissions pe on pe.id=rp.permission_id
      where ur.user_id=p_actor_id and ur.active and pr.status='Active' and r.active and r.key='admin' and pe.key='*') as allowed
  ), relevant as materialized (
    select s.* from public.seo_settings s where lower(s.page_key) in(select page_key from mapping)
      or lower(s.route_path) in(select route_path from mapping)
  ), fingerprints as materialized (
    select s.*,pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to((pg_catalog.to_jsonb(s)||pg_catalog.jsonb_build_object(
      'created_at',pg_catalog.to_char(s.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'updated_at',pg_catalog.to_char(s.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')))::text,'UTF8')),'hex') as token
    from relevant s
  ) select pg_catalog.jsonb_build_object('contractVersion',15,'canonicalOrigin',p_canonical_origin,
    '_actorAllowed',(select allowed from eligibility),
    '_identityConflict',exists(select 1 from relevant s where not exists(select 1 from mapping m where m.page_key=s.page_key and m.route_path=s.route_path)),
    '_invalidTimestamp',exists(select 1 from relevant s where not(pg_catalog.isfinite(s.created_at) and pg_catalog.isfinite(s.updated_at))),
    'pages',(select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('pageKey',m.page_key,'routePath',m.route_path,
      'metadata',pg_catalog.jsonb_build_object('title',coalesce(s.title,''),'description',coalesce(s.description,''),
        'canonicalUrl',coalesce(s.canonical_url,''),'ogTitle',coalesce(s.og_title,''),'ogDescription',coalesce(s.og_description,'')),
      'readOnly',pg_catalog.jsonb_build_object('active',s.active,'robots',s.robots,
        'ogImage',s.og_image_secure_url,'ogImagePublicId',s.og_image_cloudinary_public_id),
      'updatedAt',pg_catalog.to_char(s.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'revision',pg_catalog.jsonb_build_object('contractVersion',15,'pageKey',m.page_key,'routePath',m.route_path,
        'state',case when s.id is null then 'absent' else 'present' end,'token',s.token)) order by m.position)
      from mapping m left join fingerprints s on s.page_key=m.page_key and s.route_path=m.route_path)) into result;
  if (result->>'_actorAllowed')::boolean is distinct from true then
    raise exception using errcode='42501',message='RF_SEO_ACTOR_DENIED';
  end if;
  if (result->>'_identityConflict')::boolean or (result->>'_invalidTimestamp')::boolean then
    raise exception using errcode='55000',message='RF_SEO_INVALID_EXISTING_IDENTITY';
  end if;
  return result-array['_actorAllowed','_identityConflict','_invalidTimestamp'];
end;
$snapshot$;

create function public.update_seo_page_015(p_page_key text,p_patch jsonb,p_expected_revision jsonb,
  p_actor_id uuid,p_request_id text,p_canonical_origin text) returns jsonb
language plpgsql security invoker set search_path = '' as $writer$
declare
  v_path text; v_snapshot jsonb; v_before jsonb; v_after jsonb; v_final jsonb;
  v_row public.seo_settings%rowtype; v_saved public.seo_settings%rowtype; v_old jsonb; v_new jsonb;
  v_field text; v_value text; v_limit integer; v_units integer; v_keys jsonb:='[]';
  v_audit uuid; v_audit_metadata jsonb; v_count integer; v_operation text;
begin
  if current_user<>'service_role' or coalesce(auth.role(),'')<>'service_role' then
    raise exception using errcode='42501',message='RF_SEO_SERVICE_REQUIRED';
  end if;
  if pg_catalog.current_setting('transaction_isolation')<>'read committed' then
    raise exception using errcode='25001',message='RF_SEO_READ_COMMITTED_REQUIRED';
  end if;
  v_path:=case p_page_key when 'home' then '/' when 'shop' then '/shop' when 'collections' then '/collections'
    when 'attars' then '/attars' when 'about' then '/about' when 'contact' then '/contact' end;
  if v_path is null or p_actor_id is null or p_request_id is null or p_request_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or p_canonical_origin is distinct from 'https://royalfusion.vercel.app' then
    raise exception using errcode='22023',message='RF_SEO_INVALID_REQUEST';
  end if;
  if p_patch is null or pg_catalog.jsonb_typeof(p_patch) is distinct from 'object' or p_patch='{}'::jsonb
    or pg_catalog.octet_length(p_patch::text)>16384 then
    raise exception using errcode='22023',message='RF_SEO_INVALID_PATCH';
  end if;
  if exists(select 1 from pg_catalog.jsonb_each(p_patch) e where e.key not in ('title','description','canonicalUrl','ogTitle','ogDescription')
    or pg_catalog.jsonb_typeof(e.value)<>'string') then
    raise exception using errcode='22023',message='RF_SEO_UNSUPPORTED_FIELD';
  end if;
  if p_expected_revision is null or pg_catalog.jsonb_typeof(p_expected_revision) is distinct from 'object' then
    raise exception using errcode='22023',message='RF_SEO_INVALID_REVISION';
  end if;
  if (select count(*) from pg_catalog.jsonb_object_keys(p_expected_revision))<>5
    or p_expected_revision->'contractVersion' is distinct from '15'::jsonb
    or p_expected_revision->>'pageKey' is distinct from p_page_key
    or p_expected_revision->>'routePath' is distinct from v_path
    or coalesce(p_expected_revision->>'state','') not in ('absent','present')
    or not(p_expected_revision ? 'token')
    or (p_expected_revision->>'state'='absent' and p_expected_revision->'token' is distinct from 'null'::jsonb)
    or (p_expected_revision->>'state'='present' and (pg_catalog.jsonb_typeof(p_expected_revision->'token') is distinct from 'string'
      or (p_expected_revision->>'token') !~ '^[0-9a-f]{64}$')) then
    raise exception using errcode='22023',message='RF_SEO_INVALID_REVISION';
  end if;

  -- Same authorization row-lock order/footprint as Release 014. Revocation,
  -- profile deactivation, role/key edits and permission unlinking must wait.
  perform 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
    join public.profiles pr on pr.id=ur.user_id join public.role_permissions rp on rp.role_id=r.id
    join public.permissions pe on pe.id=rp.permission_id
    where ur.user_id=p_actor_id and ur.active and pr.status='Active' and r.active and r.key='admin' and pe.key='*'
    for share of ur,r,pr,rp,pe;
  if not found then raise exception using errcode='42501',message='RF_SEO_ACTOR_DENIED'; end if;
  -- Transaction-held barrier protects absent keys against even noncooperating
  -- ordinary INSERT/UPDATE/DELETE. It is compatible with public ACCESS SHARE
  -- readers. NOWAIT avoids waiting on a writer that might need our auth locks.
  begin
    lock table public.seo_settings in share row exclusive mode nowait;
  exception when lock_not_available then
    raise exception using errcode='40001',message='RF_SEO_WRITE_CONFLICT';
  end;
  v_snapshot:=public.seo_snapshot_015(p_actor_id,p_canonical_origin);
  select p into v_before from pg_catalog.jsonb_array_elements(v_snapshot->'pages') p where p->>'pageKey'=p_page_key;
  if v_before->'revision' is distinct from p_expected_revision then
    raise exception using errcode='40001',message='RF_SEO_STALE_REVISION';
  end if;
  v_old:=v_before->'metadata'; v_new:=v_old;
  for v_field,v_value in select e.key,e.value#>>'{}' from pg_catalog.jsonb_each(p_patch) e order by e.key collate "C" loop
    v_value:=pg_catalog.btrim(v_value);
    v_new:=pg_catalog.jsonb_set(v_new,array[v_field],pg_catalog.to_jsonb(v_value),false);
    if v_old->>v_field is distinct from v_value then v_keys:=v_keys||pg_catalog.to_jsonb(v_field); end if;
  end loop;
  -- Validate the merged effective editable unit. UTF-16 units match the existing
  -- JS/Zod max limits, including supplementary Unicode characters (e.g. emoji).
  for v_field,v_value in select e.key,e.value#>>'{}' from pg_catalog.jsonb_each(v_new) e loop
    v_limit:=case v_field when 'title' then 70 when 'ogTitle' then 70 when 'canonicalUrl' then 2048 else 160 end;
    select pg_catalog.char_length(v_value)+count(*) filter(where pg_catalog.ascii(c)>65535)
      into v_units from pg_catalog.regexp_split_to_table(v_value,'') c;
    if v_units>v_limit or v_value ~ ('['||pg_catalog.chr(1)||'-'||pg_catalog.chr(31)||pg_catalog.chr(127)||'<>]')
      or (v_field='canonicalUrl' and v_value<>'' and v_value<>p_canonical_origin||v_path) then
      raise exception using errcode='22023',message='RF_SEO_INVALID_VALUE';
    end if;
  end loop;
  if v_keys='[]'::jsonb then
    return pg_catalog.jsonb_build_object('contractVersion',15,'pageKey',p_page_key,'changed',false,
      'page',v_before,'revision',v_before->'revision','auditId',null,'requestId',p_request_id);
  end if;
  if p_expected_revision->>'state'='absent' then
    v_operation:='create';
    -- No SELECT-then-UPDATE fallback for an expected-absent identity. New rows
    -- explicitly stay inactive instead of inheriting the table's active=true.
    begin
      insert into public.seo_settings(page_key,route_path,title,description,canonical_url,og_title,og_description,
        active,robots,og_image_cloudinary_public_id,og_image_secure_url)
      values(p_page_key,v_path,v_new->>'title',v_new->>'description',v_new->>'canonicalUrl',v_new->>'ogTitle',v_new->>'ogDescription',
        false,'index,follow','','') returning * into v_saved;
    exception when unique_violation then
      raise exception using errcode='40001',message='RF_SEO_CREATE_CONFLICT';
    end;
    if v_saved.active or v_saved.robots<>'index,follow' or v_saved.og_image_cloudinary_public_id<>'' or v_saved.og_image_secure_url<>'' then
      raise exception using errcode='55000',message='RF_SEO_PROTECTED_FIELD_CHANGED';
    end if;
  else
    v_operation:='update';
    select * into v_row from public.seo_settings where page_key=p_page_key and route_path=v_path;
    if not found then raise exception using errcode='40001',message='RF_SEO_STALE_REVISION'; end if;
    update public.seo_settings set title=v_new->>'title',description=v_new->>'description',canonical_url=v_new->>'canonicalUrl',
      og_title=v_new->>'ogTitle',og_description=v_new->>'ogDescription' where id=v_row.id and page_key=p_page_key and route_path=v_path
      returning * into v_saved;
    get diagnostics v_count=row_count;
    if v_count<>1 then raise exception using errcode='40001',message='RF_SEO_STALE_REVISION'; end if;
    if (pg_catalog.to_jsonb(v_saved)-array['title','description','canonical_url','og_title','og_description','updated_at'])
      is distinct from (pg_catalog.to_jsonb(v_row)-array['title','description','canonical_url','og_title','og_description','updated_at']) then
      raise exception using errcode='55000',message='RF_SEO_PROTECTED_FIELD_CHANGED';
    end if;
  end if;
  v_snapshot:=public.seo_snapshot_015(p_actor_id,p_canonical_origin);
  select p into v_after from pg_catalog.jsonb_array_elements(v_snapshot->'pages') p where p->>'pageKey'=p_page_key;
  if v_saved.page_key<>p_page_key or v_saved.route_path<>v_path or v_after->'metadata' is distinct from v_new
    or v_after->'revision'->>'state'<>'present' or v_after->'revision' is not distinct from v_before->'revision' then
    raise exception using errcode='55000',message='RF_SEO_RESULT_INVARIANT';
  end if;
  -- Mandatory audit. Any insertion/trigger/constraint failure rolls back BOTH
  -- the metadata row and audit, including when called by a surrounding transaction.
  v_audit_metadata:=pg_catalog.jsonb_build_object('contractVersion',15,'operation',v_operation,'pageKey',p_page_key,'routePath',v_path,
    'changedKeys',v_keys,'beforeRevision',v_before->'revision','afterRevision',v_after->'revision');
  insert into public.admin_audit_logs(admin_id,action,resource,resource_id,permission_key,request_id,metadata)
  values(p_actor_id,'seo.update','seo_settings',v_saved.id::text,'seo.manage',p_request_id,v_audit_metadata) returning id into v_audit;
  if v_audit is null or not exists(select 1 from public.admin_audit_logs a where a.id=v_audit and a.admin_id=p_actor_id
    and a.action='seo.update' and a.resource='seo_settings' and a.resource_id=v_saved.id::text and a.permission_key='seo.manage'
    and a.request_id=p_request_id and a.metadata=v_audit_metadata) then
    raise exception using errcode='55000',message='RF_SEO_AUDIT_REQUIRED';
  end if;
  v_final:=public.seo_snapshot_015(p_actor_id,p_canonical_origin);
  if v_final is distinct from v_snapshot then raise exception using errcode='55000',message='RF_SEO_AUDIT_RESULT_INVARIANT'; end if;
  return pg_catalog.jsonb_build_object('contractVersion',15,'pageKey',p_page_key,'changed',true,
    'page',v_after,'revision',v_after->'revision','auditId',v_audit,'requestId',p_request_id);
end;
$writer$;

-- Normalize ONLY the two new functions. Future function defaults may include
-- PUBLIC or other roles; removing only PUBLIC would not close inherited grants.
revoke all on function public.seo_snapshot_015(uuid,text) from PUBLIC,anon,authenticated,service_role;
revoke all on function public.update_seo_page_015(text,jsonb,jsonb,uuid,text,text) from PUBLIC,anon,authenticated,service_role;
do $new_function_acls$
declare fn oid; grantee_oid oid;
begin
  foreach fn in array array['public.seo_snapshot_015(uuid,text)'::regprocedure::oid,
    'public.update_seo_page_015(text,jsonb,jsonb,uuid,text,text)'::regprocedure::oid] loop
    for grantee_oid in select distinct a.grantee from pg_catalog.pg_proc p
      cross join lateral pg_catalog.aclexplode(coalesce(p.proacl,pg_catalog.acldefault('f',p.proowner))) a
      where p.oid=fn and a.grantee not in (0,p.proowner) loop
      execute pg_catalog.format('revoke all on function %s from %I restrict',fn::regprocedure,pg_catalog.pg_get_userbyid(grantee_oid));
    end loop;
  end loop;
end;
$new_function_acls$;
grant execute on function public.seo_snapshot_015(uuid,text) to service_role;
grant execute on function public.update_seo_page_015(text,jsonb,jsonb,uuid,text,text) to service_role;

do $postflight$
declare fn oid; who text;
begin
  foreach fn in array array['public.seo_snapshot_015(uuid,text)'::regprocedure::oid,
    'public.update_seo_page_015(text,jsonb,jsonb,uuid,text,text)'::regprocedure::oid] loop
    if exists(select 1 from pg_catalog.pg_proc p where p.oid=fn and
      (p.proowner<>'postgres'::regrole or p.prosecdef or p.proconfig is distinct from array['search_path=""']::text[]))
      or exists(select 1 from pg_catalog.pg_proc p cross join lateral pg_catalog.aclexplode(p.proacl) a
        where p.oid=fn and (a.grantee not in ('postgres'::regrole,'service_role'::regrole) or a.is_grantable)) then
      raise exception 'RF_SEO015_FUNCTION_SECURITY_DRIFT';
    end if;
    foreach who in array array['anon','authenticated'] loop
      if pg_catalog.has_function_privilege(who,fn,'EXECUTE') then raise exception 'RF_SEO015_BROWSER_EXECUTE'; end if;
    end loop;
    if not pg_catalog.has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'RF_SEO015_SERVICE_EXECUTE_REQUIRED'; end if;
  end loop;
end;
$postflight$;
commit;
