-- PROPOSED Release 014: local preparation only. Separate database release approval required.
-- Historical migrations/008_settings_projection_rpc.sql is NOT executed or modified.
-- Installs functions only: no business-row, table ACL, policy or table-shape changes.
-- Intentionally no legacy 3-argument overload and no caller-supplied public projection.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = pg_catalog, public;

do $preflight$
declare t text; item pg_catalog.pg_class%rowtype; role_name text; privilege_name text;
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::integer not between 170000 and 179999 then
    raise exception 'RF_SETTINGS014_POSTGRES_PG17_REQUIRED';
  end if;
  if exists(select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('update_site_settings_section','settings_snapshot_014')) then
    raise exception 'RF_SETTINGS014_FUNCTION_ALREADY_EXISTS';
  end if;
  foreach t in array array['site_settings','public_site_settings','shipping_methods','shipping_rates'] loop
    select c.* into item from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t;
    if not found or item.relkind<>'r' or item.relowner<>'postgres'::regrole
      or not item.relrowsecurity or item.relforcerowsecurity then
      raise exception 'RF_SETTINGS014_TABLE_PREREQUISITE: %',t;
    end if;
    if exists(select 1 from pg_catalog.aclexplode(coalesce(item.relacl,pg_catalog.acldefault('r',item.relowner))) a where a.grantee=0)
      or exists(select 1 from pg_catalog.pg_attribute c cross join lateral pg_catalog.aclexplode(c.attacl) a
        where c.attrelid=item.oid and c.attnum>0 and not c.attisdropped and a.grantee=0) then
      raise exception 'RF_SETTINGS014_PUBLIC_GRANT_DRIFT: %',t;
    end if;
    foreach role_name in array array['anon','authenticated'] loop
      foreach privilege_name in array array['INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
        if pg_catalog.has_table_privilege(role_name,item.oid,privilege_name) then
          raise exception 'RF_SETTINGS014_BROWSER_GRANT_DRIFT: % %',t,role_name;
        end if;
      end loop;
      if exists(select 1 from pg_catalog.pg_attribute c where c.attrelid=item.oid and c.attnum>0 and not c.attisdropped
        and (pg_catalog.has_column_privilege(role_name,item.oid,c.attnum,'INSERT')
          or pg_catalog.has_column_privilege(role_name,item.oid,c.attnum,'UPDATE')
          or pg_catalog.has_column_privilege(role_name,item.oid,c.attnum,'REFERENCES'))) then
        raise exception 'RF_SETTINGS014_BROWSER_COLUMN_GRANT_DRIFT: % %',t,role_name;
      end if;
    end loop;
    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE'] loop
      if not pg_catalog.has_table_privilege('service_role',item.oid,privilege_name) then
        raise exception 'RF_SETTINGS014_SERVICE_PRIVILEGE_REQUIRED: % %',t,privilege_name;
      end if;
    end loop;
  end loop;
  if not exists(select 1 from public.site_settings where id='site') then
    raise exception 'RF_SETTINGS014_SITE_SINGLETON_REQUIRED';
  end if;
  if not pg_catalog.has_table_privilege('service_role','public.admin_audit_logs','INSERT')
    or not pg_catalog.has_table_privilege('service_role','public.admin_audit_logs','SELECT')
    or not exists(select 1 from pg_catalog.pg_trigger t where t.tgrelid='public.admin_audit_logs'::regclass
      and t.tgname='admin_audit_logs_immutable' and not t.tgisinternal and t.tgenabled='O'
      and t.tgfoid='public.protect_admin_audit_log()'::regprocedure and t.tgtype=27) then
    raise exception 'RF_SETTINGS014_ATOMIC_AUDIT_PREREQUISITE';
  end if;
  foreach t in array array['user_roles','roles','profiles','role_permissions','permissions'] loop
    if not pg_catalog.has_table_privilege('service_role',('public.'||t)::regclass,'SELECT')
      or not pg_catalog.has_table_privilege('service_role',('public.'||t)::regclass,'UPDATE') then
      raise exception 'RF_SETTINGS014_AUTHORIZATION_READ_REQUIRED: %',t;
    end if;
  end loop;
end;
$preflight$;

-- A VOLATILE read helper deliberately sees writes made earlier inside the writer.
-- Its single SELECT captures returned values and their fingerprints from ONE snapshot.
-- Hashes are concurrency tokens, not credentials; never expose this service-only reader publicly.
create function public.settings_snapshot_014() returns jsonb
language plpgsql security invoker set search_path = '' as $snapshot$
declare result jsonb;
begin
  if current_user <> 'service_role' or coalesce(auth.role(),'') <> 'service_role' then
    raise exception using errcode='42501',message='RF_SETTINGS_SERVICE_REQUIRED';
  end if;
  with s as materialized (
    select x.*,pg_catalog.to_jsonb(x)-'updated_at'||pg_catalog.jsonb_build_object('updated_at',
      pg_catalog.to_char(x.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) as canonical
    from public.site_settings x where x.id='site'
  ), p as materialized (
    select x.*,pg_catalog.to_jsonb(x)-'updated_at'||pg_catalog.jsonb_build_object('updated_at',
      pg_catalog.to_char(x.updated_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) as canonical
    from public.public_site_settings x where x.key=any(array['settings','branding','contact','commerce','shipping','payments','homepage'])
  ) select pg_catalog.jsonb_build_object('revision',pg_catalog.jsonb_build_object(
      'site',pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(s.canonical::text,'UTF8')),'hex'),
      'public',(select pg_catalog.jsonb_object_agg(k,case when p.key is not null then
        pg_catalog.to_jsonb(pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p.canonical::text,'UTF8')),'hex'))
        else 'null'::jsonb end) from pg_catalog.unnest(array['settings','branding','contact','commerce','shipping','payments','homepage']) k
        left join p on p.key=k)),
    'settings',(select coalesce(pg_catalog.jsonb_object_agg(e.key,e.value),'{}'::jsonb)
      from pg_catalog.jsonb_each(case when pg_catalog.jsonb_typeof(s.settings)='object' then s.settings else '{}'::jsonb end) e
      where e.key=any(array['brandName','logo','favicon','currency','whatsappNumber','phoneNumber','emailAddress','businessAddress',
        'googleMapsUrl','instagramLink','facebookLink','tiktokLink','youtubeLink','footerDescription','copyrightText',
        'contactReceiverEmail','announcementEnabled','announcementText','announcementCtaLabel','announcementCtaUrl'])),
    'homepage',(select coalesce(pg_catalog.jsonb_object_agg(e.key,e.value),'{}'::jsonb)
      from pg_catalog.jsonb_each(case when pg_catalog.jsonb_typeof(s.homepage)='object' then s.homepage else '{}'::jsonb end) e
      where e.key=any(array['heroEyebrow','heroHeading','heroSubtitle','heroImage','heroImageAlt','primaryCtaText','primaryCtaLink',
        'secondaryCtaText','secondaryCtaLink','collectionTitle','collectionText','promotionalBannerText',
        'featuredProductIds','bestSellerProductIds','featuredCategoryIds'])),
    'shipping',(select coalesce(pg_catalog.jsonb_object_agg(e.key,e.value),'{}'::jsonb)
      from pg_catalog.jsonb_each(case when pg_catalog.jsonb_typeof(s.shipping)='object' then s.shipping else '{}'::jsonb end) e
      where e.key=any(array['defaultShippingFee','freeShippingAbove','deliveryTimeText','courierInformation',
        'shippingPolicyText','returnPolicyText','exchangePolicyText'])),
    'payments',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',x->'name','active',x->'active') order by n)
      from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(s.payments)='array' then s.payments else '[]'::jsonb end)
        with ordinality e(x,n) where x->>'name' in ('Cash on Delivery','Bank Transfer')),'[]'::jsonb),
    'publicRows',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('key',p.key,'active',p.active,
      'value',case when p.key='payments' then coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',x->'name','active',x->'active') order by n)
        from pg_catalog.jsonb_array_elements(case when pg_catalog.jsonb_typeof(p.value)='array' then p.value else '[]'::jsonb end)
          with ordinality e(x,n) where x->>'name' in ('Cash on Delivery','Bank Transfer')),'[]'::jsonb)
      else p.value end) order by p.key collate "C") from p),'[]'::jsonb),
    'updatedAt',s.updated_at,'contractVersion',14) into result from s;
  if result is null then raise exception using errcode='55000',message='RF_SETTINGS_SINGLETON_MISSING'; end if;
  return result;
