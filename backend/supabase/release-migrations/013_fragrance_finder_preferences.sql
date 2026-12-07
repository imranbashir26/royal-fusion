-- PROPOSED Release 013. Do not execute without separate database release approval.
-- Release-stream counterpart of migrations/006_fragrance_finder_preferences.sql.
-- Historical migration 006 and product-media Release 012 remain unchanged.
-- Confirmed preflight: this table is absent; public.products and
-- public.set_updated_at() exist; execution role is postgres.
-- Current public table defaults include service_role=Dxtm. Normalize ONLY this
-- new table's ACL; do not change default privileges or existing database objects.
-- One-shot release: abort if the table already exists, preserving existing data.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = pg_catalog, public;

do $pre$
begin
  if current_user <> 'postgres' then
    raise exception 'RF_RELEASE013_POSTGRES_REQUIRED';
  end if;
  if to_regclass('public.fragrance_finder_preferences') is not null then
    raise exception 'RF_RELEASE013_TABLE_ALREADY_EXISTS';
  end if;
  if to_regclass('public.products') is null
    or to_regprocedure('public.set_updated_at()') is null then
    raise exception 'RF_RELEASE013_MISSING_PREREQUISITE';
  end if;
end;
$pre$;

-- Created by postgres, so the table and its indexes retain postgres ownership.
create table public.fragrance_finder_preferences (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in ('fresh','sweet','woody','oud','spicy','floral')),
  label text not null,
  descriptors text not null default '',
  copy text not null default '',
  icon_key text not null,
  product_id uuid references public.products(id) on delete set null,
  active boolean not null default true,
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index fragrance_finder_preferences_display_order_key
  on public.fragrance_finder_preferences(display_order);

create trigger fragrance_finder_preferences_set_updated_at
before update on public.fragrance_finder_preferences
for each row execute function public.set_updated_at();

alter table public.fragrance_finder_preferences enable row level security;

-- Remove all inherited/default grants on this new table for these roles,
-- including service_role TRUNCATE, REFERENCES, TRIGGER and MAINTAIN privileges.
-- Do not add browser policies: the existing backend serves public Finder reads.
revoke all privileges on table public.fragrance_finder_preferences
  from PUBLIC, anon, authenticated, service_role;
grant select, insert, update, delete on table public.fragrance_finder_preferences
  to service_role;

-- Preserve the six historical presentation preferences. Assign products via Admin
-- only after separate configuration approval; no catalogue records are changed.
insert into public.fragrance_finder_preferences
  (key, label, descriptors, copy, icon_key, product_id, active, display_order)
values
  ('fresh', 'Fresh', 'Fresh • Aromatic • Refined',
   'A bright, polished fragrance selected for effortless everyday confidence.', 'sparkles', null, true, 1),
  ('sweet', 'Sweet', 'Sweet • Amber • Radiant',
   'A luxurious, glowing oriental composition with sweet amber warmth and radiant crystalline depth.', 'candy', null, true, 2),
  ('woody', 'Woody', 'Woody • Smoky • Intense',
   'A commanding, dark woods fragrance layered with deep amber and polished evening charisma.', 'tree-pine', null, true, 3),
  ('oud', 'Oud', 'Resinous • Smoky • Bold',
   'A bold, distinguished profile shaped by rich balsamic woods and commanding royal depth.', 'droplets', null, true, 4),
  ('spicy', 'Spicy', 'Warm Spicy • Amber • Sophisticated',
   'An evocative signature blend balancing vibrant spice with velvety amber warmth and modern presence.', 'flame', null, true, 5),
  ('floral', 'Floral', 'Floral • Delicate • Luminous',
   'An exquisite bouquet of blooming florals elevated by soft citrus brightness and velvet musk.', 'flower-2', null, true, 6)
on conflict (key) do nothing;

-- Transactional release assertions, evaluated only on separately approved execution.
do $post$
declare
  item pg_class%rowtype;
  service_privileges text[];
begin
  select * into item from pg_class
  where oid = 'public.fragrance_finder_preferences'::regclass;
  if item.relowner <> 'postgres'::regrole or not item.relrowsecurity then
    raise exception 'RF_RELEASE013_OWNER_OR_RLS_DRIFT';
  end if;
  if exists (
    select 1 from aclexplode(item.relacl) as acl
    where acl.grantee in (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid)
  ) then
    raise exception 'RF_RELEASE013_BROWSER_ACL';
  end if;
  select array_agg(acl.privilege_type order by acl.privilege_type)
    into service_privileges
  from aclexplode(item.relacl) as acl
  where acl.grantee = 'service_role'::regrole::oid;
  if service_privileges is distinct from array['DELETE','INSERT','SELECT','UPDATE']::text[]
    or exists (
      select 1 from aclexplode(item.relacl) as acl
      where acl.grantee = 'service_role'::regrole::oid and acl.is_grantable
    ) then
    raise exception 'RF_RELEASE013_SERVICE_ACL';
  end if;
  if (select count(*) from public.fragrance_finder_preferences) <> 6
    or exists (select 1 from public.fragrance_finder_preferences where product_id is not null) then
    raise exception 'RF_RELEASE013_SEED_STATE';
  end if;
end;
$post$;

commit;
