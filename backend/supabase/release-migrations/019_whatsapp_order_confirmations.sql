-- PROPOSED, unapplied Release 019. No backfill; no changes to installed RPC bodies.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
set local search_path=pg_catalog;
do $pre$
begin
 if current_user<>'postgres' or current_setting('server_version_num')::int not between 170000 and 179999 then raise exception 'WA019_PG17_POSTGRES_REQUIRED'; end if;
 if to_regclass('public.whatsapp_notifications') is not null or to_regnamespace('whatsapp_private') is not null
 or exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname like 'whatsapp_%_019') then raise exception 'WA019_ALREADY_EXISTS'; end if;
 if to_regprocedure('public.create_order_transaction_v2(jsonb,uuid)') is null
 or to_regclass('public.guest_order_confirmations') is null then raise exception 'WA019_PREREQUISITE'; end if;
end $pre$;

create table public.whatsapp_checkout_consents (
 order_id uuid primary key references public.orders(id) on delete restrict,
 consent boolean not null, version integer not null default 1 check(version=1),
 recorded_at timestamptz not null default clock_timestamp()
);
create table public.whatsapp_control (
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 revision bigint not null default 0 check(revision>=0)
);
insert into public.whatsapp_control(singleton) values(true);
create table public.whatsapp_notifications (
 id uuid primary key default gen_random_uuid(), order_id uuid unique references public.orders(id) on delete restrict,
 kind text not null default 'order_confirmation' check(kind in ('order_confirmation','test')),
 snapshot jsonb not null, text_body text check(length(text_body) between 1 and 4000), recipient text check(recipient ~ '^[1-9][0-9]{7,14}$'),
 state text not null default 'pending' check(state in ('pending','sending','sent','delivered','failed','uncertain')),
 attempt_id uuid, attempt_count integer not null default 0 check(attempt_count between 0 and 4),
 lease_until timestamptz, send_started_at timestamptz, provider_id text, provider_jid text,
 failure_code text check(failure_code in ('GATEWAY_OFFLINE','RECIPIENT_UNAVAILABLE','INVALID_SNAPSHOT','PRE_SEND_FAILURE','SEND_UNCERTAIN','WORKER_INTERRUPTED')),
 retry_eligible boolean not null default false, next_attempt_at timestamptz not null default clock_timestamp(),
 revision bigint not null default 0 check(revision>=0), created_at timestamptz not null default clock_timestamp(),
 sent_at timestamptz, delivered_at timestamptz,
 check((kind='test')=(order_id is null)),
 check(state not in ('sent','delivered') or (provider_id is not null and provider_jid is not null and sent_at is not null)),
 check(state<>'delivered' or delivered_at is not null),
 check(not retry_eligible or (state='failed' and send_started_at is null and attempt_count<4))
);
create index whatsapp_due_019 on public.whatsapp_notifications(next_attempt_at,id) where state='pending';
create index whatsapp_history_019 on public.whatsapp_notifications(created_at desc,id desc);
create unique index whatsapp_provider_019 on public.whatsapp_notifications(provider_id,provider_jid) where provider_id is not null;

-- This schema is NOT exposed through PostgREST. Encrypted credentials/Signal keys
-- are accessed only by a separately provisioned gateway DB login (see runbook).
create schema whatsapp_private authorization postgres;
revoke all on schema whatsapp_private from public,anon,authenticated,service_role;
create table whatsapp_private.auth_state (name text primary key, envelope jsonb not null);
alter table whatsapp_private.auth_state enable row level security;

