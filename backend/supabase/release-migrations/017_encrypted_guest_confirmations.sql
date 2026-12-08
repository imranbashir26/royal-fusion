-- Release 017 proposal: encrypted guest confirmation outbox only; no dispatcher.
-- Local preparation. Separate installation approval and read-only PRE required.
-- No replacement of existing functions, ACLs, RLS policies or commerce values.
begin;
set local search_path=pg_catalog,public;
set local lock_timeout='5s';
set local statement_timeout='60s';

do $pre$
declare r record; p pg_proc%rowtype;
begin
 if current_user<>'postgres' or current_setting('server_version_num')::integer not between 170000 and 179999
 or current_setting('transaction_isolation')<>'read committed' then raise exception 'RF_CONFIRM017_EXECUTION_CONTEXT'; end if;
 if to_regclass('public.guest_order_confirmations') is not null or exists(select 1 from pg_proc
 where pronamespace='public'::regnamespace and proname like 'guest_confirmation_%_017')
 or exists(select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='guest_confirmation_intent_017')
 then raise exception 'RF_CONFIRM017_ALREADY_PRESENT'; end if;
 if not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls and not rolsuper)
 or exists(select 1 from pg_roles b cross join pg_roles x where b.rolname in ('anon','authenticated')
 and (x.rolname in ('postgres','service_role') or x.rolsuper or x.rolbypassrls or x.rolcreaterole)
 and (b.oid=x.oid or pg_has_role(b.oid,x.oid,'USAGE') or pg_has_role(b.oid,x.oid,'SET')))
 then raise exception 'RF_CONFIRM017_ROLE_PREREQUISITE'; end if;
 for r in select c.* from pg_class c where c.oid in ('public.orders'::regclass,'public.guest_order_claims'::regclass,
 'public.admin_audit_logs'::regclass,'public.profiles'::regclass,'public.user_roles'::regclass,'public.roles'::regclass,
 'public.role_permissions'::regclass,'public.permissions'::regclass) loop
  if r.relowner<>'postgres'::regrole or not r.relrowsecurity or r.relforcerowsecurity then
   raise exception 'RF_CONFIRM017_SECURITY_PREREQUISITE: %',r.relname; end if;
 end loop;
 -- Existing definitions are compared after CRLF -> LF normalization, never patched.
 for r in select * from (values
 ('public.checkout_snapshot_write_guard_013()','0f87432410b8b67e782b5501cefe4ca1cac9c014e6bcbf8583b604185a2ce98b'),
 ('public.fulfillment_v2_snapshot_014(uuid)','256d709ffb8422634a954a8ed17bc246acb54af1d29fb024e5be5da16665ea32'),
 ('public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)','0b3185576644c601e19d49e3c542d40591423e0105b3dd6ff4fe2aeb2e3dbffa'),
 ('public.guard_v1_confirmation_007()','1ee419f33b2bcd5390275f617f0f6b69ae6614a1312fb5f9cd18522e3dc71985'),
 ('public.apply_admin_order_action_v2_014_internal(uuid,uuid,text,uuid,text,jsonb,text)','86510016a07b90bf8adceb934f4d9669f0d774ff2bc9a373eacd83dfc6eec73c'),
 ('public.guest_order_original_customer_016(uuid,uuid)','f8421f19da7ea1858c99bb2b1f2a696f5ce0a5efda561c7b261b29ea54b4a626'),
 ('public.guest_order_claim_evidence_guard_016()','a226dd956b649b237cb233577398a1fe0aadf03556ff4abe660f1c2a9a0da08e'),
 ('public.issue_guest_order_claim_016(uuid,text,text)','6750a67f21636768af8ca2fbd3d08a6eecd6e73aa3c44fafe91b54980d98ef14'),
 ('public.claim_guest_order_016(text,uuid,text)','55957cf144ad8c641d7d8f859753286e963ae4bba814a5c88597f03ef360b90e')
 ) expected(signature,hash) loop
  select * into p from pg_proc where oid=to_regprocedure(r.signature);
  if not found or p.proowner<>'postgres'::regrole
  or p.prosecdef<>(r.signature not in ('public.checkout_snapshot_write_guard_013()','public.guard_v1_confirmation_007()',
   'public.guest_order_original_customer_016(uuid,uuid)','public.guest_order_claim_evidence_guard_016()'))
  or p.proconfig is distinct from (case when r.signature in ('public.issue_guest_order_claim_016(uuid,text,text)','public.claim_guest_order_016(text,uuid,text)')
   then array['search_path=""','lock_timeout=5s'] else array['search_path=""'] end)
  or encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')<>r.hash
  then raise exception 'RF_CONFIRM017_RELEASE016_DRIFT: %',r.signature; end if;
 end loop;
 if not exists(select 1 from pg_trigger where tgrelid='public.admin_audit_logs'::regclass
 and tgname='admin_audit_logs_immutable' and tgenabled='O' and tgtype=27
 and tgfoid='public.protect_admin_audit_log()'::regprocedure)
 or (select count(*) from pg_trigger where tgrelid='public.guest_order_claims'::regclass
 and tgname in ('guest_order_claims_evidence_016','guest_order_claims_no_truncate_016') and tgenabled='O')<>2
 then raise exception 'RF_CONFIRM017_EVIDENCE_PREREQUISITE'; end if;
 lock table public.orders,public.guest_order_claims,public.admin_audit_logs in access exclusive mode nowait;
