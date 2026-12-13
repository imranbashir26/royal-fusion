-- PROPOSED Release 018: independent fragrance requests. Owner approval required.
-- No existing table, function, permission, record or release control is modified.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = pg_catalog;
do $pre$
begin
  if current_user <> 'postgres' or current_setting('server_version_num')::integer not between 170000 and 179999 then raise exception 'RF_REQUEST018_PG17_POSTGRES_REQUIRED'; end if;
  if to_regclass('public.fragrance_requests') is not null or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('submit_fragrance_request_018','fragrance_request_statistics_018')) then raise exception 'RF_REQUEST018_OBJECT_ALREADY_EXISTS'; end if;
  if not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls) or to_regprocedure('auth.role()') is null then raise exception 'RF_REQUEST018_ROLE_PREREQUISITE'; end if;
end $pre$;

create table public.fragrance_requests (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  submission_key uuid not null unique,
  payload_digest text not null check(payload_digest ~ '^[0-9a-f]{64}$'),
  product_type text not null check(product_type in ('Perfume','Attar')),
  fragrance_name text not null check(length(fragrance_name) between 1 and 120 and fragrance_name=btrim(fragrance_name)),
  brand_name text not null check(length(brand_name) between 1 and 100 and brand_name=btrim(brand_name)),
  customer_name text not null check(length(customer_name) between 2 and 80 and customer_name=btrim(customer_name)),
  email text not null check(length(email)<=254 and email=lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  whatsapp text not null default '' check(length(whatsapp)<=32 and (whatsapp='' or (whatsapp ~ '^\+?[0-9 ()-]+$' and length(regexp_replace(whatsapp,'[^0-9]','','g')) between 7 and 15))),
  created_at timestamptz not null default pg_catalog.clock_timestamp(),
  fragrance_key text generated always as (lower(regexp_replace(btrim(fragrance_name),'[[:space:]]+',' ','g'))) stored,
  brand_key text generated always as (lower(regexp_replace(btrim(brand_name),'[[:space:]]+',' ','g'))) stored,
  constraint fragrance_requests_text_safe check((fragrance_name || brand_name || customer_name || email || whatsapp) !~ '[<>[:cntrl:]]')
);
create index fragrance_requests_created_idx on public.fragrance_requests(created_at desc,id desc);
create index fragrance_requests_type_created_idx on public.fragrance_requests(product_type,created_at desc,id desc);
create index fragrance_requests_demand_idx on public.fragrance_requests(brand_key,fragrance_key,product_type);
alter table public.fragrance_requests owner to postgres;
alter table public.fragrance_requests enable row level security;
-- No browser policies. RLS plus revoked ACLs independently deny browser access.
revoke all on table public.fragrance_requests from public, anon, authenticated, service_role;
grant select, insert on table public.fragrance_requests to service_role;

create function public.submit_fragrance_request_018(p_submission_key uuid,p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $submit$
declare k text; new_id uuid; submitted_at timestamptz; existing_digest text; fingerprint text;
begin
  if auth.role() is distinct from 'service_role' then raise insufficient_privilege using message='RF_REQUEST018_SERVICE_ONLY'; end if;
  if p_submission_key is null or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'RF_REQUEST018_INVALID_INPUT'; end if;
  if (select count(*) from pg_catalog.jsonb_object_keys(p_payload))<>6 or exists(select 1 from pg_catalog.jsonb_object_keys(p_payload) key where key not in ('productType','fragranceName','brandName','customerName','email','whatsapp')) then raise exception 'RF_REQUEST018_INVALID_INPUT'; end if;
  foreach k in array array['productType','fragranceName','brandName','customerName','email','whatsapp'] loop
    if jsonb_typeof(p_payload->k) is distinct from 'string' then raise exception 'RF_REQUEST018_INVALID_INPUT'; end if;
  end loop;
  fingerprint := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_payload::text,'UTF8')),'hex');
  insert into public.fragrance_requests(submission_key,payload_digest,product_type,fragrance_name,brand_name,customer_name,email,whatsapp)
  values(p_submission_key,fingerprint,p_payload->>'productType',p_payload->>'fragranceName',p_payload->>'brandName',p_payload->>'customerName',p_payload->>'email',p_payload->>'whatsapp')
  on conflict(submission_key) do nothing returning id,created_at into new_id,submitted_at;
  if not found then
    -- A separate READ COMMITTED statement sees a winning concurrent committed insert.
    select r.id,r.created_at,r.payload_digest into new_id,submitted_at,existing_digest from public.fragrance_requests r where r.submission_key=p_submission_key;
    if new_id is null or existing_digest is distinct from fingerprint then raise exception 'RF_REQUEST018_REPLAY_CONFLICT'; end if;
  end if;
  return pg_catalog.jsonb_build_object('id',new_id,'createdAt',submitted_at);
end $submit$;
alter function public.submit_fragrance_request_018(uuid,jsonb) owner to postgres;
revoke all on function public.submit_fragrance_request_018(uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.submit_fragrance_request_018(uuid,jsonb) to service_role;

create function public.fragrance_request_statistics_018()
returns jsonb language plpgsql security invoker set search_path = '' as $stats$
declare result jsonb;
begin
  if auth.role() is distinct from 'service_role' then raise insufficient_privilege using message='RF_REQUEST018_SERVICE_ONLY'; end if;
  select pg_catalog.jsonb_build_object('total',count(*),'perfume',count(*) filter(where product_type='Perfume'),'attar',count(*) filter(where product_type='Attar'),
    'fragrances',coalesce((select pg_catalog.jsonb_agg(x order by x.total desc,x.brand_key,x.fragrance_key) from (
      select brand_key,fragrance_key,min(brand_name) as brand,min(fragrance_name) as fragrance,count(*) as total,
        count(*) filter(where product_type='Perfume') as perfume,count(*) filter(where product_type='Attar') as attar
      from public.fragrance_requests group by brand_key,fragrance_key order by count(*) desc,brand_key,fragrance_key limit 20
    ) x),'[]'::jsonb),
    'brands',coalesce((select pg_catalog.jsonb_agg(x order by x.total desc,x.brand_key) from (
      select brand_key,min(brand_name) as brand,count(*) as total,count(*) filter(where product_type='Perfume') as perfume,count(*) filter(where product_type='Attar') as attar
      from public.fragrance_requests group by brand_key order by count(*) desc,brand_key limit 20
    ) x),'[]'::jsonb)) into result from public.fragrance_requests;
  return result;
end $stats$;
alter function public.fragrance_request_statistics_018() owner to postgres;
revoke all on function public.fragrance_request_statistics_018() from public,anon,authenticated,service_role;
grant execute on function public.fragrance_request_statistics_018() to service_role;
commit;
