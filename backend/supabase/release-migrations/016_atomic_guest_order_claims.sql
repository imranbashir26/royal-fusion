-- PROPOSED Release 016: local preparation only. Requires independent review.
-- Existing storage; no business-row changes, table grants, RLS changes or new tables.
begin;
set local search_path=pg_catalog,public;
set local lock_timeout='5s';
set local statement_timeout='60s';

do $pre$
declare item record;
begin
 if current_user<>'postgres' or current_setting('server_version_num')::integer not between 170000 and 179999
 or current_setting('transaction_isolation')<>'read committed' then raise exception 'RF_CLAIM016_EXECUTION_CONTEXT'; end if;
 if exists(select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in
 ('guest_order_original_customer_016','guest_order_claim_evidence_guard_016','issue_guest_order_claim_016','claim_guest_order_016'))
 then raise exception 'RF_CLAIM016_ALREADY_INSTALLED'; end if;
 if not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls and not rolsuper)
 or exists(select 1 from pg_roles where rolname in ('anon','authenticated') and (rolsuper or rolbypassrls or rolcreaterole))
 then raise exception 'RF_CLAIM016_ROLE_PREREQUISITE'; end if;
 if exists(select 1 from pg_roles b cross join pg_roles r where b.rolname in ('anon','authenticated')
  and b.oid<>r.oid and (r.rolname in ('postgres','service_role') or r.rolsuper or r.rolbypassrls or r.rolcreaterole)
  and (pg_has_role(b.oid,r.oid,'USAGE') or pg_has_role(b.oid,r.oid,'SET')))
 then raise exception 'RF_CLAIM016_ROLE_INHERITANCE_DRIFT'; end if;
 -- Exact affected predecessor bodies are checked below before any replacement.
 for item in select c.* from pg_class c where c.oid in ('public.orders'::regclass,'public.guest_order_claims'::regclass,
 'public.order_status_history'::regclass,'public.admin_audit_logs'::regclass,'public.profiles'::regclass) loop
  if item.relowner<>'postgres'::regrole or not item.relrowsecurity or item.relforcerowsecurity
  then raise exception 'RF_CLAIM016_TABLE_SECURITY_DRIFT'; end if;
 end loop;
 if not exists(select 1 from pg_attribute where attrelid='auth.users'::regclass and attname='email_confirmed_at'
 and atttypid='timestamptz'::regtype and not attisdropped) then raise exception 'RF_CLAIM016_VERIFIED_CONTACT_PREREQUISITE'; end if;
 -- Prevent migration racing any affected order/claim writer; do not wait for live traffic.
 lock table public.orders,public.guest_order_claims,public.order_status_history,public.admin_audit_logs in access exclusive mode nowait;
 if exists(select 1 from public.guest_order_claims where used_at is not null)
 then raise exception 'RF_CLAIM016_UNREVIEWED_PREEXISTING_CONSUMPTION'; end if;
 if not has_table_privilege('postgres','auth.users','SELECT')
 or not has_any_column_privilege('postgres','auth.users','UPDATE') then raise exception 'RF_CLAIM016_CONTACT_LOCK_PRIVILEGE'; end if;
 for item in select * from (values
  ('public.guest_order_claims'::regclass,'guest_order_claims_protect','public.protect_guest_order_claim()'::regprocedure,19),
  ('public.guest_order_claims'::regclass,'guest_order_claims_security_audit','public.write_auth_security_audit()'::regprocedure,17),
  ('public.admin_audit_logs'::regclass,'admin_audit_logs_immutable','public.protect_admin_audit_log()'::regprocedure,27),
  ('public.orders'::regclass,'snapshot_write_013','public.checkout_snapshot_write_guard_013()'::regprocedure,31),
  ('public.orders'::regclass,'snapshot_validate_013','public.checkout_snapshot_validate_013()'::regprocedure,21),
  ('public.orders'::regclass,'orders_v1_confirmation_007','public.guard_v1_confirmation_007()'::regprocedure,31)
 ) expected(relation,name,routine,kind) loop
  if not exists(select 1 from pg_trigger where tgrelid=item.relation and tgname=item.name and tgfoid=item.routine
   and tgenabled='O' and tgtype=item.kind and tgqual is null and tgnargs=0 and not tgisinternal)
  then raise exception 'RF_CLAIM016_TRIGGER_PREREQUISITE'; end if;
 end loop;
