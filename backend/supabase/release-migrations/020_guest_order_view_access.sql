-- Release 020: independent order-scoped guest viewing. No production execution authorized.
-- Delivery state machine is a separately named/static adaptation of approved 017.
begin;
set local search_path=pg_catalog,public;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $pre$
declare r record; p pg_proc%rowtype;
begin
 if current_user<>'postgres' or current_setting('server_version_num')::integer not between 170000 and 179999
 or current_setting('transaction_isolation')<>'read committed' then raise exception 'RF_VIEW020_EXECUTION_CONTEXT'; end if;
 if exists(select 1 from pg_class where relnamespace='public'::regnamespace and relname like 'guest_order_view_%') or exists(select 1 from pg_proc
 where pronamespace='public'::regnamespace and proname like 'guest_view_%_020')
 or exists(select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='zz_guest_order_view_intent_020')
 then raise exception 'RF_VIEW020_ALREADY_PRESENT'; end if;
 if not exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls and not rolsuper)
 or exists(select 1 from pg_roles b cross join pg_roles x where b.rolname in ('anon','authenticated')
 and (x.rolname in ('postgres','service_role') or x.rolsuper or x.rolbypassrls or x.rolcreaterole)
 and (b.oid=x.oid or pg_has_role(b.oid,x.oid,'USAGE') or pg_has_role(b.oid,x.oid,'SET')))
 then raise exception 'RF_VIEW020_ROLE_PREREQUISITE'; end if;
 for r in select c.* from pg_class c where c.oid in ('public.orders'::regclass,'public.guest_order_claims'::regclass,'public.guest_order_confirmations'::regclass,
 'public.order_items'::regclass,'public.order_item_components'::regclass,'public.whatsapp_checkout_consents'::regclass,
 'public.admin_audit_logs'::regclass,'public.profiles'::regclass,'public.user_roles'::regclass,'public.roles'::regclass,
 'public.role_permissions'::regclass,'public.permissions'::regclass) loop
  if r.relowner<>'postgres'::regrole or not r.relrowsecurity or r.relforcerowsecurity then
   raise exception 'RF_VIEW020_SECURITY_PREREQUISITE: %',r.relname; end if;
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
,
 ('public.guest_confirmation_intent_017()','c3c21856300d2251f468a752d54501056ae0060eea718d2e9d5ac282dd6619e3'),
 ('public.guest_confirmation_save_017(public.guest_order_confirmations,text,text,uuid)','17c85cfc71d850c2899b3d7144786d2fffb4d332b3a7092ab18ec0669ce8fed8'),
 ('public.guest_confirmation_guard_017()','f6e418aaa06bd8b384d9d374d1ed2e26938d2e2d490c3b88e94a28d48d4dd6ca')
 ) expected(signature,hash) loop
  select * into p from pg_proc where oid=to_regprocedure(r.signature);
  if not found or p.proowner<>'postgres'::regrole
  or p.prosecdef<>(r.signature not in ('public.checkout_snapshot_write_guard_013()','public.guard_v1_confirmation_007()',
   'public.guest_order_original_customer_016(uuid,uuid)','public.guest_order_claim_evidence_guard_016()',
   'public.guest_confirmation_intent_017()','public.guest_confirmation_save_017(public.guest_order_confirmations,text,text,uuid)','public.guest_confirmation_guard_017()'))
  or p.proconfig is distinct from (case when r.signature in ('public.issue_guest_order_claim_016(uuid,text,text)','public.claim_guest_order_016(text,uuid,text)')
   then array['search_path=""','lock_timeout=5s'] else array['search_path=""'] end)
  or encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')<>r.hash
  then raise exception 'RF_VIEW020_RELEASE016_DRIFT: %',r.signature; end if;
 end loop;
 if not exists(select 1 from pg_trigger where tgrelid='public.admin_audit_logs'::regclass
 and tgname='admin_audit_logs_immutable' and tgenabled='O' and tgtype=27
 and tgfoid='public.protect_admin_audit_log()'::regprocedure)
 or (select count(*) from pg_trigger where tgrelid='public.guest_order_claims'::regclass
 and tgname in ('guest_order_claims_evidence_016','guest_order_claims_no_truncate_016') and tgenabled='O')<>2
 then raise exception 'RF_VIEW020_EVIDENCE_PREREQUISITE'; end if;
 if not exists(select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='guest_confirmation_intent_017' and tgenabled='O' and tgtype=5 and tgfoid='public.guest_confirmation_intent_017()'::regprocedure) then raise exception 'RF_VIEW020_INTENT_PREREQUISITE'; end if;
 lock table public.orders,public.guest_order_claims,public.admin_audit_logs in access exclusive mode nowait;
end; $pre$;