end; $pre$;

create table public.guest_order_confirmations(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null unique references public.orders(id) on delete restrict,
 state text not null default 'intent' check(state in ('intent','prepared','registered','sending','retry','review','accepted','expired','suppressed','abandoned')),
 template_version smallint not null default 1 check(template_version=1),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null check(isfinite(expires_at)),
 revision bigint not null default 0 check(revision>=0),
 ciphertext bytea,nonce bytea,auth_tag bytea,key_id text,encryption_version smallint,
 request_digest text,token_hash text unique,prepared_xid xid8,
 claim_id uuid references public.guest_order_claims(id) on delete restrict,
 lease_id uuid,lease_until timestamptz,lease_generation bigint not null default 0 check(lease_generation>=0),
 attempt_count smallint not null default 0 check(attempt_count between 0 and 8),
 attempt_id uuid,attempt_xid xid8,attempt_generation bigint,attempt_lease_id uuid,
 first_attempt_at timestamptz,last_attempt_at timestamptz,
 next_attempt_at timestamptz not null default clock_timestamp(),
 provider_key text not null unique,provider_message_id uuid,
 accepted_at timestamptz,purged_at timestamptz,
 result_kind text check(result_kind in ('accepted','uncertain','permanent','reconciled','abandoned')),
 constraint confirmation_017_lease check((lease_id is null)=(lease_until is null)),
 constraint confirmation_017_prepared check(
  case when prepared_xid is null then token_hash is null and request_digest is null and key_id is null and encryption_version is null and ciphertext is null
  else coalesce(token_hash ~ '^[0-9a-f]{64}$' and request_digest ~ '^[0-9a-f]{64}$'
   and key_id ~ '^[A-Za-z0-9_-]{1,64}$' and encryption_version=1,false) end),
 constraint confirmation_017_cipher check(
  (ciphertext is null and nonce is null and auth_tag is null)
  or coalesce(octet_length(ciphertext) between 32 and 32768 and octet_length(nonce)=12 and octet_length(auth_tag)=16,false)),
 constraint confirmation_017_state check(
  (state='intent' and prepared_xid is null and claim_id is null)
  or (state='prepared' and prepared_xid is not null and claim_id is null and ciphertext is not null)
  or (state in ('registered','sending','retry') and claim_id is not null and ciphertext is not null)
  or state='review'
  or (state in ('accepted','expired','suppressed','abandoned') and ciphertext is null and purged_at is not null)),
 constraint confirmation_017_attempt check(
  (attempt_count=0 and attempt_id is null and attempt_xid is null and first_attempt_at is null and last_attempt_at is null and attempt_generation is null and attempt_lease_id is null)
  or (attempt_count>0 and claim_id is not null and attempt_id is not null and attempt_xid is not null
   and first_attempt_at is not null and last_attempt_at is not null and last_attempt_at>=first_attempt_at and attempt_generation>=1 and attempt_lease_id is not null)),
 constraint confirmation_017_acceptance check((provider_message_id is null)=(accepted_at is null)
  and (state<>'accepted' or provider_message_id is not null))
);
create index guest_confirmation_due_017 on public.guest_order_confirmations(next_attempt_at,id)
 where state in ('intent','prepared','registered','sending','retry');
create index guest_confirmation_expiry_017 on public.guest_order_confirmations(expires_at,id) where ciphertext is not null or state='intent';
create unique index guest_confirmation_nonce_017 on public.guest_order_confirmations(key_id,nonce) where nonce is not null;
alter table public.guest_order_confirmations enable row level security;
-- No table access, including service_role. Only the restricted SECURITY DEFINER RPCs.
do $acl_table$
declare a record;
begin
 for a in select distinct x.grantee from pg_class c cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) x
 where c.oid='public.guest_order_confirmations'::regclass and x.grantee<>'postgres'::regrole loop
  if a.grantee=0 then revoke all on public.guest_order_confirmations from public;
  else execute format('revoke all on public.guest_order_confirmations from %I',pg_get_userbyid(a.grantee)); end if;
 end loop;