end; $pre$;

do $pin$
declare spec record; p pg_proc%rowtype;
begin
 for spec in select * from (values
 ('public.checkout_snapshot_write_guard_013()','97138bfa1f332bf905f6ff165ea7b44b849ec4de89c04700c185ef8b6ab3fbcd',false),
 ('public.fulfillment_v2_snapshot_014(uuid)','1d8205990507f4837643a0663cecae608ac72a6cd4153e446ec79dd476353874',true),
 ('public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)','208bbe27cba29dd3ce567672e3b7f2888dedbe0b828962650b0ddd582a77916e',true),
 ('public.guard_v1_confirmation_007()','c600688f6176d86b9085ba966309323fd5c52001a2914ed4f09b566e924b61d3',false),
 ('public.apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)','89ed0d10e8307513453b8b91ee036b38765d2b183599cb3fa3e7eb216d112912',true)
 ) e(signature,body_hash,definer) loop
  select * into p from pg_proc where oid=to_regprocedure(spec.signature);
  if not found or p.proowner<>'postgres'::regrole or p.prosecdef<>spec.definer
   or p.proconfig is distinct from array['search_path=""']::text[]
   or encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')<>spec.body_hash
  then raise exception 'RF_CLAIM016_PREDECESSOR_DRIFT: %',spec.signature; end if;
 end loop;
end; $pin$;

-- Private evidence resolver. It never changes the frozen checkout identity.
-- A consumed 016 row cannot subsequently be rewritten, deleted or truncated.
create function public.guest_order_original_customer_016(p_order_id uuid,p_current_customer uuid) returns uuid
language sql stable security invoker set search_path='' as $fn$
 select case when p_current_customer is not null and exists(
  select 1 from public.guest_order_claims c where c.order_id=p_order_id
   and c.used_at is not null and c.linked_customer_id=p_current_customer and c.revoked_at is null
   and c.created_at<=c.used_at and c.used_at<c.expires_at
   and c.audit_metadata->'contractVersion'='16'::jsonb
   and c.audit_metadata->'originalCustomerId'='null'::jsonb)
 then null::uuid else p_current_customer end;
$fn$;

create function public.guest_order_claim_evidence_guard_016() returns trigger
language plpgsql security invoker set search_path='' as $fn$
begin
 if tg_op='TRUNCATE' then raise exception 'CLAIM_EVIDENCE_IMMUTABLE'; end if;
 if tg_op='INSERT' and new.used_at is not null then raise exception 'CLAIM_CONSUMPTION_REQUIRES_RPC'; end if;
 if tg_op in ('UPDATE','DELETE') and old.used_at is not null then
  if tg_op='DELETE' or to_jsonb(new) is distinct from to_jsonb(old) then raise exception 'CLAIM_EVIDENCE_IMMUTABLE'; end if;
 end if;
 if tg_op='UPDATE' and old.used_at is null and new.used_at is not null and current_user<>'postgres'
 then raise exception using errcode='42501',message='CLAIM_CONSUMPTION_REQUIRES_RPC'; end if;
 return case when tg_op='DELETE' then old else new end;
end; $fn$;
create trigger guest_order_claims_evidence_016 before insert or update or delete on public.guest_order_claims
 for each row execute function public.guest_order_claim_evidence_guard_016();
create trigger guest_order_claims_no_truncate_016 before truncate on public.guest_order_claims
 for each statement execute function public.guest_order_claim_evidence_guard_016();