create table public.guest_order_view_control(
 singleton boolean primary key default true check(singleton),
 routing_enabled boolean not null default false, access_enabled boolean not null default false,
 recovery_enabled boolean not null default false, dispatch_enabled boolean not null default false
);
insert into public.guest_order_view_control default values;
create table public.guest_order_view_grants(
 id uuid primary key default gen_random_uuid(),order_id uuid not null references public.orders(id) on delete restrict,
 generation bigint not null check(generation>0),token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz not null default clock_timestamp(),expires_at timestamptz not null check(isfinite(expires_at)),
 activated_at timestamptz,revoked_at timestamptz,revocation_marker boolean not null default false,unique(order_id,generation)
);
create table public.guest_order_view_recovery(
 id uuid primary key,ip_hash text not null check(ip_hash ~ '^[0-9a-f]{64}$'),signal_hash text not null check(signal_hash ~ '^[0-9a-f]{64}$'),
 request_digest text not null check(request_digest ~ '^[0-9a-f]{64}$'),payload jsonb,created_at timestamptz not null default clock_timestamp(),
 resolved_at timestamptz,lease_id uuid,lease_until timestamptz,lease_generation bigint not null default 0,
 check((lease_id is null)=(lease_until is null)),check((resolved_at is null)=(payload is not null))
);
create index guest_order_view_recovery_ip_020 on public.guest_order_view_recovery(ip_hash,created_at);
create index guest_order_view_recovery_signal_020 on public.guest_order_view_recovery(signal_hash,created_at);
create table public.guest_order_view_jobs(
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete restrict,
 source_request uuid unique references public.guest_order_view_recovery(id) on delete restrict,
 state text not null default 'intent' check(state in ('intent','prepared','registered','sending','retry','review','accepted','expired','suppressed','abandoned')),
 template_version smallint not null default 2 check(template_version=2),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 expires_at timestamptz not null check(isfinite(expires_at)),
 revision bigint not null default 0 check(revision>=0),
 ciphertext bytea,nonce bytea,auth_tag bytea,key_id text,encryption_version smallint,
 request_digest text,token_hash text unique,prepared_xid xid8,
 grant_id uuid references public.guest_order_view_grants(id) on delete restrict,
 lease_id uuid,lease_until timestamptz,lease_generation bigint not null default 0 check(lease_generation>=0),
 attempt_count smallint not null default 0 check(attempt_count between 0 and 8),
 attempt_id uuid,attempt_xid xid8,attempt_generation bigint,attempt_lease_id uuid,
 first_attempt_at timestamptz,last_attempt_at timestamptz,
 next_attempt_at timestamptz not null default clock_timestamp(),
 provider_key text not null unique,provider_message_id uuid,
 accepted_at timestamptz,purged_at timestamptz,
 result_kind text check(result_kind in ('accepted','uncertain','permanent','reconciled','abandoned')),
 constraint confirmation_020_lease check((lease_id is null)=(lease_until is null)),
 constraint confirmation_020_prepared check(
  case when prepared_xid is null then token_hash is null and request_digest is null and key_id is null and encryption_version is null and ciphertext is null
  else coalesce(token_hash ~ '^[0-9a-f]{64}$' and request_digest ~ '^[0-9a-f]{64}$'
   and key_id ~ '^[A-Za-z0-9_-]{1,64}$' and encryption_version=1,false) end),
 constraint confirmation_020_cipher check(
  (ciphertext is null and nonce is null and auth_tag is null)
  or coalesce(octet_length(ciphertext) between 32 and 32768 and octet_length(nonce)=12 and octet_length(auth_tag)=16,false)),
 constraint confirmation_020_state check(
  (state='intent' and prepared_xid is null and grant_id is null)
  or (state='prepared' and prepared_xid is not null and grant_id is null and ciphertext is not null)
  or (state in ('registered','sending','retry') and grant_id is not null and ciphertext is not null)
  or state='review'
  or (state in ('accepted','expired','suppressed','abandoned') and ciphertext is null and purged_at is not null)),
 constraint confirmation_020_attempt check(
  (attempt_count=0 and attempt_id is null and attempt_xid is null and first_attempt_at is null and last_attempt_at is null and attempt_generation is null and attempt_lease_id is null)
  or (attempt_count>0 and grant_id is not null and attempt_id is not null and attempt_xid is not null
   and first_attempt_at is not null and last_attempt_at is not null and last_attempt_at>=first_attempt_at and attempt_generation>=1 and attempt_lease_id is not null)),
 constraint confirmation_020_acceptance check((provider_message_id is null)=(accepted_at is null)
  and (state<>'accepted' or provider_message_id is not null))
);
create index guest_view_due_020 on public.guest_order_view_jobs(next_attempt_at,id)
 where state in ('intent','prepared','registered','sending','retry');
create index guest_view_expiry_020 on public.guest_order_view_jobs(expires_at,id) where ciphertext is not null or state='intent';
create unique index guest_view_nonce_020 on public.guest_order_view_jobs(key_id,nonce) where nonce is not null;
alter table public.guest_order_view_jobs enable row level security;
-- No table access, including service_role. Only the restricted SECURITY DEFINER RPCs.
do $acl_table$
declare a record;
begin
 for a in select distinct x.grantee from pg_class c cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) x
 where c.oid='public.guest_order_view_jobs'::regclass and x.grantee<>'postgres'::regrole loop
  if a.grantee=0 then revoke all on public.guest_order_view_jobs from public;
  else execute format('revoke all on public.guest_order_view_jobs from %I',pg_get_userbyid(a.grantee)); end if;
 end loop;
end; $acl_table$;

create function public.guest_view_service_020(p_request_id text) returns void
language plpgsql security invoker set search_path='' as $fn$
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception using errcode='42501',message='OUTBOX_PERMISSION_DENIED'; end if;
 if p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,80}$'
 or current_setting('transaction_isolation')<>'read committed' then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
end; $fn$;

create function public.guest_view_dto_020(j public.guest_order_view_jobs) returns jsonb
language sql security invoker set search_path='' as $fn$
 select jsonb_build_object('contractVersion',20,'id',j.id,'orderId',j.order_id,'state',j.state,
 'expiresAt',j.expires_at,'revision',j.revision::text,'leaseId',j.lease_id,'leaseUntil',j.lease_until,
 'leaseGeneration',j.lease_generation::text,'attemptCount',j.attempt_count,'attemptId',j.attempt_id,
 'firstAttemptAt',j.first_attempt_at,'nextAttemptAt',j.next_attempt_at,'providerKey',j.provider_key,
 'providerMessageId',j.provider_message_id,'purgedAt',j.purged_at);
$fn$;

create function public.guest_view_audit_020(j public.guest_order_view_jobs,p_action text,p_request_id text,p_actor uuid,p_before bigint) returns void
language sql security invoker set search_path='' as $fn$
 insert into public.admin_audit_logs(admin_id,action,resource,resource_id,request_id,metadata)
 values(p_actor,'guest_view.'||p_action,'guest_order_view_jobs',j.id::text,p_request_id,
 jsonb_build_object('contractVersion',20,'orderId',j.order_id,'state',j.state,'attemptCount',j.attempt_count,
 'beforeRevision',p_before::text,'afterRevision',j.revision::text,'leaseGeneration',j.lease_generation::text));
