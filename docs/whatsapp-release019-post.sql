-- READ ONLY. Compare the baseline keys to PRE after excluding new 019 objects.
begin read only;
set local statement_timeout='30s';
select jsonb_build_object(
 'phase','POST','serverVersion',current_setting('server_version'),'operator',current_user,
 'functions',(select jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'bodyHash',encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex'),
  'owner',pg_get_userbyid(p.proowner),'definer',p.prosecdef,'settings',p.proconfig,'acl',p.proacl) order by p.oid::regprocedure::text) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname not like 'whatsapp_%_019'),
 'tables',(select jsonb_agg(jsonb_build_object('table',c.relname,'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,'acl',c.relacl) order by c.relname)
  from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and c.relname not in ('whatsapp_notifications','whatsapp_control','whatsapp_checkout_consents')),
 'policies',(select coalesce(jsonb_agg(to_jsonb(p) order by tablename,policyname),'[]'::jsonb) from pg_policies p where schemaname='public'),
 'triggers',(select jsonb_agg(jsonb_build_object('table',tgrelid::regclass::text,'name',tgname,'enabled',tgenabled,'definition',pg_get_triggerdef(oid)) order by tgrelid::regclass::text,tgname) from pg_trigger where not tgisinternal and tgrelid in(select oid from pg_class where relnamespace='public'::regnamespace)),
 'defaultAcls',(select coalesce(jsonb_agg(to_jsonb(a) order by oid),'[]'::jsonb) from pg_default_acl a),
 'newTables',(select jsonb_agg(jsonb_build_object('schema',n.nspname,'table',c.relname,'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'acl',c.relacl) order by n.nspname,c.relname)
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and ((n.nspname='public' and c.relname in ('whatsapp_notifications','whatsapp_control','whatsapp_checkout_consents')) or n.nspname='whatsapp_private')),
 'newFunctions',(select jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'owner',pg_get_userbyid(p.proowner),'definer',p.prosecdef,'settings',p.proconfig,'acl',p.proacl,
  'bodyHash',encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')) order by p.proname) from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'whatsapp_%_019'),
 'control',(select to_jsonb(c) from public.whatsapp_control c),
 'counts',jsonb_build_object('consents',(select count(*) from public.whatsapp_checkout_consents),'notifications',(select count(*) from public.whatsapp_notifications),'authRows',(select count(*) from whatsapp_private.auth_state))
) as whatsapp019_verification;
rollback;
