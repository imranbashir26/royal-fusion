-- PROPOSED Release 011. Do not run without separate approval.
-- Preflight: quiesce pack/catalog writers; use the existing local read-only
-- catalog verifier or the committed Release 010 catalog expression and require
-- the exact post-010 catalog hash
-- 127f33387da3b40f4663a2917b110e2b01f5837a55f99f7e63c539470c584c34.
-- This release changes only tester_pack_mode_shape. No rows, RPCs, ACLs,
-- policies, triggers, or sale schedule objects are changed.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';
set local search_path = pg_catalog, public;

do $pre$
declare actual text;
begin
  if current_user <> 'postgres'
    or current_setting('server_version_num')::integer not between 170000 and 179999
    or current_setting('transaction_isolation') <> 'read committed'
  then raise exception 'RF_RELEASE011_EXECUTION_CONTEXT'; end if;

  -- NOWAIT fails rather than waiting behind an active catalog writer.
  lock table public.tester_packs in access exclusive mode nowait;
  if exists (select 1 from public.tester_packs) then
    raise exception 'RF_RELEASE011_PACKS_PRESENT';
  end if;

  select pg_get_constraintdef(c.oid, false) into actual
  from pg_constraint c
  where c.conrelid = 'public.tester_packs'::regclass
    and c.conname = 'tester_pack_mode_shape'
    and c.contype = 'c' and c.convalidated
    and c.conislocal and c.coninhcount = 0 and not c.connoinherit
    and not c.condeferrable;
  if actual is distinct from
    'CHECK ((((mode = ''fixed''::text) AND (minimum_units IS NULL) AND (maximum_units IS NULL) AND (fixed_regular_price IS NOT NULL) AND (fixed_regular_price > (0)::numeric) AND ((fixed_sale_price IS NULL) OR ((fixed_sale_price > (0)::numeric) AND (fixed_sale_price < fixed_regular_price)))) OR ((mode = ''configurable''::text) AND (minimum_units IS NOT NULL) AND (minimum_units = 2) AND ((maximum_units IS NULL) OR (maximum_units >= 2)) AND (fixed_regular_price IS NULL) AND (fixed_sale_price IS NULL))))'
  then raise exception 'RF_RELEASE011_BASELINE_DRIFT'; end if;
end;
$pre$;

alter table public.tester_packs
  drop constraint tester_pack_mode_shape,
  add constraint tester_pack_mode_shape check (
    (mode = 'fixed' and minimum_units is null and maximum_units is null
      and fixed_regular_price is not null and fixed_regular_price > 0
      and (fixed_sale_price is null or
        (fixed_sale_price > 0 and fixed_sale_price < fixed_regular_price)))
    or
    (mode = 'configurable' and minimum_units is not null and minimum_units >= 2
      and (maximum_units is null or maximum_units >= minimum_units)
      and fixed_regular_price is null and fixed_sale_price is null)
  );

do $post$
declare actual text;
begin
  select pg_get_constraintdef(c.oid, false) into actual
  from pg_constraint c
  where c.conrelid = 'public.tester_packs'::regclass
    and c.conname = 'tester_pack_mode_shape'
    and c.contype = 'c' and c.convalidated
    and c.conislocal and c.coninhcount = 0 and not c.connoinherit
    and not c.condeferrable;
  if actual is distinct from
    'CHECK ((((mode = ''fixed''::text) AND (minimum_units IS NULL) AND (maximum_units IS NULL) AND (fixed_regular_price IS NOT NULL) AND (fixed_regular_price > (0)::numeric) AND ((fixed_sale_price IS NULL) OR ((fixed_sale_price > (0)::numeric) AND (fixed_sale_price < fixed_regular_price)))) OR ((mode = ''configurable''::text) AND (minimum_units IS NOT NULL) AND (minimum_units >= 2) AND ((maximum_units IS NULL) OR (maximum_units >= minimum_units)) AND (fixed_regular_price IS NULL) AND (fixed_sale_price IS NULL))))'
  then raise exception 'RF_RELEASE011_POSTCONDITION'; end if;
  if exists (select 1 from public.tester_packs) then
    raise exception 'RF_RELEASE011_DATA_CHANGED';
  end if;
end;
$post$;
commit;