$fn$;

create function public.guest_view_guard_020() returns trigger
language plpgsql security invoker set search_path='' as $fn$
begin
 if tg_op in ('DELETE','TRUNCATE') then raise exception 'OUTBOX_EVIDENCE_IMMUTABLE'; end if;
 if new.id<>old.id or new.order_id<>old.order_id or new.created_at<>old.created_at or new.expires_at<>old.expires_at
 or new.source_request is distinct from old.source_request
 or new.template_version<>old.template_version or new.provider_key<>old.provider_key
 or new.revision<>old.revision+1 or new.attempt_count<old.attempt_count or new.lease_generation<old.lease_generation
 or (old.first_attempt_at is not null and new.first_attempt_at is distinct from old.first_attempt_at)
 or (old.grant_id is not null and new.grant_id is distinct from old.grant_id)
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
create trigger guest_view_guard_020 before update or delete on public.guest_order_view_jobs
 for each row execute function public.guest_view_guard_020();
create trigger guest_view_no_truncate_020 before truncate on public.guest_order_view_jobs
 for each statement execute function public.guest_view_guard_020();

create function public.guest_view_save_020(j public.guest_order_view_jobs,p_action text,p_request_id text,p_actor uuid default null)
returns public.guest_order_view_jobs language plpgsql security invoker set search_path='' as $fn$
declare before_revision bigint:=j.revision;
begin
 update public.guest_order_view_jobs q set state=j.state,updated_at=clock_timestamp(),revision=q.revision+1,
 ciphertext=j.ciphertext,nonce=j.nonce,auth_tag=j.auth_tag,key_id=j.key_id,encryption_version=j.encryption_version,
 request_digest=j.request_digest,token_hash=j.token_hash,prepared_xid=j.prepared_xid,grant_id=j.grant_id,
 lease_id=j.lease_id,lease_until=j.lease_until,lease_generation=j.lease_generation,attempt_count=j.attempt_count,
 attempt_id=j.attempt_id,attempt_xid=j.attempt_xid,attempt_generation=j.attempt_generation,attempt_lease_id=j.attempt_lease_id,
 first_attempt_at=j.first_attempt_at,last_attempt_at=j.last_attempt_at,next_attempt_at=j.next_attempt_at,
 provider_message_id=j.provider_message_id,accepted_at=j.accepted_at,purged_at=j.purged_at,result_kind=j.result_kind
 where q.id=j.id and q.revision=j.revision returning q.* into j;
 if not found then raise exception using errcode='40001',message='OUTBOX_STALE'; end if;
 perform public.guest_view_audit_020(j,p_action,p_request_id,p_actor,before_revision);
 return j;
end; $fn$;


create function public.guest_view_locked_020(p_id uuid,p_lease uuid,p_generation bigint)
returns public.guest_order_view_jobs language plpgsql security invoker set search_path='' as $fn$
declare j public.guest_order_view_jobs; target uuid;
begin
 if p_id is null or p_lease is null or p_generation is null or p_generation<1 then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 select order_id into target from public.guest_order_view_jobs where id=p_id;
 if not found then raise exception 'OUTBOX_UNAVAILABLE'; end if;
 perform 1 from public.orders where id=target for update;
 select * into j from public.guest_order_view_jobs where id=p_id for update;
 if j.lease_id is distinct from p_lease or j.lease_generation<>p_generation or j.lease_until<=clock_timestamp()
 then raise exception using errcode='40001',message='OUTBOX_STALE_LEASE'; end if;
 return j;
end; $fn$;