end; $acl_table$;

create function public.guest_confirmation_service_017(p_request_id text) returns void
language plpgsql security invoker set search_path='' as $fn$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception using errcode='42501',message='OUTBOX_PERMISSION_DENIED'; end if;
 if p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,80}$'
 or current_setting('transaction_isolation')<>'read committed' then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
end; $fn$;

create function public.guest_confirmation_dto_017(j public.guest_order_confirmations) returns jsonb
language sql security invoker set search_path='' as $fn$
 select jsonb_build_object('contractVersion',17,'id',j.id,'orderId',j.order_id,'state',j.state,
 'expiresAt',j.expires_at,'revision',j.revision::text,'leaseId',j.lease_id,'leaseUntil',j.lease_until,
 'leaseGeneration',j.lease_generation::text,'attemptCount',j.attempt_count,'attemptId',j.attempt_id,
 'firstAttemptAt',j.first_attempt_at,'nextAttemptAt',j.next_attempt_at,'providerKey',j.provider_key,
 'providerMessageId',j.provider_message_id,'purgedAt',j.purged_at);
$fn$;

create function public.guest_confirmation_audit_017(j public.guest_order_confirmations,p_action text,p_request_id text,p_actor uuid,p_before bigint) returns void
language sql security invoker set search_path='' as $fn$
 insert into public.admin_audit_logs(admin_id,action,resource,resource_id,request_id,metadata)
 values(p_actor,'guest_confirmation.'||p_action,'guest_order_confirmations',j.id::text,p_request_id,
 jsonb_build_object('contractVersion',17,'orderId',j.order_id,'state',j.state,'attemptCount',j.attempt_count,
 'beforeRevision',p_before::text,'afterRevision',j.revision::text,'leaseGeneration',j.lease_generation::text));
$fn$;

create function public.guest_confirmation_guard_017() returns trigger
language plpgsql security invoker set search_path='' as $fn$
begin
 if tg_op in ('DELETE','TRUNCATE') then raise exception 'OUTBOX_EVIDENCE_IMMUTABLE'; end if;
 if new.id<>old.id or new.order_id<>old.order_id or new.created_at<>old.created_at or new.expires_at<>old.expires_at
 or new.template_version<>old.template_version or new.provider_key<>old.provider_key
 or new.revision<>old.revision+1 or new.attempt_count<old.attempt_count or new.lease_generation<old.lease_generation
 or (old.first_attempt_at is not null and new.first_attempt_at is distinct from old.first_attempt_at)
 or (old.claim_id is not null and new.claim_id is distinct from old.claim_id)
 or (old.provider_message_id is not null and (new.provider_message_id is distinct from old.provider_message_id or new.accepted_at is distinct from old.accepted_at))
 then raise exception 'OUTBOX_IDENTITY_IMMUTABLE'; end if;
 if old.prepared_xid is not null then
  if (new.token_hash,new.request_digest,new.key_id,new.encryption_version,new.prepared_xid)
   is distinct from (old.token_hash,old.request_digest,old.key_id,old.encryption_version,old.prepared_xid)
  then raise exception 'OUTBOX_PROOF_IMMUTABLE'; end if;
  if (new.ciphertext,new.nonce,new.auth_tag) is distinct from (old.ciphertext,old.nonce,old.auth_tag)
  and not (old.ciphertext is not null and new.ciphertext is null and new.nonce is null and new.auth_tag is null
   and new.state in ('accepted','expired','suppressed','abandoned') and new.purged_at is not null)
  then raise exception 'OUTBOX_PROOF_IMMUTABLE'; end if;
 end if;
 if old.state in ('accepted','expired','suppressed','abandoned') and new.state<>old.state then raise exception 'OUTBOX_TERMINAL'; end if;
 return new;
end; $fn$;
create trigger guest_confirmation_guard_017 before update or delete on public.guest_order_confirmations
 for each row execute function public.guest_confirmation_guard_017();
create trigger guest_confirmation_no_truncate_017 before truncate on public.guest_order_confirmations
 for each statement execute function public.guest_confirmation_guard_017();