-- Pinned predecessor 1: change exactly one anchor; preserve all attributes/ACLs.
do $compat0$
declare definition text; anchor text:=$old0$if old.checkout_version=2 and (to_jsonb(new)-array[$old0$;
begin
 definition:=replace(pg_get_functiondef('public.checkout_snapshot_write_guard_013()'::regprocedure),E'\r\n',E'\n');
 anchor:=replace(anchor,E'\r\n',E'\n');
 if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'RF_CLAIM016_PATCH_ANCHOR: compat0 public.checkout_snapshot_write_guard_013()'; end if;
 definition:=replace(definition,anchor,replace($new0$if old.checkout_version=2 and not (old.customer_id is null and new.customer_id is not null and current_user='postgres'
    and public.guest_order_original_customer_016(old.id,new.customer_id) is null
    and (to_jsonb(new)-array['customer_id','updated_at','revision']) is not distinct from
        (to_jsonb(old)-array['customer_id','updated_at','revision'])) and (to_jsonb(new)-array[$new0$,E'\r\n',E'\n'));
 execute definition;
end; $compat0$;

-- Pinned predecessor 2: change exactly one anchor; preserve all attributes/ACLs.
do $compat1$
declare definition text; anchor text:=$old1$or o.canonical_request->2 is distinct from to_jsonb(o.customer_id)
    and not(o.customer_id is null and o.canonical_request->2='null'::jsonb)$old1$;
begin
 definition:=replace(pg_get_functiondef('public.fulfillment_v2_snapshot_014(uuid)'::regprocedure),E'\r\n',E'\n');
 anchor:=replace(anchor,E'\r\n',E'\n');
 if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'RF_CLAIM016_PATCH_ANCHOR: compat1 public.fulfillment_v2_snapshot_014(uuid)'; end if;
 definition:=replace(definition,anchor,replace($new1$or o.canonical_request->2 is distinct from to_jsonb(public.guest_order_original_customer_016(o.id,o.customer_id))
    and not(public.guest_order_original_customer_016(o.id,o.customer_id) is null and o.canonical_request->2='null'::jsonb)$new1$,E'\r\n',E'\n'));
 execute definition;
end; $compat1$;

-- Pinned predecessor 3: change exactly one anchor; preserve all attributes/ACLs.
do $compat2$
declare definition text; anchor text:=$old2$previous.customer_id is distinct from p_customer_id$old2$;
begin
 definition:=replace(pg_get_functiondef('public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)'::regprocedure),E'\r\n',E'\n');
 anchor:=replace(anchor,E'\r\n',E'\n');
 if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'RF_CLAIM016_PATCH_ANCHOR: compat2 public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)'; end if;
 definition:=replace(definition,anchor,replace($new2$public.guest_order_original_customer_016(previous.id,previous.customer_id) is distinct from p_customer_id$new2$,E'\r\n',E'\n'));
 execute definition;
end; $compat2$;

-- Pinned predecessor 4: V1 confirmation remains immutable except the evidenced claim.
do $compat3$
declare definition text; anchor text:=$old3$if old.v1_quote_fingerprint is not null and (to_jsonb(new)-array[$old3$;
begin
 definition:=replace(pg_get_functiondef('public.guard_v1_confirmation_007()'::regprocedure),E'\r\n',E'\n');
 anchor:=replace(anchor,E'\r\n',E'\n');
 if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'RF_CLAIM016_PATCH_ANCHOR: compat3 public.guard_v1_confirmation_007()'; end if;
 definition:=replace(definition,anchor,replace($new3$if old.v1_quote_fingerprint is not null and not (old.customer_id is null and new.customer_id is not null and current_user='postgres'
    and public.guest_order_original_customer_016(old.id,new.customer_id) is null
    and (to_jsonb(new)-array['customer_id','updated_at','revision']) is not distinct from
        (to_jsonb(old)-array['customer_id','updated_at','revision'])) and (to_jsonb(new)-array[$new3$,E'\r\n',E'\n'));
 execute definition;
end; $compat3$;

-- Pinned predecessor 5: ignore ONLY the immutable claim's own non-transition
-- history row when counting actual cancellation transitions. Forged notes do not qualify.
do $compat4$
declare definition text; anchor text:=$old4$(select count(*) from public.order_status_history where order_id=o.id and to_status='Cancelled')<>1$old4$;
begin
 definition:=replace(pg_get_functiondef('public.apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)'::regprocedure),E'\r\n',E'\n');
 anchor:=replace(anchor,E'\r\n',E'\n');
 if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'RF_CLAIM016_PATCH_ANCHOR: compat4 public.apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)'; end if;
 definition:=replace(definition,anchor,replace($new4$(select count(*) from public.order_status_history h where h.order_id=o.id and h.to_status='Cancelled'
   and not exists(select 1 from public.guest_order_claims c where c.order_id=o.id and c.used_at is not null
    and c.linked_customer_id=o.customer_id and c.revoked_at is null and c.audit_metadata->'contractVersion'='16'::jsonb
    and c.audit_metadata->>'historyId'=h.id::text and h.changed_by=c.linked_customer_id
    and h.from_status=h.to_status and h.note='Guest order associated with verified customer account.'))<>1$new4$,E'\r\n',E'\n'));
 execute definition;
end; $compat4$;

-- Trusted backend only: hash a fresh 32-byte random token before calling this RPC.
-- Call only from the committed guest checkout confirmation boundary. Never return
-- the raw token in an order/public DTO, query parameter, audit or plaintext outbox.
create function public.issue_guest_order_claim_016(p_order_id uuid,p_token_hash text,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare o public.orders%rowtype; c public.guest_order_claims%rowtype; stamp timestamptz; binding text;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception using errcode='42501',message='CLAIM_PERMISSION_DENIED'; end if;
 if p_order_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
 or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,80}$' then raise exception 'CLAIM_INVALID'; end if;
 select * into o from public.orders where id=p_order_id for update;
 stamp:=clock_timestamp();
 if not found or o.customer_id is not null or o.created_at>stamp or o.created_at+interval '7 days'<=stamp
 or o.checkout_version not in (1,2) or lower(btrim(o.customer_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 then raise exception 'CLAIM_INVALID'; end if;
 if o.checkout_version=2 then perform public.fulfillment_v2_snapshot_014(o.id); end if;
 binding:=encode(sha256(convert_to('rf:guest-contact:016:'||lower(btrim(o.customer_email)),'UTF8')),'hex');
 select * into c from public.guest_order_claims where order_id=o.id for update;
 if found then
  if c.used_at is null and c.revoked_at is null and c.expires_at>stamp and c.claim_token_hash=p_token_hash
   and c.contact_binding_hash=binding and c.audit_metadata->'contractVersion'='16'::jsonb
  then return jsonb_build_object('contractVersion',16,'claimId',c.id,'expiresAt',c.expires_at,'issued',false); end if;
  raise exception 'CLAIM_ALREADY_EXISTS';
 end if;
 insert into public.guest_order_claims(order_id,claim_token_hash,contact_binding_hash,created_at,expires_at,audit_metadata)
 values(o.id,p_token_hash,binding,stamp,o.created_at+interval '7 days',jsonb_build_object(
  'contractVersion',16,'originalCustomerId',null,'checkoutVersion',o.checkout_version)) returning * into c;
 insert into public.admin_audit_logs(admin_id,action,resource,resource_id,request_id,metadata)
 values(null,'guest_order_claim.issued','guest_order_claims',c.id::text,p_request_id,
  jsonb_build_object('contractVersion',16,'orderId',o.id));
 return jsonb_build_object('contractVersion',16,'claimId',c.id,'expiresAt',c.expires_at,'issued',true);
end; $fn$;

-- p_customer_id is server-bound verified session identity, never browser input.
-- The database independently verifies active account + confirmed original email
-- AND the one-time proof. Matching email/order number alone cannot claim anything.
create function public.claim_guest_order_016(p_token_hash text,p_customer_id uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare o public.orders%rowtype; c public.guest_order_claims%rowtype; target uuid; history_id uuid;
 verified_email text; binding text; stamp timestamptz; after_revision bigint;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception using errcode='42501',message='CLAIM_PERMISSION_DENIED'; end if;
 if p_customer_id is null or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$'
 or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,80}$' then raise exception 'CLAIM_INVALID'; end if;
 -- SHARE, not KEY SHARE: concurrent contact verification/revocation/profile
 -- deactivation must wait through this transaction. Compatible with FK reads.
 select lower(btrim(u.email)) into verified_email from auth.users u
 where u.id=p_customer_id and u.email_confirmed_at is not null for share;
 if not found or verified_email is null then raise exception 'CLAIM_INVALID'; end if;
 perform 1 from public.profiles where id=p_customer_id and status='Active' for share;
 if not found or exists(select 1 from public.user_roles ur join public.roles r on r.id=ur.role_id
  where ur.user_id=p_customer_id and ur.active and r.active and r.key='admin') then raise exception 'CLAIM_INVALID'; end if;
 -- Discover only the immutable order ID. Always lock order before claim, as the
 -- fulfillment writer does; re-read everything after both locks are acquired.
 select order_id into target from public.guest_order_claims where claim_token_hash=p_token_hash;
 if not found then raise exception 'CLAIM_INVALID'; end if;
 select * into o from public.orders where id=target for update;
 if not found then raise exception 'CLAIM_INVALID'; end if;
 select * into c from public.guest_order_claims where order_id=o.id and claim_token_hash=p_token_hash for update;
 stamp:=clock_timestamp();
 binding:=encode(sha256(convert_to('rf:guest-contact:016:'||verified_email,'UTF8')),'hex');
 if not found or verified_email is distinct from lower(btrim(o.customer_email))
 or c.contact_binding_hash is distinct from binding or c.audit_metadata->'contractVersion' is distinct from '16'::jsonb
 or c.audit_metadata->'originalCustomerId' is distinct from 'null'::jsonb
 then raise exception 'CLAIM_INVALID'; end if;
 if c.used_at is not null then raise exception 'CLAIM_ALREADY_USED'; end if;
 if c.revoked_at is not null or o.customer_id is not null then raise exception 'CLAIM_INVALID'; end if;
 if c.expires_at<=stamp then raise exception 'CLAIM_EXPIRED'; end if;
 if c.created_at>stamp or c.expires_at>o.created_at+interval '7 days' or o.revision=9223372036854775807
 then raise exception 'CLAIM_INVALID'; end if;
 if o.checkout_version=2 then perform public.fulfillment_v2_snapshot_014(o.id);
 elsif o.checkout_version<>1 then raise exception 'CLAIM_INVALID'; end if;
 history_id:=gen_random_uuid();
 update public.guest_order_claims set used_at=stamp,linked_customer_id=p_customer_id,
  audit_metadata=c.audit_metadata||jsonb_build_object('historyId',history_id) where id=c.id;
 update public.orders set customer_id=p_customer_id,revision=revision+1 where id=o.id and customer_id is null
 returning revision into after_revision;
 if not found then raise exception 'CLAIM_INVALID'; end if;
 insert into public.order_status_history(id,order_id,from_status,to_status,note,changed_by,is_customer_visible)
 values(history_id,o.id,o.status,o.status,'Guest order associated with verified customer account.',p_customer_id,true);
 -- Preserve the pre-existing automatic claim audit; add correlated, attributable
 -- completion evidence. Neither entry contains claim/contact hashes or tokens.
 insert into public.admin_audit_logs(admin_id,action,resource,resource_id,request_id,metadata)
 values(p_customer_id,'guest_order_claim.completed','orders',o.id::text,p_request_id,jsonb_build_object(
  'contractVersion',16,'claimId',c.id,'changedKeys',jsonb_build_array('customer_id'),
  'originalCustomerId',null,'beforeRevision',o.revision::text,'afterRevision',after_revision::text));
 return jsonb_build_object('contractVersion',16,'claimed',true,'orderId',o.id,'orderNumber',o.order_number,
  'status',o.status,'paymentStatus',o.payment_status,'revision',after_revision::text);
end; $fn$;

-- Strip ALL inherited default function grants, not just the three browser roles.
do $acl$
declare p record; a record;
begin
 for p in select oid from pg_proc where pronamespace='public'::regnamespace and proname in
 ('guest_order_original_customer_016','guest_order_claim_evidence_guard_016','issue_guest_order_claim_016','claim_guest_order_016') loop
  for a in select distinct x.grantee,r.rolname from aclexplode(coalesce((select proacl from pg_proc where oid=p.oid),acldefault('f','postgres'::regrole))) x
   left join pg_roles r on r.oid=x.grantee where x.grantee<>'postgres'::regrole loop
   execute format('revoke all on function %s from %s',p.oid::regprocedure,case when a.grantee=0 then 'PUBLIC' else quote_ident(a.rolname) end);
  end loop;
 end loop;
end; $acl$;
revoke all on function public.issue_guest_order_claim_016(uuid,text,text),public.claim_guest_order_016(text,uuid,text) from public,anon,authenticated;
grant execute on function public.issue_guest_order_claim_016(uuid,text,text),public.claim_guest_order_016(text,uuid,text) to service_role;
commit;