end;
$snapshot$;

create function public.update_site_settings_section(
  p_section text,p_patch jsonb,p_expected_revision jsonb,p_actor_id uuid,p_request_id text
) returns jsonb language plpgsql security invoker set search_path = '' as $writer$
declare
  v_site public.site_settings%rowtype;
  v_snapshot jsonb; v_after jsonb; v_projection jsonb:='{}'; v_new jsonb; v_old jsonb;
  v_keys text[]:=array['settings','branding','contact','commerce','shipping','payments','homepage'];
  v_specs jsonb; v_spec jsonb; v_key text; v_value jsonb; v_text text; v_kind text;
  v_target text; v_field text; v_host text; v_path text; v_item jsonb; v_desired jsonb;
  v_changed boolean:=false; v_count integer; v_audit_id uuid; v_sorted_keys jsonb;
begin
  if current_user <> 'service_role' or coalesce(auth.role(),'') <> 'service_role' then
    raise exception using errcode='42501',message='RF_SETTINGS_SERVICE_REQUIRED';
  end if;
  if p_section='shipping' then
    raise exception using errcode='55000',message='RF_SETTINGS_SHIPPING_MANAGED_SEPARATELY';
  end if;
  if p_section is null or p_section not in ('settings','homepage','payments')
    or p_actor_id is null or p_request_id is null or p_request_id !~ '^[A-Za-z0-9._:-]{1,128}$'
    or p_patch is null or pg_catalog.octet_length(p_patch::text)>32768
    or p_expected_revision is null or pg_catalog.jsonb_typeof(p_expected_revision) is distinct from 'object' then
    raise exception using errcode='22023',message='RF_SETTINGS_INVALID_REQUEST';
  end if;
  if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(p_expected_revision))<>2
    or pg_catalog.jsonb_typeof(p_expected_revision->'site') is distinct from 'string'
    or coalesce(p_expected_revision->>'site','') !~ '^[0-9a-f]{64}$'
    or pg_catalog.jsonb_typeof(p_expected_revision->'public') is distinct from 'object' then
    raise exception using errcode='22023',message='RF_SETTINGS_INVALID_REQUEST';
  end if;
  if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(p_expected_revision->'public'))<>7
    or exists(select 1 from pg_catalog.jsonb_each(p_expected_revision->'public') e
      where not(e.key=any(v_keys)) or (e.value<>'null'::jsonb and
        (pg_catalog.jsonb_typeof(e.value)<>'string' or (e.value#>>'{}') !~ '^[0-9a-f]{64}$'))) then
    raise exception using errcode='22023',message='RF_SETTINGS_INVALID_REVISION';
  end if;

  -- Preserve the approved single-admin authority; HTTP must still resolve a live
  -- authenticated administrator session and bind this actor from that session.
  perform 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
    join public.profiles pr on pr.id=ur.user_id join public.role_permissions rp on rp.role_id=r.id
    join public.permissions pe on pe.id=rp.permission_id
    where ur.user_id=p_actor_id and ur.active and pr.status='Active' and r.active and r.key='admin' and pe.key='*'
    for share of ur,r,pr,rp,pe;
  if not found then raise exception using errcode='42501',message='RF_SETTINGS_ACTOR_DENIED'; end if;

  -- Same leading lock order as checkout: singleton, then projection keys in order.
  select * into v_site from public.site_settings where id='site' for update;
  if not found then raise exception using errcode='55000',message='RF_SETTINGS_SINGLETON_MISSING'; end if;
  -- Row locks cannot protect absent keys. Hold a table write barrier until the
  -- CALLER transaction ends: ordinary INSERT/UPDATE/DELETE (even by postgres)
  -- must wait. ACCESS SHARE and checkout's ROW SHARE reads remain compatible.
  -- NOWAIT avoids waiting on a writer that might itself need our singleton lock.
  begin
    lock table public.public_site_settings in share row exclusive mode nowait;
  exception when lock_not_available then
    raise exception using errcode='40001',message='RF_SETTINGS_PROJECTION_WRITE_CONFLICT';
  end;
  perform p.key from public.public_site_settings p where p.key=any(v_keys)
    order by p.key collate "C" for update;
  v_snapshot:=public.settings_snapshot_014();
  if v_snapshot->'revision' is distinct from p_expected_revision then
    raise exception using errcode='40001',message='RF_SETTINGS_STALE_REVISION';
  end if;
  -- Revision accepted. No projection existence decision may replace this base.
  if not pg_catalog.isfinite(v_site.updated_at) then
    raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_STATE';
  end if;

  if p_section in ('settings','homepage') then
    if pg_catalog.jsonb_typeof(p_patch) is distinct from 'object' or p_patch='{}'::jsonb then
      raise exception using errcode='22023',message='RF_SETTINGS_INVALID_PATCH';
    end if;
    if p_section='settings' then
      v_old:=v_site.settings;
      -- [projection key, projection field, maximum length, validation kind].
      -- contactReceiverEmail is deliberately private and has no projection target.
      v_specs:='{"brandName":["branding","brandName",120,"required"],"logo":["branding","logoUrl",2048,"link"],"favicon":["branding","faviconUrl",2048,"link"],"currency":["branding","currency",3,"currency"],"whatsappNumber":["contact","whatsapp",40,"phone"],"phoneNumber":["contact","phone",40,"phone"],"emailAddress":["contact","email",254,"email"],"businessAddress":["contact","businessAddress",500,"address"],"googleMapsUrl":["settings","googleMapsUrl",2048,"https"],"instagramLink":["contact","instagram",2048,"instagram"],"facebookLink":["contact","facebook",2048,"facebook"],"tiktokLink":["contact","tiktok",2048,"tiktok"],"youtubeLink":["contact","youtube",2048,"youtube"],"footerDescription":["settings","footerDescription",2000,"text"],"copyrightText":["settings","copyrightText",500,"text"],"contactReceiverEmail":[null,null,254,"email"],"announcementEnabled":["commerce","announcementEnabled",0,"boolean"],"announcementText":["commerce","announcementText",500,"text"],"announcementCtaLabel":["commerce","announcementCtaLabel",100,"text"],"announcementCtaUrl":["commerce","announcementCtaUrl",2048,"link"]}'::jsonb;
    else
      v_old:=v_site.homepage;
      v_specs:='{"heroEyebrow":["homepage","heroEyebrow",160,"text"],"heroHeading":["homepage","heroHeading",300,"text"],"heroSubtitle":["homepage","heroSubtitle",1000,"text"],"heroImage":["homepage","heroImage",2048,"link"],"heroImageAlt":["homepage","heroImageAlt",300,"text"],"primaryCtaText":["homepage","primaryCtaText",100,"text"],"primaryCtaLink":["homepage","primaryCtaLink",2048,"link"],"secondaryCtaText":["homepage","secondaryCtaText",100,"text"],"secondaryCtaLink":["homepage","secondaryCtaLink",2048,"link"],"collectionTitle":["homepage","collectionTitle",200,"text"],"collectionText":["homepage","collectionText",1000,"text"],"promotionalBannerText":["homepage","promotionalBannerText",500,"text"],"featuredProductIds":["homepage","featuredProductIds",30,"ids"],"bestSellerProductIds":["homepage","bestSellerProductIds",30,"ids"],"featuredCategoryIds":["homepage","featuredCategoryIds",30,"ids"]}'::jsonb;
    end if;
    if pg_catalog.jsonb_typeof(v_old) is distinct from 'object' then
      raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_STATE';
    end if;
    for v_key,v_value in select key,value from pg_catalog.jsonb_each(p_patch) loop
      v_spec:=v_specs->v_key;
      if v_spec is null then raise exception using errcode='22023',message='RF_SETTINGS_UNSUPPORTED_KEY'; end if;
      v_kind:=v_spec->>3;
      if v_kind='boolean' then
        if pg_catalog.jsonb_typeof(v_value) is distinct from 'boolean' then
          raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
      elsif v_kind='ids' then
        if pg_catalog.jsonb_typeof(v_value) is distinct from 'array' then
          raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        if pg_catalog.jsonb_array_length(v_value)>30 then raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        for v_item in select value from pg_catalog.jsonb_array_elements(v_value) loop
          if pg_catalog.jsonb_typeof(v_item)<>'string' or (v_item#>>'{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
            raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        end loop;
      else
        if pg_catalog.jsonb_typeof(v_value) is distinct from 'string' then
          raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        v_text:=v_value#>>'{}';
        if pg_catalog.char_length(v_text)>(v_spec->>2)::integer or v_text<>pg_catalog.btrim(v_text)
          or v_text ~ '[[:cntrl:]]' and v_kind<>'text' then
          raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        if (v_kind='required' and v_text='') or (v_kind='currency' and v_text<>'PKR')
          or (v_kind='address' and (pg_catalog.lower(v_text)='karachi, pakistan' or v_text ~* '^fictional address')) then
          raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        if v_kind='phone' and v_text<>'' and (v_text !~ '^[+0-9(). -]+$'
          or pg_catalog.length(pg_catalog.regexp_replace(v_text,'[^0-9]','','g')) not between 10 and 15
          or pg_catalog.regexp_replace(v_text,'[^0-9]','','g') ~ '([0-9])\1{6,}$') then
          raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        if v_kind='email' and v_text<>'' and (v_text !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
          or pg_catalog.lower(v_text) like '%.invalid' or pg_catalog.lower(v_text)='hello@royalfusion.pk') then
          raise exception using errcode='22023',message='RF_SETTINGS_INVALID_VALUE'; end if;
        if v_kind in ('link','https','instagram','facebook','tiktok','youtube') and v_text<>'' then
          if v_text ~ '[[:space:][:cntrl:]]' or pg_catalog.strpos(v_text,pg_catalog.chr(92))>0
            or v_text ~* '(replace-cloud-name|%0a|%0d|%5c)' then
            raise exception using errcode='22023',message='RF_SETTINGS_INVALID_URL'; end if;
          if v_kind='link' and v_text ~ '^/($|[^/])' and v_text !~* '^/%2f' then null;
          else
            -- Deliberately conservative HTTPS subset; backend retains full Zod/URL validation.
            if v_text !~* '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:443)?([/?#]|$)' then
              raise exception using errcode='22023',message='RF_SETTINGS_INVALID_URL'; end if;
            v_host:=pg_catalog.lower((pg_catalog.regexp_match(v_text,'^https://([^/?#]+)','i'))[1]);
            if pg_catalog.strpos(v_host,'@')>0 then raise exception using errcode='22023',message='RF_SETTINGS_INVALID_URL'; end if;
            v_host:=pg_catalog.regexp_replace(v_host,':443$','');
            v_path:=pg_catalog.substring(v_text,'^https://[^/?#]+(/[^?#]*)');
            if v_kind in ('instagram','facebook','tiktok','youtube') and (
              coalesce(pg_catalog.length(v_path),0)<=1 or not(
                (v_kind='instagram' and v_host ~ '(^|\.)instagram\.com$')
                or (v_kind='facebook' and v_host ~ '(^|\.)(facebook\.com|fb\.com)$')
                or (v_kind='tiktok' and v_host ~ '(^|\.)tiktok\.com$')
                or (v_kind='youtube' and v_host ~ '(^|\.)(youtube\.com|youtu\.be)$'))) then
              raise exception using errcode='22023',message='RF_SETTINGS_INVALID_URL'; end if;
          end if;
        end if;
      end if;
      v_target:=v_spec->>0; v_field:=v_spec->>1;
      if v_target is not null then
        v_projection:=pg_catalog.jsonb_set(v_projection,array[v_target],
          coalesce(v_projection->v_target,'{}'::jsonb)||pg_catalog.jsonb_build_object(v_field,v_value),true);
      end if;
    end loop;
    v_new:=v_old||p_patch;
  else
    if pg_catalog.jsonb_typeof(p_patch) is distinct from 'array' then
      raise exception using errcode='22023',message='RF_SETTINGS_INVALID_PAYMENTS'; end if;
    if pg_catalog.jsonb_array_length(p_patch)<>2 then raise exception using errcode='22023',message='RF_SETTINGS_INVALID_PAYMENTS'; end if;
    for v_item in select value from pg_catalog.jsonb_array_elements(p_patch) loop
      if pg_catalog.jsonb_typeof(v_item) is distinct from 'object' then raise exception using errcode='22023',message='RF_SETTINGS_INVALID_PAYMENTS'; end if;
      if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(v_item))<>2
        or coalesce(v_item->>'name','') not in ('Cash on Delivery','Bank Transfer')
        or pg_catalog.jsonb_typeof(v_item->'active') is distinct from 'boolean' then
        raise exception using errcode='22023',message='RF_SETTINGS_INVALID_PAYMENTS'; end if;
    end loop;
    if (select pg_catalog.count(distinct x->>'name') from pg_catalog.jsonb_array_elements(p_patch) x)<>2 then
      raise exception using errcode='22023',message='RF_SETTINGS_INVALID_PAYMENTS'; end if;
    v_old:=v_site.payments; v_new:='[]'::jsonb;
    if pg_catalog.jsonb_typeof(v_old) is distinct from 'array' then
      raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_STATE'; end if;
    for v_item in select value from pg_catalog.jsonb_array_elements(v_old) loop
      if pg_catalog.jsonb_typeof(v_item) is distinct from 'object' then
        raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_STATE'; end if;
      if v_item->>'name' in ('Cash on Delivery','Bank Transfer') then
        if (select pg_catalog.count(*) from pg_catalog.jsonb_array_elements(v_old) x where x->>'name'=v_item->>'name')<>1 then
          raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_STATE'; end if;
        select value into v_desired from pg_catalog.jsonb_array_elements(p_patch) where value->>'name'=v_item->>'name';
        v_item:=v_item||pg_catalog.jsonb_build_object('active',v_desired->'active');
      end if;
      v_new:=v_new||pg_catalog.jsonb_build_array(v_item);
    end loop;
    for v_item in select value from pg_catalog.jsonb_array_elements(p_patch) loop
      if not exists(select 1 from pg_catalog.jsonb_array_elements(v_old) x where x->>'name'=v_item->>'name') then
        v_new:=v_new||pg_catalog.jsonb_build_array(v_item); end if;
    end loop;
    v_projection:=pg_catalog.jsonb_build_object('payments',p_patch);
  end if;

  v_changed:=v_new is distinct from v_old;
  for v_key,v_value in select key,value from pg_catalog.jsonb_each(v_projection) order by key collate "C" loop
    -- Choose INSERT/UPDATE from the VALIDATED revision, never a later SELECT's
    -- FOUND flag. Also protects against same-transaction trigger-created rows.
    if v_snapshot->'revision'->'public'->v_key <> 'null'::jsonb then
      select p.value into v_old from public.public_site_settings p where p.key=v_key;
      if not found then raise exception using errcode='40001',message='RF_SETTINGS_STALE_REVISION'; end if;
      if v_key='payments' then
        -- Do not erase unknown public metadata or silently publish private payment metadata.
        if pg_catalog.jsonb_typeof(v_old) is distinct from 'array' then raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_PROJECTION'; end if;
        if pg_catalog.jsonb_array_length(v_old)<>2 then raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_PROJECTION'; end if;
        for v_item in select value from pg_catalog.jsonb_array_elements(v_old) loop
          if pg_catalog.jsonb_typeof(v_item) is distinct from 'object' then raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_PROJECTION'; end if;
          if (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(v_item))<>2
            or coalesce(v_item->>'name','') not in ('Cash on Delivery','Bank Transfer')
            or pg_catalog.jsonb_typeof(v_item->'active') is distinct from 'boolean' then
            raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_PROJECTION'; end if;
        end loop;
        if (select pg_catalog.count(distinct x->>'name') from pg_catalog.jsonb_array_elements(v_old) x)<>2 then
          raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_PROJECTION'; end if;
        select pg_catalog.jsonb_agg(x||pg_catalog.jsonb_build_object('active',
          (select z->'active' from pg_catalog.jsonb_array_elements(v_value) z where z->>'name'=x->>'name')) order by n)
          into v_value from pg_catalog.jsonb_array_elements(v_old) with ordinality e(x,n);
      else
        if pg_catalog.jsonb_typeof(v_old) is distinct from 'object' then
          raise exception using errcode='55000',message='RF_SETTINGS_INVALID_EXISTING_PROJECTION'; end if;
        v_value:=v_old||v_value;
      end if;
      if v_value is distinct from v_old then
        update public.public_site_settings set value=v_value where key=v_key;
        v_changed:=true;
      end if;
    else
      -- The table barrier excludes other transactions. Retain conflict detection
      -- for unexpected same-transaction insertions; never upsert/overwrite them.
      insert into public.public_site_settings(key,value,active) values(v_key,v_value,true) on conflict(key) do nothing;
      get diagnostics v_count=row_count;
      if v_count<>1 then raise exception using errcode='40001',message='RF_SETTINGS_STALE_REVISION'; end if;
      v_changed:=true;
    end if;
  end loop;
  if not v_changed then
    if public.settings_snapshot_014()->'revision' is distinct from v_snapshot->'revision' then
      raise exception using errcode='40001',message='RF_SETTINGS_STALE_REVISION'; end if;
    return pg_catalog.jsonb_build_object('contractVersion',14,'section',p_section,'changed',false,
      'revision',v_snapshot->'revision','auditId',null,'requestId',p_request_id);
  end if;
  -- Always advance, even for two calls in one transaction / future legacy timestamps.
  update public.site_settings set
    settings=case when p_section='settings' then v_new else settings end,
    homepage=case when p_section='homepage' then v_new else homepage end,
    payments=case when p_section='payments' then v_new else payments end,
    updated_at=greatest(pg_catalog.clock_timestamp(),v_site.updated_at+interval '1 microsecond')
    where id='site';
  v_after:=public.settings_snapshot_014();
  -- The new revision may acknowledge ONLY our singleton and projection changes.
  -- Unexpected in-transaction trigger changes to untouched keys roll back too.
  if exists(select 1 from pg_catalog.unnest(v_keys) k where not(v_projection ? k)
    and (v_after->'revision'->'public'->k) is distinct from (v_snapshot->'revision'->'public'->k)) then
    raise exception using errcode='40001',message='RF_SETTINGS_STALE_REVISION'; end if;
  if p_section='payments' then v_sorted_keys:='["Cash on Delivery","Bank Transfer"]'::jsonb;
  else select pg_catalog.jsonb_agg(key order by key collate "C") into v_sorted_keys from pg_catalog.jsonb_object_keys(p_patch) key; end if;
  -- Mandatory, append-only existing audit: ANY insert/trigger/constraint failure rolls
  -- back both private settings and every projection write. Never best-effort.
  insert into public.admin_audit_logs(admin_id,action,resource,resource_id,permission_key,request_id,metadata)
    values(p_actor_id,'settings.update','site_settings','site','settings.manage',p_request_id,
      pg_catalog.jsonb_build_object('contractVersion',14,'section',p_section,'keys',v_sorted_keys,
        'beforeRevision',v_snapshot->'revision','afterRevision',v_after->'revision')) returning id into v_audit_id;
  if public.settings_snapshot_014()->'revision' is distinct from v_after->'revision' then
    raise exception using errcode='40001',message='RF_SETTINGS_STALE_REVISION'; end if;
  return pg_catalog.jsonb_build_object('contractVersion',14,'section',p_section,'changed',true,
    'revision',v_after->'revision','updatedAt',v_after->'updatedAt','auditId',v_audit_id,
    'requestId',p_request_id,'publicKeys',(select coalesce(pg_catalog.jsonb_agg(key order by key collate "C"),'[]'::jsonb)
      from pg_catalog.jsonb_object_keys(v_projection) key));
end;
$writer$;

revoke all on function public.settings_snapshot_014() from PUBLIC,anon,authenticated,service_role;
revoke all on function public.update_site_settings_section(text,jsonb,jsonb,uuid,text) from PUBLIC,anon,authenticated,service_role;
grant execute on function public.settings_snapshot_014() to service_role;
grant execute on function public.update_site_settings_section(text,jsonb,jsonb,uuid,text) to service_role;

do $postflight$
declare fn oid; who text;
begin
  foreach fn in array array['public.settings_snapshot_014()'::regprocedure::oid,
    'public.update_site_settings_section(text,jsonb,jsonb,uuid,text)'::regprocedure::oid] loop
    if exists(select 1 from pg_catalog.pg_proc p where p.oid=fn and
      (p.proowner<>'postgres'::regrole or p.prosecdef or p.proconfig is distinct from array['search_path=""']::text[])) then
      raise exception 'RF_SETTINGS014_FUNCTION_SECURITY_DRIFT'; end if;
    if exists(select 1 from pg_catalog.pg_proc p cross join lateral pg_catalog.aclexplode(p.proacl) a
      where p.oid=fn and (a.grantee not in ('postgres'::regrole,'service_role'::regrole)
        or (a.grantee='service_role'::regrole and a.is_grantable))) then
      raise exception 'RF_SETTINGS014_FUNCTION_ACL_DRIFT'; end if;
    foreach who in array array['anon','authenticated'] loop
      if pg_catalog.has_function_privilege(who,fn,'EXECUTE') then raise exception 'RF_SETTINGS014_BROWSER_EXECUTE'; end if;
    end loop;
    if not pg_catalog.has_function_privilege('service_role',fn,'EXECUTE') then raise exception 'RF_SETTINGS014_SERVICE_EXECUTE_REQUIRED'; end if;
  end loop;
  if pg_catalog.to_regprocedure('public.update_site_settings_section(text,jsonb,jsonb)') is not null then
    raise exception 'RF_SETTINGS014_UNGUARDED_LEGACY_OVERLOAD'; end if;
end;
$postflight$;
commit;