create function public.guest_confirmation_save_017(j public.guest_order_confirmations,p_action text,p_request_id text,p_actor uuid default null)
returns public.guest_order_confirmations language plpgsql security invoker set search_path='' as $fn$
declare before_revision bigint:=j.revision;
begin
 update public.guest_order_confirmations q set state=j.state,updated_at=clock_timestamp(),revision=q.revision+1,
 ciphertext=j.ciphertext,nonce=j.nonce,auth_tag=j.auth_tag,key_id=j.key_id,encryption_version=j.encryption_version,
 request_digest=j.request_digest,token_hash=j.token_hash,prepared_xid=j.prepared_xid,claim_id=j.claim_id,
 lease_id=j.lease_id,lease_until=j.lease_until,lease_generation=j.lease_generation,attempt_count=j.attempt_count,
 attempt_id=j.attempt_id,attempt_xid=j.attempt_xid,attempt_generation=j.attempt_generation,attempt_lease_id=j.attempt_lease_id,
 first_attempt_at=j.first_attempt_at,last_attempt_at=j.last_attempt_at,next_attempt_at=j.next_attempt_at,
 provider_message_id=j.provider_message_id,accepted_at=j.accepted_at,purged_at=j.purged_at,result_kind=j.result_kind
 where q.id=j.id and q.revision=j.revision returning q.* into j;
 if not found then raise exception using errcode='40001',message='OUTBOX_STALE'; end if;
 perform public.guest_confirmation_audit_017(j,p_action,p_request_id,p_actor,before_revision);
 return j;
end; $fn$;