create function public.guest_view_purge_020(p_limit integer,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare candidate record;j public.guest_order_view_jobs;result jsonb:='[]'::jsonb;
begin
 perform public.guest_view_service_020(p_request_id);
 if p_limit is null or p_limit not between 1 and 50 then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 for candidate in select q.id,q.order_id from public.guest_order_view_jobs q join public.orders o on o.id=q.order_id
 where q.state not in ('accepted','expired','suppressed','abandoned') and (o.customer_id is not null or q.expires_at<=clock_timestamp()
 or exists(select 1 from public.guest_order_view_grants c where c.id=q.grant_id and c.revoked_at is not null)
 or exists(select 1 from public.guest_order_view_grants c where c.order_id=q.order_id and c.revocation_marker and c.created_at>=q.created_at)
 or (q.state<>'review' and q.first_attempt_at is not null and (q.attempt_count>=8 or q.first_attempt_at+interval '23 hours'<=clock_timestamp())
 and (q.lease_until is null or q.lease_until<=clock_timestamp())))
 order by q.expires_at,q.id limit p_limit for update of o skip locked loop
  select * into j from public.guest_order_view_jobs where id=candidate.id for update skip locked;
  if found then j:=public.guest_view_refresh_020(j,p_request_id);result:=result||jsonb_build_array(public.guest_view_dto_020(j)); end if;
 end loop;
 return jsonb_build_object('contractVersion',20,'processed',result);
end; $fn$;

create function public.guest_view_lease_020(p_lease uuid,p_limit integer,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs; result jsonb:='[]'::jsonb;stamp timestamptz:=clock_timestamp();
begin
 perform public.guest_view_service_020(p_request_id);
 if not coalesce((select dispatch_enabled from public.guest_order_view_control where singleton),false) then return jsonb_build_object('contractVersion',20,'jobs','[]'::jsonb); end if;
 if p_lease is null or p_limit is null or p_limit not between 1 and 10 then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 -- Overlapping retries of one acquisition must not allocate two disjoint batches.
 if not pg_try_advisory_xact_lock(hashtextextended('rf:guest-view020:lease:'||p_lease::text,0)) then
  raise exception using errcode='55P03',message='OUTBOX_LEASE_BUSY'; end if;
 -- Acquiring the same live batch after a lost response returns its existing leases.
 select coalesce(jsonb_agg(public.guest_view_dto_020(q) order by q.id),'[]') into result
 from public.guest_order_view_jobs q where q.lease_id=p_lease and q.lease_until>stamp;
 if jsonb_array_length(result)>0 then return jsonb_build_object('contractVersion',20,'jobs',result); end if;
 for j in select * from public.guest_order_view_jobs q where q.state in ('intent','prepared','registered','sending','retry')
 and q.expires_at>stamp and q.next_attempt_at<=stamp and (q.lease_until is null or q.lease_until<=stamp)
 and q.attempt_count<8 and (q.first_attempt_at is null or q.first_attempt_at+interval '23 hours'>stamp)
 order by q.next_attempt_at,q.id limit p_limit for update skip locked loop
  j.lease_id:=p_lease;j.lease_until:=clock_timestamp()+interval '120 seconds';j.lease_generation:=j.lease_generation+1;
  j:=public.guest_view_save_020(j,'leased',p_request_id);
  result:=result||jsonb_build_array(public.guest_view_dto_020(j));
 end loop;
 return jsonb_build_object('contractVersion',20,'jobs',result);
end; $fn$;

create function public.guest_view_prepare_020(p_id uuid,p_lease uuid,p_generation bigint,p_payload jsonb,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs; cipher bytea;iv bytea;tag bytea;
begin
 perform public.guest_view_service_020(p_request_id);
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
 j:=public.guest_view_locked_020(p_id,p_lease,p_generation);
 j:=public.guest_view_refresh_020(j,p_request_id);
 if j.state in ('expired','suppressed') then return public.guest_view_dto_020(j); end if;
 if j.state<>'intent' then
  if j.state='prepared' and (j.ciphertext,j.nonce,j.auth_tag,j.key_id,j.encryption_version,j.request_digest,j.token_hash)
   is not distinct from (cipher,iv,tag,p_payload->>'keyId',1::smallint,p_payload->>'requestDigest',p_payload->>'tokenHash')
  then return public.guest_view_dto_020(j); end if;
  raise exception 'OUTBOX_PROOF_IMMUTABLE';
 end if;
 j.state:='prepared';j.ciphertext:=cipher;j.nonce:=iv;j.auth_tag:=tag;j.key_id:=p_payload->>'keyId';j.encryption_version:=1;
 j.request_digest:=p_payload->>'requestDigest';j.token_hash:=p_payload->>'tokenHash';j.prepared_xid:=pg_current_xact_id();
 j:=public.guest_view_save_020(j,'prepared',p_request_id);
 return public.guest_view_dto_020(j);
end; $fn$;


create function public.guest_view_attempt_020(p_id uuid,p_lease uuid,p_generation bigint,p_attempt uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs;stamp timestamptz;slots interval[]:=array[interval '1 minute',interval '5 minutes',interval '30 minutes',interval '2 hours',interval '6 hours',interval '12 hours',interval '22 hours'];
begin
 perform public.guest_view_service_020(p_request_id);
 if not coalesce((select dispatch_enabled from public.guest_order_view_control where singleton),false) then raise exception 'OUTBOX_UNAVAILABLE'; end if;
 if p_attempt is null then raise exception 'OUTBOX_INVALID_REQUEST'; end if;
 j:=public.guest_view_locked_020(p_id,p_lease,p_generation);j:=public.guest_view_refresh_020(j,p_request_id);stamp:=clock_timestamp();
 if j.state in ('expired','suppressed') then return public.guest_view_dto_020(j); end if;
 if j.state='sending' and j.attempt_id=p_attempt and j.attempt_generation=j.lease_generation then
  return public.guest_view_dto_020(j)||jsonb_build_object('created',false); end if;
 if j.state not in ('registered','retry','sending') or (j.state='sending' and j.attempt_generation=j.lease_generation)
 then raise exception 'OUTBOX_NOT_DISPATCHABLE'; end if;
 if j.next_attempt_at>stamp then raise exception 'OUTBOX_RETRY_NOT_DUE'; end if;
 if j.attempt_count>=8 or (j.first_attempt_at is not null and j.first_attempt_at+interval '23 hours'<=stamp+interval '10 seconds')
 or j.expires_at<=stamp+interval '10 seconds' then
  j.state:='review';j.lease_id:=null;j.lease_until:=null;j:=public.guest_view_save_020(j,'review',p_request_id);
  return public.guest_view_dto_020(j);
 end if;
 j.attempt_count:=j.attempt_count+1;j.first_attempt_at:=coalesce(j.first_attempt_at,stamp);j.last_attempt_at:=stamp;
 j.attempt_id:=p_attempt;j.attempt_xid:=pg_current_xact_id();j.attempt_generation:=j.lease_generation;j.attempt_lease_id:=p_lease;j.state:='sending';j.result_kind:=null;
 j.next_attempt_at:=case when j.attempt_count=8 then j.first_attempt_at+interval '23 hours' else j.first_attempt_at+slots[j.attempt_count] end;
 j:=public.guest_view_save_020(j,'attempt',p_request_id);
 return public.guest_view_dto_020(j)||jsonb_build_object('created',true);
end; $fn$;

create function public.guest_view_snapshot_020(p_id uuid,p_lease uuid,p_generation bigint,p_attempt uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs;result jsonb;stamp timestamptz;
begin
 perform public.guest_view_service_020(p_request_id);
 j:=public.guest_view_locked_020(p_id,p_lease,p_generation);j:=public.guest_view_refresh_020(j,p_request_id);stamp:=clock_timestamp();
 result:=public.guest_view_dto_020(j);
 if j.state in ('intent','expired','suppressed','accepted','abandoned','review') then return result; end if;
 if j.prepared_xid=pg_current_xact_id() or pg_xact_status(j.prepared_xid) is distinct from 'committed' then raise exception 'OUTBOX_PREPARATION_NOT_COMMITTED'; end if;
 if p_attempt is not null then
  if not coalesce((select dispatch_enabled from public.guest_order_view_control where singleton),false) then raise exception 'OUTBOX_UNAVAILABLE'; end if;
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

create function public.guest_view_result_020(p_id uuid,p_lease uuid,p_generation bigint,p_attempt uuid,
 p_result text,p_provider_id uuid,p_retry_after integer,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs; stamp timestamptz;
begin
 perform public.guest_view_service_020(p_request_id);
 if p_attempt is null or p_result is null or p_result not in ('accepted','uncertain','permanent')
 or p_retry_after is null or p_retry_after not between 0 and 82800 or (p_result='accepted')<>(p_provider_id is not null)
 then raise exception 'OUTBOX_INVALID_RESULT'; end if;
 -- Exact acknowledged result replay is read-only; it cannot create a new attempt.
 select * into j from public.guest_order_view_jobs where id=p_id;
 if found and j.attempt_id=p_attempt and j.attempt_generation=p_generation and j.lease_generation=p_generation
 and j.attempt_lease_id=p_lease and j.result_kind=p_result
 and j.provider_message_id is not distinct from p_provider_id then return public.guest_view_dto_020(j); end if;
 j:=public.guest_view_locked_020(p_id,p_lease,p_generation);j:=public.guest_view_refresh_020(j,p_request_id);stamp:=clock_timestamp();
 if j.state in ('expired','suppressed') then return public.guest_view_dto_020(j); end if;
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
 j:=public.guest_view_save_020(j,'result',p_request_id);
 return public.guest_view_dto_020(j);
end; $fn$;

create function public.guest_view_recover_020(p_id uuid,p_actor uuid,p_revision bigint,p_action text,p_provider_id uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs;target uuid;stamp timestamptz;
begin
 perform public.guest_view_service_020(p_request_id);
 if p_actor is null or p_id is null or p_revision is null or p_revision<0 or p_action is null
 or p_action not in ('inspect','resume','confirm_accepted','abandon') or (p_action='confirm_accepted')<>(p_provider_id is not null)
 then raise exception 'OUTBOX_INVALID_RECOVERY'; end if;
 perform 1 from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles pr on pr.id=ur.user_id
 join public.role_permissions rp on rp.role_id=r.id join public.permissions pe on pe.id=rp.permission_id
 where ur.user_id=p_actor and ur.active and r.active and r.key='admin' and pr.status='Active' and pe.key='*'
 for share of ur,r,pr,rp,pe;
 if not found then raise exception using errcode='42501',message='OUTBOX_PERMISSION_DENIED'; end if;
 select order_id into target from public.guest_order_view_jobs where id=p_id;
 if not found then raise exception 'OUTBOX_UNAVAILABLE'; end if;
 perform 1 from public.orders where id=target for update;
 select * into j from public.guest_order_view_jobs where id=p_id for update;
 if j.revision<>p_revision then raise exception using errcode='40001',message='OUTBOX_STALE'; end if;
 if p_action='inspect' then return public.guest_view_dto_020(j); end if;
 stamp:=clock_timestamp();
 if j.lease_until>stamp then raise exception 'OUTBOX_LEASE_ACTIVE'; end if;
 j:=public.guest_view_refresh_020(j,p_request_id);
 if p_action='resume' then
  if j.state<>'review' or j.ciphertext is null or j.grant_id is null or j.expires_at<=stamp+interval '10 seconds'
  or j.attempt_count>=8 or (j.first_attempt_at is not null and j.first_attempt_at+interval '23 hours'<=stamp+interval '10 seconds')
  then raise exception 'OUTBOX_RECOVERY_NOT_ALLOWED'; end if;
  j.state:='retry';j.next_attempt_at:=greatest(j.next_attempt_at,stamp);
 elsif p_action='confirm_accepted' then
  if j.attempt_count=0 or j.grant_id is null or (j.provider_message_id is not null and j.provider_message_id<>p_provider_id)
  then raise exception 'OUTBOX_RECOVERY_NOT_ALLOWED'; end if;
  if j.state='accepted' then return public.guest_view_dto_020(j); end if;
  if j.state not in ('expired','suppressed','abandoned') then j.state:='accepted'; end if;
  j.provider_message_id:=p_provider_id;j.accepted_at:=stamp;j.result_kind:='reconciled';
  j.ciphertext:=null;j.nonce:=null;j.auth_tag:=null;j.purged_at:=coalesce(j.purged_at,stamp);
 else
  if j.state in ('accepted','expired','suppressed','abandoned') then return public.guest_view_dto_020(j); end if;
  j.state:='abandoned';j.result_kind:='abandoned';j.ciphertext:=null;j.nonce:=null;j.auth_tag:=null;j.purged_at:=stamp;
 end if;
 j.lease_id:=null;j.lease_until:=null;j.lease_generation:=j.lease_generation+1;
 j:=public.guest_view_save_020(j,'recovery_'||p_action,p_request_id,p_actor);
 return public.guest_view_dto_020(j);
end; $fn$;


-- All credential-bearing calls remain backend-only. Browser roles receive no grants.
create function public.guest_view_refresh_020(j public.guest_order_view_jobs,p_request_id text)
returns public.guest_order_view_jobs language plpgsql security invoker set search_path='' as $fn$
declare g public.guest_order_view_grants;stamp timestamptz:=clock_timestamp();target_state text;
begin
 if j.state in ('accepted','expired','suppressed','abandoned') then return j; end if;
 if exists(select 1 from public.orders where id=j.order_id and customer_id is not null) then target_state:='suppressed'; end if;
 if exists(select 1 from public.guest_order_view_grants where order_id=j.order_id and revocation_marker and created_at>=j.created_at) then target_state:='suppressed'; end if;
 if j.grant_id is not null then
  select * into g from public.guest_order_view_grants where id=j.grant_id and order_id=j.order_id for update;
  if not found or g.token_hash<>j.token_hash or g.expires_at<>j.expires_at then raise exception 'OUTBOX_GRANT_DRIFT'; end if;
  if g.revoked_at is not null then target_state:='suppressed'; end if;
 end if;
 if j.expires_at<=stamp then target_state:='expired'; end if;
 if target_state is not null then
  j.state:=target_state;j.ciphertext:=null;j.nonce:=null;j.auth_tag:=null;j.purged_at:=stamp;j.lease_id:=null;j.lease_until:=null;
  return public.guest_view_save_020(j,'purged',p_request_id);
 end if;
 if j.first_attempt_at is not null and (j.first_attempt_at+interval '23 hours'<=stamp or j.attempt_count>=8)
 and (j.lease_until is null or j.lease_until<=stamp) and j.state<>'review' then
  j.state:='review';j.lease_id:=null;j.lease_until:=null;return public.guest_view_save_020(j,'review',p_request_id);
 end if;
 return j;
end; $fn$;

create function public.guest_view_enqueue_020(p_order uuid,p_source uuid,p_request_id text) returns uuid
language plpgsql security invoker set search_path='' as $fn$
declare j public.guest_order_view_jobs;event_id uuid:=gen_random_uuid();
begin
 -- Caller owns the order lock. Initial uniqueness and recovery-source uniqueness are independent.
 insert into public.guest_order_view_jobs(id,order_id,source_request,expires_at,provider_key)
 values(event_id,p_order,p_source,clock_timestamp()+interval '7 days','order-view/'||event_id::text||'/v2') returning * into j;
 perform public.guest_view_audit_020(j,'intent',p_request_id,null,null);return j.id;
end; $fn$;
create unique index guest_order_view_initial_020 on public.guest_order_view_jobs(order_id) where source_request is null;

create function public.guest_view_intent_020() returns trigger
language plpgsql security invoker set search_path='' as $fn$
declare legacy public.guest_order_confirmations;
begin
 if not coalesce((select routing_enabled from public.guest_order_view_control where singleton),false) then return new; end if;
 -- Eligibility is exactly the original 017 intent, never inferred from client data.
 select * into legacy from public.guest_order_confirmations where order_id=new.id for update;
 if not found then return new; end if;
 if legacy.state<>'intent' or legacy.prepared_xid is not null or legacy.claim_id is not null or legacy.lease_id is not null or legacy.attempt_count<>0
 then raise exception 'RF_VIEW020_ROUTING_CONFLICT'; end if;
 perform public.guest_view_enqueue_020(new.id,null,'view_intent_'||new.id::text);
 legacy.state:='suppressed';legacy.purged_at:=clock_timestamp();
 perform public.guest_confirmation_save_017(legacy,'routed_view_020','view_route_'||new.id::text);
 return new;
end; $fn$;
-- Same-event triggers are ordered by name: legacy intent first, routing second.
create trigger zz_guest_order_view_intent_020 after insert on public.orders for each row execute function public.guest_view_intent_020();

create function public.guest_view_register_020(p_id uuid,p_lease uuid,p_generation bigint,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs;g public.guest_order_view_grants;n bigint;
begin
 perform public.guest_view_service_020(p_request_id);
 j:=public.guest_view_locked_020(p_id,p_lease,p_generation);j:=public.guest_view_refresh_020(j,p_request_id);
 if j.state in ('expired','suppressed','registered') then return public.guest_view_dto_020(j); end if;
 if j.state<>'prepared' then raise exception 'OUTBOX_NOT_PREPARED'; end if;
 if j.prepared_xid=pg_current_xact_id() or pg_xact_status(j.prepared_xid) is distinct from 'committed' then raise exception 'OUTBOX_PREPARATION_NOT_COMMITTED'; end if;
 select coalesce(max(generation),0)+1 into n from public.guest_order_view_grants where order_id=j.order_id;
 insert into public.guest_order_view_grants(order_id,generation,token_hash,created_at,expires_at)
 values(j.order_id,n,j.token_hash,j.created_at,j.expires_at) returning * into g;
 j.grant_id:=g.id;j.state:='registered';j:=public.guest_view_save_020(j,'registered',p_request_id);
 return public.guest_view_dto_020(j);
end; $fn$;

-- Public DTO deliberately excludes all contact/address/notes, identities and payment evidence.
create function public.guest_view_detail_020(p_order uuid) returns jsonb
language plpgsql security invoker set search_path='' as $fn$
declare result jsonb;
begin
 if (select count(*) from public.order_items where order_id=p_order)>100
 or (select count(*) from public.order_item_components where order_id=p_order)>10000 then raise exception 'VIEW_UNAVAILABLE'; end if;
 select jsonb_build_object('orderNumber',o.order_number,'createdAt',o.created_at,'status',o.status,'paymentStatus',o.payment_status,
 'paymentMethod',o.payment_method,'subtotal',o.subtotal,'discount',o.discount,'shippingFee',o.shipping_fee,'total',o.total,'currency',o.currency,
 'courier',nullif(btrim(o.courier_name),''),'trackingNumber',nullif(btrim(o.tracking_number),''),
 'items',coalesce((select jsonb_agg(jsonb_build_object('name',i.product_name,'size',i.size,'quantity',i.quantity,'unitPrice',i.unit_price,'lineTotal',i.line_total,
 'components',coalesce((select jsonb_agg(jsonb_build_object('name',c.tester_name,'size',c.size,'quantityPerPack',c.quantity_per_pack,
 'totalPhysicalQuantity',c.total_physical_quantity) order by c.position,c.id) from public.order_item_components c where c.order_id=o.id and c.order_item_id=i.id),'[]'::jsonb))
 order by i.position nulls last,i.id) from public.order_items i where i.order_id=o.id),'[]'::jsonb)) into result from public.orders o where o.id=p_order;
 if result is null then raise exception 'VIEW_UNAVAILABLE'; end if;return result;
end; $fn$;
create function public.guest_view_email_order_020(p_id uuid,p_lease uuid,p_generation bigint,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare j public.guest_order_view_jobs;o public.orders;
begin
 perform public.guest_view_service_020(p_request_id);j:=public.guest_view_locked_020(p_id,p_lease,p_generation);
 select * into o from public.orders where id=j.order_id;
 if o.customer_id is not null then raise exception 'VIEW_UNAVAILABLE'; end if;
 return jsonb_build_object('id',o.id,'customer_email',o.customer_email,'view',public.guest_view_detail_020(o.id));
end; $fn$;

create function public.guest_view_access_020(p_hash text,p_grant uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare g public.guest_order_view_grants;target uuid;stamp timestamptz;
begin
 perform public.guest_view_service_020(p_request_id);
 if not coalesce((select access_enabled from public.guest_order_view_control where singleton),false) then raise exception 'VIEW_UNAVAILABLE'; end if;
 if (p_hash is null)=(p_grant is null) or (p_hash is not null and p_hash !~ '^[0-9a-f]{64}$') then raise exception 'VIEW_UNAVAILABLE'; end if;
 select order_id into target from public.guest_order_view_grants where (p_hash is not null and token_hash=p_hash) or (p_grant is not null and id=p_grant);
 if not found then raise exception 'VIEW_UNAVAILABLE'; end if;
 -- Same order-first lock order as claiming, issuance and delivery. No ownership writes.
 perform 1 from public.orders where id=target and customer_id is null for update;
 if not found then raise exception 'VIEW_UNAVAILABLE'; end if;
 select * into g from public.guest_order_view_grants where order_id=target and ((p_hash is not null and token_hash=p_hash) or (p_grant is not null and id=p_grant)) for update;
 stamp:=clock_timestamp();
 if not found or g.revoked_at is not null or g.expires_at<=stamp or exists(select 1 from public.guest_order_view_grants where order_id=target and generation>g.generation and activated_at is not null)
 then raise exception 'VIEW_UNAVAILABLE'; end if;
 if p_hash is not null and g.activated_at is null then
  update public.guest_order_view_grants set activated_at=stamp where id=g.id;
  update public.guest_order_view_grants set revoked_at=stamp where order_id=target and generation<g.generation and revoked_at is null;
  insert into public.admin_audit_logs(admin_id,action,resource,resource_id,request_id,metadata)
  values(null,'guest_view.activated','guest_order_view_grants',g.id::text,p_request_id,jsonb_build_object('orderId',target,'generation',g.generation));
 elsif p_grant is not null and g.activated_at is null then raise exception 'VIEW_UNAVAILABLE'; end if;
 return jsonb_build_object('grantId',g.id,'expiresAt',g.expires_at,'order',public.guest_view_detail_020(target));
end; $fn$;

create function public.guest_view_request_020(p_id uuid,p_ip text,p_signal text,p_digest text,p_payload jsonb,p_request_id text) returns void
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare stamp timestamptz:=clock_timestamp();
begin
 perform public.guest_view_service_020(p_request_id);
 if not coalesce((select recovery_enabled and access_enabled from public.guest_order_view_control where singleton),false) then return; end if;
 if p_id is null or p_ip is null or p_ip !~ '^[0-9a-f]{64}$' or p_signal is null or p_signal !~ '^[0-9a-f]{64}$'
 or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or jsonb_typeof(p_payload) is distinct from 'object'
 or octet_length(p_payload::text)>4096 or (select count(*) from jsonb_object_keys(p_payload))<>5
 or exists(select 1 from jsonb_object_keys(p_payload) k where k not in ('ciphertext','nonce','authTag','keyId','encryptionVersion'))
 or exists(select 1 from jsonb_each(p_payload) e where e.key<>'encryptionVersion' and jsonb_typeof(e.value)<>'string')
 or p_payload->'encryptionVersion' is distinct from '1'::jsonb or coalesce(p_payload->>'keyId','') !~ '^[A-Za-z0-9_-]{1,64}$'
 then raise exception 'VIEW_UNAVAILABLE'; end if;
 begin
  if octet_length(decode(p_payload->>'ciphertext','base64')) not between 32 and 3000
  or octet_length(decode(p_payload->>'nonce','base64'))<>12 or octet_length(decode(p_payload->>'authTag','base64'))<>16
  then raise exception 'VIEW_UNAVAILABLE'; end if;
 exception when others then raise exception 'VIEW_UNAVAILABLE'; end;
 perform pg_advisory_xact_lock(hashtextextended('rf:view020:ip:'||p_ip,0));
 perform pg_advisory_xact_lock(hashtextextended('rf:view020:signal:'||p_signal,0));
 -- Count every admitted attempt, including nonexistent pairs. Limits never disclose matching.
 if exists(select 1 from public.guest_order_view_recovery where id=p_id)
 or (select count(*) from public.guest_order_view_recovery where ip_hash=p_ip and created_at>stamp-interval '1 hour')>=10
 or (select count(*) from public.guest_order_view_recovery where signal_hash=p_signal and created_at>stamp-interval '1 hour')>=3
 or exists(select 1 from public.guest_order_view_recovery where signal_hash=p_signal and created_at>stamp-interval '5 minutes') then return; end if;
 insert into public.guest_order_view_recovery(id,ip_hash,signal_hash,request_digest,payload) values(p_id,p_ip,p_signal,p_digest,p_payload);
end; $fn$;
create function public.guest_view_intakes_020(p_lease uuid,p_request_id text) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare r public.guest_order_view_recovery;result jsonb:='[]';stamp timestamptz:=clock_timestamp();
begin
 perform public.guest_view_service_020(p_request_id);
 -- Retain only non-secret admission metadata for one day. Expired ciphertext is purged, bounded per cycle.
 update public.guest_order_view_recovery set payload=null,resolved_at=stamp,lease_id=null,lease_until=null
 where id in (select id from public.guest_order_view_recovery where resolved_at is null and created_at<=stamp-interval '1 day' order by created_at limit 50 for update skip locked);
 delete from public.guest_order_view_recovery where id in (select id from public.guest_order_view_recovery where resolved_at is not null and created_at<stamp-interval '2 days' limit 50 for update skip locked)
 and not exists(select 1 from public.guest_order_view_jobs where source_request=guest_order_view_recovery.id);
 if not coalesce((select dispatch_enabled and recovery_enabled from public.guest_order_view_control where singleton),false) then return result; end if;
 if p_lease is null then raise exception 'VIEW_UNAVAILABLE'; end if;
 for r in select * from public.guest_order_view_recovery where resolved_at is null and created_at>stamp-interval '1 day'
 and (lease_until is null or lease_until<=stamp) order by created_at,id limit 10 for update skip locked loop
  update public.guest_order_view_recovery set lease_id=p_lease,lease_until=stamp+interval '120 seconds',lease_generation=lease_generation+1 where id=r.id returning * into r;
  result:=result||jsonb_build_array(jsonb_build_object('id',r.id,'payload',r.payload,'digest',r.request_digest,'lease',r.lease_id,'generation',r.lease_generation::text));
 end loop;return result;
end; $fn$;
create function public.guest_view_resolve_020(p_id uuid,p_lease uuid,p_generation bigint,p_order_number text,p_email text,p_request_id text) returns void
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
declare r public.guest_order_view_recovery;target uuid;
begin
 perform public.guest_view_service_020(p_request_id);
 if not coalesce((select dispatch_enabled and recovery_enabled from public.guest_order_view_control where singleton),false) then return; end if;
 if p_id is null or p_lease is null or p_generation is null or p_generation<1 then raise exception 'OUTBOX_STALE_LEASE'; end if;
 -- Lock the prospective order before intake/job rows. Exact saved checkout email is required,
 -- but matching only authorizes sending proof to that mailbox, never reading an order.
 select id into target from public.orders where order_number=p_order_number and lower(btrim(customer_email))=p_email
 and customer_id is null and checkout_version in (1,2) and created_at<=clock_timestamp() and created_at>clock_timestamp()-interval '180 days' for update;
 select * into r from public.guest_order_view_recovery where id=p_id for update;
 if not found or r.resolved_at is not null then return; end if;
 if r.lease_id is distinct from p_lease or r.lease_generation<>p_generation or r.lease_until is null or r.lease_until<=clock_timestamp() then raise exception 'OUTBOX_STALE_LEASE'; end if;
 if target is not null and r.created_at>clock_timestamp()-interval '1 day'
 and not exists(select 1 from public.guest_order_view_grants where order_id=target and revocation_marker and created_at>=r.created_at) then perform public.guest_view_enqueue_020(target,r.id,p_request_id); end if;
 update public.guest_order_view_recovery set payload=null,resolved_at=clock_timestamp(),lease_id=null,lease_until=null where id=r.id;
end; $fn$;
create function public.guest_view_revoke_020(p_order uuid,p_actor uuid,p_request_id text) returns void
language plpgsql security definer set search_path='' set lock_timeout='5s' as $fn$
begin
 perform public.guest_view_service_020(p_request_id);
 perform 1 from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles pr on pr.id=ur.user_id
 join public.role_permissions rp on rp.role_id=r.id join public.permissions pe on pe.id=rp.permission_id
 where ur.user_id=p_actor and ur.active and r.active and r.key='admin' and pr.status='Active' and pe.key='*' for share of ur,r,pr,rp,pe;
 if not found then raise exception using errcode='42501',message='OUTBOX_PERMISSION_DENIED'; end if;
 perform 1 from public.orders where id=p_order for update;
 if not found then raise exception 'VIEW_UNAVAILABLE'; end if;
 update public.guest_order_view_grants set revoked_at=clock_timestamp() where order_id=p_order and revoked_at is null;
 -- A tombstone fences even unprepared jobs; future explicit recovery may issue a new generation.
 insert into public.guest_order_view_grants(order_id,generation,token_hash,expires_at,revoked_at,revocation_marker)
 select p_order,coalesce(max(generation),0)+1,encode(sha256(convert_to(gen_random_uuid()::text||gen_random_uuid()::text,'UTF8')),'hex'),clock_timestamp(),clock_timestamp(),true
 from public.guest_order_view_grants where order_id=p_order;
 insert into public.admin_audit_logs(admin_id,action,resource,resource_id,request_id,metadata)
 values(p_actor,'guest_view.revoked','orders',p_order::text,p_request_id,'{}');
end; $fn$;

-- Strip inherited/default grants, including custom roles, on every new object.
do $acl$
declare r record;a record;
begin
 for r in select oid,relowner,relacl from pg_class where relnamespace='public'::regnamespace and relname in
 ('guest_order_view_control','guest_order_view_grants','guest_order_view_jobs','guest_order_view_recovery') loop
  execute format('alter table %s enable row level security',r.oid::regclass);
  for a in select distinct grantee from aclexplode(coalesce(r.relacl,acldefault('r',r.relowner))) where grantee<>'postgres'::regrole loop
   if a.grantee=0 then execute format('revoke all on table %s from public',r.oid::regclass);
   else execute format('revoke all on table %s from %I',r.oid::regclass,pg_get_userbyid(a.grantee)); end if;
  end loop;
 end loop;
 for r in select oid,proname,proowner,proacl,prosecdef from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_view_%_020' loop
  for a in select distinct grantee from aclexplode(coalesce(r.proacl,acldefault('f',r.proowner))) where grantee<>'postgres'::regrole loop
   if a.grantee=0 then execute format('revoke all on function %s from public',r.oid::regprocedure);
   else execute format('revoke all on function %s from %I',r.oid::regprocedure,pg_get_userbyid(a.grantee)); end if;
  end loop;
  if r.prosecdef then execute format('grant execute on function %s to service_role',r.oid::regprocedure); end if;
 end loop;
end; $acl$;
commit;
