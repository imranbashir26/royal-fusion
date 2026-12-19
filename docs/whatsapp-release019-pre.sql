-- READ ONLY. Run as the separately authorized postgres release operator on PG17.
-- Save this result privately; compare baseline inventories with POST.
begin read only;
set local statement_timeout='30s';
select jsonb_build_object(
 'phase','PRE','serverVersion',current_setting('server_version'),'operator',current_user,
 'newObjectsAbsent',not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('whatsapp_notifications','whatsapp_control','whatsapp_checkout_consents'))
  and to_regnamespace('whatsapp_private') is null and not exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname like 'whatsapp_%_019'),
 'prerequisites',jsonb_build_object('emailOutbox',to_regclass('public.guest_order_confirmations') is not null,'fragrance018',to_regclass('public.fragrance_requests') is not null,
  'v1',to_regprocedure('public.create_order_transaction_v1_checked(text,jsonb,jsonb,jsonb,text,text,uuid,uuid,text)') is not null,
  'v2',to_regprocedure('public.create_order_transaction_v2(jsonb,uuid)') is not null),
 'functions',(select jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'bodyHash',encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex'),
  'owner',pg_get_userbyid(p.proowner),'definer',p.prosecdef,'settings',p.proconfig,'acl',p.proacl) order by p.oid::regprocedure::text) from pg_proc p where p.pronamespace='public'::regnamespace),
 'tables',(select jsonb_agg(jsonb_build_object('table',c.relname,'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,'acl',c.relacl) order by c.relname)
  from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p')),
 'policies',(select coalesce(jsonb_agg(to_jsonb(p) order by tablename,policyname),'[]'::jsonb) from pg_policies p where schemaname='public'),
 'triggers',(select jsonb_agg(jsonb_build_object('table',tgrelid::regclass::text,'name',tgname,'enabled',tgenabled,'definition',pg_get_triggerdef(oid)) order by tgrelid::regclass::text,tgname) from pg_trigger where not tgisinternal and tgrelid in(select oid from pg_class where relnamespace='public'::regnamespace)),
 'defaultAcls',(select coalesce(jsonb_agg(to_jsonb(a) order by oid),'[]'::jsonb) from pg_default_acl a)
) as whatsapp019_verification;
rollback;
