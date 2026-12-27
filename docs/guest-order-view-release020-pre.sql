-- Candidate canonical LF SHA-256: 15a0127c42cd1b6267404a6a52bd50a310cefc009e3f94fce8d10b459acfd96c
-- Release 020 PRE: metadata only. Export the complete result for POST comparison.
-- No credentials, tokens, customer rows or encrypted payloads are selected.
begin isolation level repeatable read read only;
set local search_path=pg_catalog;
set local statement_timeout='30s';
with required(signature,hash) as (values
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
 ('public.guest_confirmation_guard_017()','f6e418aaa06bd8b384d9d374d1ed2e26938d2e2d490c3b88e94a28d48d4dd6ca')), dependencies as (
 select coalesce(bool_and(p.oid is not null and p.proowner='postgres'::regrole
 and encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')=r.hash),false) ok
 from required r left join pg_proc p on p.oid=to_regprocedure(r.signature)
), existing_tables as (
 select c.oid,c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','whatsapp_private') and c.relkind='r' and c.relname not like 'guest_order_view_%'
), existing_inventory as (
 select jsonb_build_object(
 'tables',(select jsonb_agg(jsonb_build_object('name',c.oid::regclass::text,'owner',pg_get_userbyid(c.relowner),'acl',c.relacl,'rls',c.relrowsecurity,'forceRls',c.relforcerowsecurity,
  'columns',(select jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid)) order by a.attnum) from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
  'constraints',(select jsonb_agg(jsonb_build_array(k.conname,pg_get_constraintdef(k.oid,true),k.convalidated) order by k.conname) from pg_constraint k where k.conrelid=c.oid)) order by c.oid::regclass::text) from pg_class c join existing_tables e on e.oid=c.oid),
 'functions',(select jsonb_agg(jsonb_build_object('signature',p.oid::regprocedure::text,'owner',pg_get_userbyid(p.proowner),'securityDefiner',p.prosecdef,'settings',p.proconfig,'acl',p.proacl,'bodyLFsha256',encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')) order by p.oid::regprocedure::text) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','whatsapp_private') and p.proname not like 'guest_view_%_020'),
 'policies',(select jsonb_agg(jsonb_build_array(p.polrelid::regclass::text,p.polname,p.polcmd,p.polpermissive,p.polroles,pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid)) order by p.polrelid::regclass::text,p.polname) from pg_policy p join existing_tables e on e.oid=p.polrelid),
 'triggers',(select jsonb_agg(jsonb_build_array(t.tgrelid::regclass::text,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid,true)) order by t.tgrelid::regclass::text,t.tgname) from pg_trigger t join existing_tables e on e.oid=t.tgrelid where not t.tgisinternal and t.tgname<>'zz_guest_order_view_intent_020'),
 'defaultACLs',(select jsonb_agg(jsonb_build_array(pg_get_userbyid(a.defaclrole),coalesce(n.nspname,''),a.defaclobjtype,a.defaclacl) order by a.defaclrole,a.defaclnamespace,a.defaclobjtype) from pg_default_acl a left join pg_namespace n on n.oid=a.defaclnamespace)
 ) inventory
)
select jsonb_build_object('phase','PRE','database',current_database(),'role',current_user,'postgres',current_setting('server_version'),
 'requiredBodyHashes',d.ok,
 'pg17Postgres',current_user='postgres' and current_setting('server_version_num')::int between 170000 and 179999,
 'newObjectsAbsent',not exists(select 1 from pg_class where relnamespace='public'::regnamespace and relname like 'guest_order_view_%') and not exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_view_%_020') and not exists(select 1 from pg_trigger where tgrelid=to_regclass('public.orders') and tgname='zz_guest_order_view_intent_020'),
 'serviceRole',exists(select 1 from pg_roles where rolname='service_role' and rolbypassrls and not rolsuper),
 'existingInventory',i.inventory) guest_view020_verification from existing_inventory i cross join dependencies d;
rollback;