create function public.guest_confirmation_intent_017() returns trigger
language plpgsql security invoker set search_path='' as $fn$
declare j public.guest_order_confirmations; stamp timestamptz:=clock_timestamp();event_id uuid:=gen_random_uuid();
begin
 -- Optional/invalid contact must not break otherwise supported guest checkout.
 if new.customer_id is not null or new.checkout_version not in (1,2) or new.customer_email is null
 or length(btrim(new.customer_email))>254 or lower(btrim(new.customer_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
 or not isfinite(new.created_at) or new.created_at>stamp or new.created_at+interval '7 days'<=stamp then return new; end if;
 insert into public.guest_order_confirmations(id,order_id,expires_at,provider_key)
 values(event_id,new.id,new.created_at+interval '7 days','order-confirmation/'||event_id::text||'/v1') returning * into j;
 perform public.guest_confirmation_audit_017(j,'intent','intent_'||replace(new.id::text,'-',''),null,null);
 return new;
end; $fn$;
create trigger guest_confirmation_intent_017 after insert on public.orders
 for each row execute function public.guest_confirmation_intent_017();

create function public.guest_confirmation_locked_017(p_id uuid,p_lease uuid,p_generation bigint)
returns public.guest_order_confirmations language plpgsql security invoker set search_path='' as $fn$
declare j public.guest_order_confirmations; target uuid;
begin
 if p_id is null or p_lease is null or p_generation is null or p_generation<1 then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 select order_id into target from public.guest_order_confirmations where id=p_id;
 if not found then raise exception 'OUTBOX_UNAVAILABLE'; end if;
 perform 1 from public.orders where id=target for update;
 select * into j from public.guest_order_confirmations where id=p_id for update;
 if j.lease_id is distinct from p_lease or j.lease_generation<>p_generation or j.lease_until<=clock_timestamp()
 then raise exception using errcode='40001',message='OUTBOX_STALE_LEASE'; end if;
 return j;
end; $fn$;

create function public.guest_confirmation_refresh_017(j public.guest_order_confirmations,p_request_id text)
returns public.guest_order_confirmations language plpgsql security invoker set search_path='' as $fn$
declare c public.guest_order_claims; stamp timestamptz:=clock_timestamp(); target_state text;
begin
 if j.state in ('accepted','expired','suppressed','abandoned') then return j; end if;
 if exists(select 1 from public.orders where id=j.order_id and customer_id is not null) then target_state:='suppressed'; end if;
 if j.claim_id is not null then
  select * into c from public.guest_order_claims where id=j.claim_id and order_id=j.order_id for update;
  if not found or c.claim_token_hash<>j.token_hash or c.expires_at<>j.expires_at
   or c.audit_metadata->'contractVersion' is distinct from '16'::jsonb then raise exception 'OUTBOX_CLAIM_DRIFT'; end if;
  if c.used_at is not null or c.revoked_at is not null then target_state:='suppressed'; end if;
 end if;
 if j.expires_at<=stamp then target_state:='expired'; end if;
 if target_state is not null then
  j.state:=target_state;j.ciphertext:=null;j.nonce:=null;j.auth_tag:=null;j.purged_at:=stamp;
  j.lease_id:=null;j.lease_until:=null;
  return public.guest_confirmation_save_017(j,'purged',p_request_id);
 end if;
 if j.first_attempt_at is not null and (j.first_attempt_at+interval '23 hours'<=stamp or j.attempt_count>=8)
 and (j.lease_until is null or j.lease_until<=stamp) and j.state<>'review' then
  j.state:='review';j.lease_id:=null;j.lease_until:=null;
  return public.guest_confirmation_save_017(j,'review',p_request_id);
 end if;
 return j;
end; $fn$;

create function public.guest_confirmation_purge_017(p_limit integer,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare candidate record;j public.guest_order_confirmations;result jsonb:='[]'::jsonb;
begin
 perform public.guest_confirmation_service_017(p_request_id);
 if p_limit is null or p_limit not between 1 and 50 then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 for candidate in select q.id,q.order_id from public.guest_order_confirmations q join public.orders o on o.id=q.order_id
 where q.state not in ('accepted','expired','suppressed','abandoned') and (q.expires_at<=clock_timestamp()
 or exists(select 1 from public.guest_order_claims c where c.id=q.claim_id and (c.used_at is not null or c.revoked_at is not null))
 or (q.state<>'review' and q.first_attempt_at is not null and (q.attempt_count>=8 or q.first_attempt_at+interval '23 hours'<=clock_timestamp())
 and (q.lease_until is null or q.lease_until<=clock_timestamp())))
 order by q.expires_at,q.id limit p_limit for update of o skip locked loop
  select * into j from public.guest_order_confirmations where id=candidate.id for update skip locked;
  if found then j:=public.guest_confirmation_refresh_017(j,p_request_id);result:=result||jsonb_build_array(public.guest_confirmation_dto_017(j)); end if;
 end loop;
 return jsonb_build_object('contractVersion',17,'processed',result);
end; $fn$;

create function public.guest_confirmation_lease_017(p_lease uuid,p_limit integer,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_confirmations; result jsonb:='[]'::jsonb;stamp timestamptz:=clock_timestamp();
begin
 perform public.guest_confirmation_service_017(p_request_id);
 if p_lease is null or p_limit is null or p_limit not between 1 and 10 then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 -- Overlapping retries of one acquisition must not allocate two disjoint batches.
 if not pg_try_advisory_xact_lock(hashtextextended('rf:confirmation017:lease:'||p_lease::text,0)) then
  raise exception using errcode='55P03',message='OUTBOX_LEASE_BUSY'; end if;
 -- Acquiring the same live batch after a lost response returns its existing leases.
 select coalesce(jsonb_agg(public.guest_confirmation_dto_017(q) order by q.id),'[]') into result
 from public.guest_order_confirmations q where q.lease_id=p_lease and q.lease_until>stamp;
 if jsonb_array_length(result)>0 then return jsonb_build_object('contractVersion',17,'jobs',result); end if;
 for j in select * from public.guest_order_confirmations q where q.state in ('intent','prepared','registered','sending','retry')
 and q.expires_at>stamp and q.next_attempt_at<=stamp and (q.lease_until is null or q.lease_until<=stamp)
 and q.attempt_count<8 and (q.first_attempt_at is null or q.first_attempt_at+interval '23 hours'>stamp)
 order by q.next_attempt_at,q.id limit p_limit for update skip locked loop
  j.lease_id:=p_lease;j.lease_until:=clock_timestamp()+interval '120 seconds';j.lease_generation:=j.lease_generation+1;
  j:=public.guest_confirmation_save_017(j,'leased',p_request_id);
  result:=result||jsonb_build_array(public.guest_confirmation_dto_017(j));
 end loop;
 return jsonb_build_object('contractVersion',17,'jobs',result);
end; $fn$;

create function public.guest_confirmation_prepare_017(p_id uuid,p_lease uuid,p_generation bigint,p_payload jsonb,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_confirmations; cipher bytea;iv bytea;tag bytea;
begin
 perform public.guest_confirmation_service_017(p_request_id);
 if jsonb_typeof(p_payload) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_payload))<>7
 or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('ciphertext','nonce','authTag','keyId','encryptionVersion','requestDigest','tokenHash'))
 or exists(select 1 from jsonb_each(p_payload) e where (e.key<>'encryptionVersion' and jsonb_typeof(e.value)<>'string'))
 or p_payload->'encryptionVersion' is distinct from '1'::jsonb
 or coalesce(p_payload->>'keyId','') !~ '^[A-Za-z0-9_-]{1,64}$'
 or coalesce(p_payload->>'tokenHash','') !~ '^[0-9a-f]{64}$' or coalesce(p_payload->>'requestDigest','') !~ '^[0-9a-f]{64}$'
 or length(p_payload->>'ciphertext')>45000 then raise exception 'OUTBOX_INVALID_PREPARATION'; end if;
 begin
  cipher:=decode(p_payload->>'ciphertext','base64');iv:=decode(p_payload->>'nonce','base64');tag:=decode(p_payload->>'authTag','base64');
 exception when others then raise exception 'OUTBOX_INVALID_PREPARATION'; end;
 if octet_length(cipher) not between 32 and 32768 or octet_length(iv)<>12 or octet_length(tag)<>16 then raise exception 'OUTBOX_INVALID_PREPARATION'; end if;
 j:=public.guest_confirmation_locked_017(p_id,p_lease,p_generation);
 j:=public.guest_confirmation_refresh_017(j,p_request_id);
 if j.state in ('expired','suppressed') then return public.guest_confirmation_dto_017(j); end if;
 if j.state<>'intent' then
  if j.state='prepared' and (j.ciphertext,j.nonce,j.auth_tag,j.key_id,j.encryption_version,j.request_digest,j.token_hash)
   is not distinct from (cipher,iv,tag,p_payload->>'keyId',1::smallint,p_payload->>'requestDigest',p_payload->>'tokenHash')
  then return public.guest_confirmation_dto_017(j); end if;
  raise exception 'OUTBOX_PROOF_IMMUTABLE';
 end if;
 j.state:='prepared';j.ciphertext:=cipher;j.nonce:=iv;j.auth_tag:=tag;j.key_id:=p_payload->>'keyId';j.encryption_version:=1;
 j.request_digest:=p_payload->>'requestDigest';j.token_hash:=p_payload->>'tokenHash';j.prepared_xid:=pg_current_xact_id();
 j:=public.guest_confirmation_save_017(j,'prepared',p_request_id);
 return public.guest_confirmation_dto_017(j);
end; $fn$;

create function public.guest_confirmation_register_017(p_id uuid,p_lease uuid,p_generation bigint,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_confirmations; registered jsonb;
begin
 perform public.guest_confirmation_service_017(p_request_id);
 j:=public.guest_confirmation_locked_017(p_id,p_lease,p_generation);j:=public.guest_confirmation_refresh_017(j,p_request_id);
 if j.state in ('expired','suppressed') then return public.guest_confirmation_dto_017(j); end if;
 if j.state='registered' then return public.guest_confirmation_dto_017(j); end if;
 if j.state<>'prepared' then raise exception 'OUTBOX_NOT_PREPARED'; end if;
 -- A different transaction must have COMMITTED the ciphertext before issuance.
 if j.prepared_xid=pg_current_xact_id() or pg_xact_status(j.prepared_xid) is distinct from 'committed'
 then raise exception 'OUTBOX_PREPARATION_NOT_COMMITTED'; end if;
 registered:=public.issue_guest_order_claim_016(j.order_id,j.token_hash,p_request_id);
 if registered->'contractVersion' is distinct from '16'::jsonb or registered->>'claimId' is null
 or (registered->>'expiresAt')::timestamptz<>j.expires_at then raise exception 'OUTBOX_INVALID_REGISTRATION'; end if;
 j.claim_id:=(registered->>'claimId')::uuid;j.state:='registered';
 j:=public.guest_confirmation_save_017(j,'registered',p_request_id);
 return public.guest_confirmation_dto_017(j);
end; $fn$;

create function public.guest_confirmation_attempt_017(p_id uuid,p_lease uuid,p_generation bigint,p_attempt uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_confirmations;stamp timestamptz;slots interval[]:=array[interval '1 minute',interval '5 minutes',interval '30 minutes',interval '2 hours',interval '6 hours',interval '12 hours',interval '22 hours'];
begin
 perform public.guest_confirmation_service_017(p_request_id);
 if p_attempt is null then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 j:=public.guest_confirmation_locked_017(p_id,p_lease,p_generation);j:=public.guest_confirmation_refresh_017(j,p_request_id);stamp:=clock_timestamp();
 if j.state in ('expired','suppressed') then return public.guest_confirmation_dto_017(j); end if;
 if j.state='sending' and j.attempt_id=p_attempt and j.attempt_generation=j.lease_generation then
  return public.guest_confirmation_dto_017(j)||jsonb_build_object('created',false); end if;
 if j.state not in ('registered','retry','sending') or (j.state='sending' and j.attempt_generation=j.lease_generation)
 then raise exception 'OUTBOX_NOT_DISPATCHABLE'; end if;
 if j.next_attempt_at>stamp then raise exception 'OUTBOX_RETRY_NOT_DUE'; end if;
 if j.attempt_count>=8 or (j.first_attempt_at is not null and j.first_attempt_at+interval '23 hours'<=stamp+interval '10 seconds')
 or j.expires_at<=stamp+interval '10 seconds' then
  j.state:='review';j.lease_id:=null;j.lease_until:=null;j:=public.guest_confirmation_save_017(j,'review',p_request_id);
  return public.guest_confirmation_dto_017(j);
 end if;
 j.attempt_count:=j.attempt_count+1;j.first_attempt_at:=coalesce(j.first_attempt_at,stamp);j.last_attempt_at:=stamp;
 j.attempt_id:=p_attempt;j.attempt_xid:=pg_current_xact_id();j.attempt_generation:=j.lease_generation;j.attempt_lease_id:=p_lease;j.state:='sending';j.result_kind:=null;
 j.next_attempt_at:=case when j.attempt_count=8 then j.first_attempt_at+interval '23 hours' else j.first_attempt_at+slots[j.attempt_count] end;
 j:=public.guest_confirmation_save_017(j,'attempt',p_request_id);
 return public.guest_confirmation_dto_017(j)||jsonb_build_object('created',true);
end; $fn$;

create function public.guest_confirmation_snapshot_017(p_id uuid,p_lease uuid,p_generation bigint,p_attempt uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_confirmations;result jsonb;stamp timestamptz;
begin
 perform public.guest_confirmation_service_017(p_request_id);
 j:=public.guest_confirmation_locked_017(p_id,p_lease,p_generation);j:=public.guest_confirmation_refresh_017(j,p_request_id);stamp:=clock_timestamp();
 result:=public.guest_confirmation_dto_017(j);
 if j.state in ('intent','expired','suppressed','accepted','abandoned','review') then return result; end if;
 if j.prepared_xid=pg_current_xact_id() or pg_xact_status(j.prepared_xid) is distinct from 'committed' then raise exception 'OUTBOX_PREPARATION_NOT_COMMITTED'; end if;
 if p_attempt is not null then
  if j.state<>'sending' or j.attempt_id<>p_attempt or j.attempt_generation<>j.lease_generation or j.attempt_lease_id is distinct from p_lease
   or j.attempt_xid=pg_current_xact_id() or pg_xact_status(j.attempt_xid) is distinct from 'committed'
  then raise exception 'OUTBOX_ATTEMPT_NOT_COMMITTED'; end if;
  if least(j.expires_at,j.first_attempt_at+interval '23 hours',j.lease_until)<=stamp+interval '10 seconds'
  then raise exception 'OUTBOX_DISPATCH_DEADLINE'; end if;
 end if;
 -- BACKEND ONLY. No endpoint may forward this encrypted recovery/dispatch material.
 return result||jsonb_build_object('purpose',case when p_attempt is null then 'recovery' else 'dispatch' end,
  'material',jsonb_build_object('ciphertext',translate(encode(j.ciphertext,'base64'),E'\r\n',''),'nonce',encode(j.nonce,'base64'),
   'authTag',encode(j.auth_tag,'base64'),'keyId',j.key_id,'encryptionVersion',j.encryption_version,
   'tokenHash',j.token_hash,'requestDigest',j.request_digest,'templateVersion',j.template_version));
end; $fn$;

create function public.guest_confirmation_result_017(p_id uuid,p_lease uuid,p_generation bigint,p_attempt uuid,
 p_result text,p_provider_id uuid,p_retry_after integer,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_confirmations; stamp timestamptz;
begin
 perform public.guest_confirmation_service_017(p_request_id);
 if p_attempt is null or p_result is null or p_result not in ('accepted','uncertain','permanent')
 or p_retry_after is null or p_retry_after not between 0 and 82800 or (p_result='accepted')<>(p_provider_id is not null)
 then raise exception 'OUTBOX_INVALID_RESULT'; end if;
 -- Exact acknowledged result replay is read-only; it cannot create a new attempt.
 select * into j from public.guest_order_confirmations where id=p_id;
 if found and j.attempt_id=p_attempt and j.attempt_generation=p_generation and j.lease_generation=p_generation
 and j.attempt_lease_id=p_lease and j.result_kind=p_result
 and j.provider_message_id is not distinct from p_provider_id then return public.guest_confirmation_dto_017(j); end if;
 j:=public.guest_confirmation_locked_017(p_id,p_lease,p_generation);j:=public.guest_confirmation_refresh_017(j,p_request_id);stamp:=clock_timestamp();
 if j.state in ('expired','suppressed') then return public.guest_confirmation_dto_017(j); end if;
 if j.state<>'sending' or j.attempt_id<>p_attempt or j.attempt_generation<>j.lease_generation
 or j.attempt_xid=pg_current_xact_id() or pg_xact_status(j.attempt_xid) is distinct from 'committed'
 then raise exception 'OUTBOX_INVALID_ATTEMPT'; end if;
 j.result_kind:=p_result;
 if p_result='accepted' then
  j.state:='accepted';j.provider_message_id:=p_provider_id;j.accepted_at:=stamp;
  j.ciphertext:=null;j.nonce:=null;j.auth_tag:=null;j.purged_at:=stamp;
 else
  j.next_attempt_at:=greatest(j.next_attempt_at,stamp+make_interval(secs=>p_retry_after));
  j.state:=case when p_result='permanent' or j.attempt_count>=8 or j.next_attempt_at+interval '10 seconds'>=least(j.expires_at,j.first_attempt_at+interval '23 hours') then 'review' else 'retry' end;
 end if;
 j.lease_id:=null;j.lease_until:=null;
 j:=public.guest_confirmation_save_017(j,'result',p_request_id);
 return public.guest_confirmation_dto_017(j);
end; $fn$;

create function public.guest_confirmation_recover_017(p_id uuid,p_actor uuid,p_revision bigint,p_action text,p_provider_id uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_confirmations;target uuid;stamp timestamptz;
begin
 perform public.guest_confirmation_service_017(p_request_id);
 if p_actor is null or p_id is null or p_revision is null or p_revision<0 or p_action is null
 or p_action not in ('inspect','resume','confirm_accepted','abandon') or (p_action='confirm_accepted')<>(p_provider_id is not null)
 then raise exception 'OUTBOX_INVALID_RECOVERY'; end if;
 perform 1 from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles pr on pr.id=ur.user_id
 join public.role_permissions rp on rp.role_id=r.id join public.permissions pe on pe.id=rp.permission_id
 where ur.user_id=p_actor and ur.active and r.active and r.key='admin' and pr.status='Active' and pe.key='*'
 for share of ur,r,pr,rp,pe;
 if not found then raise exception using errcode='42501',message='OUTBOX_PERMISSION_DENIED'; end if;
 select order_id into target from public.guest_order_confirmations where id=p_id;
 if not found then raise exception 'OUTBOX_UNAVAILABLE'; end if;
 perform 1 from public.orders where id=target for update;
 select * into j from public.guest_order_confirmations where id=p_id for update;
 if j.revision<>p_revision then raise exception using errcode='40001',message='OUTBOX_STALE'; end if;
 if p_action='inspect' then return public.guest_confirmation_dto_017(j); end if;
 stamp:=clock_timestamp();
 if j.lease_until>stamp then raise exception 'OUTBOX_LEASE_ACTIVE'; end if;
 j:=public.guest_confirmation_refresh_017(j,p_request_id);
 if p_action='resume' then
  if j.state<>'review' or j.ciphertext is null or j.claim_id is null or j.expires_at<=stamp+interval '10 seconds'
  or j.attempt_count>=8 or (j.first_attempt_at is not null and j.first_attempt_at+interval '23 hours'<=stamp+interval '10 seconds')
  then raise exception 'OUTBOX_RECOVERY_NOT_ALLOWED'; end if;
  j.state:='retry';j.next_attempt_at:=greatest(j.next_attempt_at,stamp);
 elsif p_action='confirm_accepted' then
  if j.attempt_count=0 or j.claim_id is null or (j.provider_message_id is not null and j.provider_message_id<>p_provider_id)
  then raise exception 'OUTBOX_RECOVERY_NOT_ALLOWED'; end if;
  if j.state='accepted' then return public.guest_confirmation_dto_017(j); end if;
  if j.state not in ('expired','suppressed','abandoned') then j.state:='accepted'; end if;
  j.provider_message_id:=p_provider_id;j.accepted_at:=stamp;j.result_kind:='reconciled';
  j.ciphertext:=null;j.nonce:=null;j.auth_tag:=null;j.purged_at:=coalesce(j.purged_at,stamp);
 else
  if j.state in ('accepted','expired','suppressed','abandoned') then return public.guest_confirmation_dto_017(j); end if;
  j.state:='abandoned';j.result_kind:='abandoned';j.ciphertext:=null;j.nonce:=null;j.auth_tag:=null;j.purged_at:=stamp;
 end if;
 j.lease_id:=null;j.lease_until:=null;j.lease_generation:=j.lease_generation+1;
 j:=public.guest_confirmation_save_017(j,'recovery_'||p_action,p_request_id,p_actor);
 return public.guest_confirmation_dto_017(j);
end; $fn$;

-- Strip ALL non-owner default grants on new routines, including custom roles.
do $acl_functions$
declare p record;a record;is_rpc boolean;
begin
 for p in select oid,proname,proowner,proacl from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_confirmation_%_017' loop
  for a in select distinct grantee from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) where grantee<>'postgres'::regrole loop
   if a.grantee=0 then execute format('revoke all on function %s from public',p.oid::regprocedure);
   else execute format('revoke all on function %s from %I',p.oid::regprocedure,pg_get_userbyid(a.grantee)); end if;
  end loop;
  is_rpc:=p.proname in ('guest_confirmation_lease_017','guest_confirmation_prepare_017','guest_confirmation_register_017',
   'guest_confirmation_attempt_017','guest_confirmation_snapshot_017','guest_confirmation_result_017','guest_confirmation_recover_017','guest_confirmation_purge_017');
  if is_rpc then execute format('grant execute on function %s to service_role',p.oid::regprocedure); end if;
 end loop;
end; $acl_functions$;
commit;