create function public.whatsapp_service_019() returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise insufficient_privilege using message='WA019_SERVICE_ONLY'; end if;
end $$;
create function public.whatsapp_owner_019(p_actor uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 perform 1 from public.user_roles ur join public.roles r on r.id=ur.role_id join public.profiles pr on pr.id=ur.user_id
 join public.role_permissions rp on rp.role_id=r.id join public.permissions pe on pe.id=rp.permission_id
 where ur.user_id=p_actor and ur.active and r.active and r.key='admin' and pr.status='Active' and pe.key='*'
 for share of ur,r,pr,rp,pe;
 if not found then raise insufficient_privilege using message='WA019_PERMISSION_DENIED'; end if;
end $$;
create function public.whatsapp_audit_019(p_id uuid,p_action text,p_actor uuid,p_request text,p_metadata jsonb) returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_request is null or p_request !~ '^[A-Za-z0-9_-]{8,80}$' then raise exception 'WA019_INVALID_REQUEST'; end if;
 insert into public.admin_audit_logs(admin_id,action,resource,resource_id,request_id,metadata)
 values(p_actor,'whatsapp.'||p_action,'whatsapp_notifications',p_id,p_request,p_metadata);
end $$;

-- The unchanged checkout runs first, in this SAME transaction. Its canonical
-- normalization, quote/token retirement, inventory and payment rules still own commerce.
create function public.whatsapp_checkout_019(p_version integer,p_request jsonb,p_customer_id uuid,p_request_id text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='5s' as $$
declare r jsonb; oid uuid; saved boolean; consent boolean; snap jsonb; nid uuid;
begin
 perform public.whatsapp_service_019();
 if p_version is null or p_version not in (1,2) or jsonb_typeof(p_request->'whatsappConsent') is distinct from 'boolean' then raise exception 'WA019_INVALID_REQUEST'; end if;
 consent:=(p_request->>'whatsappConsent')::boolean;
 if p_version=2 then r:=public.create_order_transaction_v2(p_request-'whatsappConsent',p_customer_id);
 else r:=public.create_order_transaction_v1_checked('checkout:'||(p_request->>'idempotencyKey'),p_request->'items',p_request->'contact',p_request->'shipping',p_request->>'paymentMethod',nullif(p_request->>'couponCode',''),null,p_customer_id,p_request->>'quoteFingerprint'); end if;
 if r->>'outcome'='retired' then return r; end if;
 oid:=(r->>'id')::uuid;
 perform 1 from public.orders where id=oid for update;
 if not found then raise exception 'WA019_INVALID_RECEIPT'; end if;
 select c.consent into saved from public.whatsapp_checkout_consents c where c.order_id=oid;
 if found then
  if saved is distinct from consent then raise exception 'V2_IDEMPOTENCY_CONFLICT'; end if;
  return r;
 end if;
 -- Old attempts never opted in. They may be replayed, never backfilled.
 if (r->>'idempotent')::boolean then
  if consent then raise exception 'V2_IDEMPOTENCY_CONFLICT'; end if;
  return r;
 end if;
 insert into public.whatsapp_checkout_consents(order_id,consent) values(oid,consent);
 if consent then
  select jsonb_build_object('order',jsonb_build_object('id',o.id,'order_number',o.order_number,'created_at',o.created_at,
   'customer_name',o.customer_name,'customer_phone',o.customer_phone,'total',o.total,'currency',o.currency,'payment_method',o.payment_method,
   'shipping_address',o.shipping_address,'shipping_city',o.shipping_city,'shipping_province',o.shipping_province),
   'items',(select coalesce(jsonb_agg(jsonb_build_object('product_name',i.product_name,'size',i.size,'quantity',i.quantity,
    'components',(select coalesce(jsonb_agg(jsonb_build_object('tester_name',c.tester_name,'size',c.size,'quantity',c.total_physical_quantity) order by c.position),'[]'::jsonb)
     from public.order_item_components c where c.order_item_id=i.id)) order by i.position nulls last,i.id),'[]'::jsonb) from public.order_items i where i.order_id=o.id))
   into snap from public.orders o where o.id=oid;
  insert into public.whatsapp_notifications(order_id,snapshot) values(oid,snap) returning id into nid;
  perform public.whatsapp_audit_019(nid,'recorded',null,p_request_id,jsonb_build_object('orderId',oid,'consentVersion',1));
 end if;
 return r;
end $$;

create function public.whatsapp_worker_019(p_action text,p_id uuid,p_attempt uuid,p_payload jsonb,p_request_id text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='5s' as $$
declare j public.whatsapp_notifications; enabled boolean; stamp timestamptz:=clock_timestamp();
begin
 perform public.whatsapp_service_019();
 if p_action='claim' then
  if p_attempt is null then raise exception 'WA019_INVALID_ATTEMPT'; end if;
  -- A recovered sending lease is NEVER a resend authorization, even when paused.
  for j in select * from public.whatsapp_notifications where state='sending' and lease_until<=stamp for update skip locked limit 20 loop
   update public.whatsapp_notifications set state='uncertain',retry_eligible=false,failure_code='WORKER_INTERRUPTED',revision=revision+1 where id=j.id;
   perform public.whatsapp_audit_019(j.id,'uncertain',null,p_request_id,jsonb_build_object('attempt',j.attempt_count));
  end loop;
  select c.enabled into enabled from public.whatsapp_control c where singleton;
  select * into j from public.whatsapp_notifications where state='pending' and next_attempt_at<=stamp
   and (enabled or kind='test') order by next_attempt_at,id for update skip locked limit 1;
  if not found then return null; end if;
  update public.whatsapp_notifications set state='sending',attempt_id=p_attempt,attempt_count=attempt_count+1,
   lease_until=stamp+interval '120 seconds',send_started_at=null,retry_eligible=false,failure_code=null,revision=revision+1 where id=j.id returning * into j;
  perform public.whatsapp_audit_019(j.id,'sending',null,p_request_id,jsonb_build_object('attempt',j.attempt_count));
  return to_jsonb(j);
 end if;
 if p_action='receipt' and p_id is null then
  select * into j from public.whatsapp_notifications where provider_id=p_payload->>'id' and provider_jid=p_payload->>'jid' for update;
  if not found then return null; end if;
 else select * into j from public.whatsapp_notifications where id=p_id for update; end if;
 if not found then raise exception 'WA019_UNAVAILABLE'; end if;
 if p_action='receipt' then
  if p_payload->>'id'=j.provider_id and p_payload->>'jid'=j.provider_jid and p_payload->>'fromMe'='true'
   and p_payload->>'evidence' in ('delivery','read') and j.state in ('sending','uncertain','sent','delivered') then
   if j.state<>'delivered' then
    update public.whatsapp_notifications set state='delivered',sent_at=coalesce(sent_at,stamp),delivered_at=stamp,
     retry_eligible=false,failure_code=null,revision=revision+1 where id=j.id returning * into j;
    perform public.whatsapp_audit_019(j.id,'delivered',null,p_request_id,jsonb_build_object('evidence',p_payload->>'evidence'));
   end if;
  end if;
  return jsonb_build_object('state',j.state);
 end if;
 if j.attempt_id is distinct from p_attempt or j.state<>'sending' or j.lease_until<=stamp then raise exception 'WA019_STALE_ATTEMPT'; end if;
 if p_action='prepare' then
  if j.text_body is null then
   update public.whatsapp_notifications set text_body=p_payload->>'text',recipient=p_payload->>'recipient' where id=j.id returning * into j;
  elsif j.text_body is distinct from p_payload->>'text' or j.recipient is distinct from p_payload->>'recipient' then raise exception 'WA019_CONTENT_IMMUTABLE'; end if;
 elsif p_action='begin' then
  if j.send_started_at is not null or j.text_body is null or length(p_payload->>'id') not between 8 and 100
   or p_payload->>'id' is null or p_payload->>'jid' is distinct from j.recipient||'@s.whatsapp.net' then raise exception 'WA019_INVALID_SEND'; end if;
  -- Persist provider identity BEFORE the single transport call, enabling receipt
  -- reconciliation after a lost send response. Provider ID is NOT idempotency.
  update public.whatsapp_notifications set send_started_at=stamp,provider_id=p_payload->>'id',provider_jid=p_payload->>'jid',revision=revision+1 where id=j.id returning * into j;
  perform public.whatsapp_audit_019(j.id,'send_authorized',null,p_request_id,jsonb_build_object('attempt',j.attempt_count));
 elsif p_action='result' then
  if p_payload->>'state'='sent' and j.send_started_at is not null then
   update public.whatsapp_notifications set state='sent',sent_at=stamp,failure_code=null,revision=revision+1 where id=j.id returning * into j;
  elsif p_payload->>'state'='failed' and j.send_started_at is null and p_payload->>'code' in ('GATEWAY_OFFLINE','RECIPIENT_UNAVAILABLE','INVALID_SNAPSHOT','PRE_SEND_FAILURE') then
   update public.whatsapp_notifications set state='failed',failure_code=p_payload->>'code',
    retry_eligible=attempt_count<4 and p_payload->>'code' in ('GATEWAY_OFFLINE','PRE_SEND_FAILURE'),
    next_attempt_at=stamp+make_interval(secs=>60*attempt_count),revision=revision+1 where id=j.id returning * into j;
  else
   update public.whatsapp_notifications set state='uncertain',failure_code='SEND_UNCERTAIN',retry_eligible=false,revision=revision+1 where id=j.id returning * into j;
  end if;
  perform public.whatsapp_audit_019(j.id,j.state,null,p_request_id,jsonb_build_object('attempt',j.attempt_count,'code',j.failure_code));
 else raise exception 'WA019_INVALID_ACTION'; end if;
 return to_jsonb(j);
end $$;

create function public.whatsapp_admin_019(p_action text,p_actor uuid,p_id uuid,p_revision bigint,p_payload jsonb,p_request_id text)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='5s' as $$
declare j public.whatsapp_notifications; c public.whatsapp_control; page integer; result jsonb;
begin
 perform public.whatsapp_service_019();perform public.whatsapp_owner_019(p_actor);
 if p_action='history' then
  page:=coalesce((p_payload->>'page')::integer,1);if page not between 1 and 100000 then raise exception 'WA019_INVALID_PAGE'; end if;
  select jsonb_build_object('page',page,'pageSize',20,'total',(select count(*) from public.whatsapp_notifications),
   'counts',(select coalesce(jsonb_object_agg(state,n),'{}'::jsonb) from (select state,count(*) n from public.whatsapp_notifications group by state) s),
   'messages',(select coalesce(jsonb_agg(row),'[]'::jsonb) from (select id,order_id,kind,state,attempt_count,revision::text,
    created_at,sent_at,delivered_at,failure_code,retry_eligible,next_attempt_at from public.whatsapp_notifications order by created_at desc,id desc limit 20 offset (page-1)*20) row),
   'control',(select jsonb_build_object('enabled',enabled,'revision',revision::text) from public.whatsapp_control where singleton)) into result;
  return result;
 elsif p_action='toggle' then
  select * into c from public.whatsapp_control where singleton for update;
  if c.revision is distinct from p_revision or jsonb_typeof(p_payload->'enabled') is distinct from 'boolean' then raise exception 'WA019_CONFLICT'; end if;
  update public.whatsapp_control set enabled=(p_payload->>'enabled')::boolean,revision=revision+1 where singleton;
 elsif p_action='retry' then
  select * into j from public.whatsapp_notifications where id=p_id for update;
  if not found or j.revision is distinct from p_revision or not j.retry_eligible or j.send_started_at is not null
   or j.state<>'failed' or j.attempt_count>=4 or j.next_attempt_at>clock_timestamp() then raise exception 'WA019_RETRY_NOT_ALLOWED'; end if;
  update public.whatsapp_notifications set state='pending',retry_eligible=false,revision=revision+1 where id=j.id;
 elsif p_action='test' then
  if p_id is null or p_payload->>'recipient' !~ '^[1-9][0-9]{7,14}$' then raise exception 'WA019_INVALID_TEST'; end if;
  -- Stable action UUID makes a lost HTTP response safe to replay. Fixed text only.
  insert into public.whatsapp_notifications(id,kind,snapshot,text_body,recipient)
   values(p_id,'test','{}','Royal Fusion: WhatsApp connection test. No order or payment is confirmed.',p_payload->>'recipient') on conflict(id) do nothing;
 elsif p_action<>'gateway' then raise exception 'WA019_INVALID_ACTION'; end if;
 perform public.whatsapp_audit_019(p_id,p_action,p_actor,p_request_id,
  jsonb_build_object('revision',p_revision,'operation',case when p_action='gateway' then p_payload->>'operation' else p_action end));
 return jsonb_build_object('ok',true);
end $$;

-- Strip inherited custom default grants as well as standard browser grants.
do $acl$
declare obj record; a record;
begin
 for obj in select c.oid,c.relowner from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where (n.nspname='public' and c.relname in ('whatsapp_checkout_consents','whatsapp_control','whatsapp_notifications'))
  or (n.nspname='whatsapp_private' and c.relname='auth_state') loop
  execute format('alter table %s enable row level security',obj.oid::regclass);
  for a in select distinct grantee from aclexplode(coalesce((select relacl from pg_class where oid=obj.oid),acldefault('r',obj.relowner))) where grantee<>obj.relowner loop
   execute format('revoke all on table %s from %s',obj.oid::regclass,case when a.grantee=0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end);
  end loop;
 end loop;
 for obj in select oid,proowner from pg_proc where pronamespace='public'::regnamespace and proname like 'whatsapp_%_019' loop
  for a in select distinct grantee from aclexplode(coalesce((select proacl from pg_proc where oid=obj.oid),acldefault('f',obj.proowner))) where grantee<>obj.proowner loop
   execute format('revoke all on function %s from %s',obj.oid::regprocedure,case when a.grantee=0 then 'public' else quote_ident(pg_get_userbyid(a.grantee)) end);
  end loop;
 end loop;
end $acl$;
grant execute on function public.whatsapp_checkout_019(integer,jsonb,uuid,text),public.whatsapp_worker_019(text,uuid,uuid,jsonb,text),public.whatsapp_admin_019(text,uuid,uuid,bigint,jsonb,text) to service_role;
commit;
