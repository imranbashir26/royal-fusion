-- Candidate canonical LF SHA-256: 15a0127c42cd1b6267404a6a52bd50a310cefc009e3f94fce8d10b459acfd96c
-- Release 020 POST: metadata + non-secret disabled switches only. Compare
-- existingInventory structurally to the exported PRE; equality is mandatory.
-- This diagnostic neither issues credentials nor invokes mutating RPCs.
begin isolation level repeatable read read only;
set local search_path=pg_catalog;
set local statement_timeout='30s';
with expected(signature,hash,definer) as (values
('public.guest_view_service_020(text)','5ca936eb73bd53f1430b19766359f14f31497882f9a671038794de4a192720ef',false),
('public.guest_view_dto_020(public.guest_order_view_jobs)','8db358bf96b37b7b33e59440324e6d4f55556c53b4f67c688c2f89d4447b93ef',false),
('public.guest_view_audit_020(public.guest_order_view_jobs,text,text,uuid,bigint)','7b47ada910c63491a0d5565e2d0a688d4740fd5b96e261b00719e287758eda6a',false),
('public.guest_view_guard_020()','9db4a77d885d5815fb36598509a1e9620d2bc1075db6c34bf7dffead9cc23e2f',false),
('public.guest_view_save_020(public.guest_order_view_jobs,text,text,uuid)','e4d84f120ec0bb64f129f400e4ebdd78702e6638275197ff4592288828130b8c',false),
('public.guest_view_locked_020(uuid,uuid,bigint)','e5b5c3a908ae4700fde9fcb9ec7ee5bd9cd69736271741281c449f1ec8285c31',false),
('public.guest_view_purge_020(integer,text)','5813f2c9e2d8b98fd3fb13e124eae4b7d83952f033e521142b8fa8be18da53ac',true),
('public.guest_view_lease_020(uuid,integer,text)','2bc5b6fad6daa197c62bea4b9b25661c13a7d1e60a42f40343fa5f718585eee9',true),
('public.guest_view_prepare_020(uuid,uuid,bigint,jsonb,text)','3a6607e6854d123b467a0a0af30d37cea6444a220132233c0f1c306e8d7270a2',true),
('public.guest_view_attempt_020(uuid,uuid,bigint,uuid,text)','901829f8e3c2dbc00d836213b1c66c43339d616fcd98a57ec15c2dd656c93351',true),
('public.guest_view_snapshot_020(uuid,uuid,bigint,uuid,text)','4ae76b353c856f6b15f267efcb1fbbc1e9b3a4299da494924e865eb0b9f06d72',true),
('public.guest_view_result_020(uuid,uuid,bigint,uuid,text,uuid,integer,text)','e17a9a57608c4eb6557aeda08c97ca51366f08947ee5bb11e90a2e6c8ce14e2e',true),
('public.guest_view_recover_020(uuid,uuid,bigint,text,uuid,text)','1cced9675dee8ddf4c73058655a6bae7f5dab0514ab819c31d8c6bb41db17514',true),
('public.guest_view_refresh_020(public.guest_order_view_jobs,text)','2c98a08dda655e9aefcdaab1a0b26a1d3eecc94546c609e68049504330c38bde',false),
('public.guest_view_enqueue_020(uuid,uuid,text)','9db38e93feb38b19037bd95319e4f5d7f8d029f322713ed7755aac9cde8118a6',false),
('public.guest_view_intent_020()','e019f0d01e59e28f011a7936522c031f18d8d1828005d5f9085339d0eb561585',false),
('public.guest_view_register_020(uuid,uuid,bigint,text)','da98a860a3074eac2a2b84f22facd59e91a066a292d4fc9f8a401cd295871f9f',true),
('public.guest_view_detail_020(uuid)','1c45d322b3a9b1ce87bf8bd9e174b5126f4666be2d4567815d55c7d585643239',false),
('public.guest_view_email_order_020(uuid,uuid,bigint,text)','a023cec7c504f27f4a8ff0256302c2982286ae3bcaf133ddf8916e63566c65c9',true),
('public.guest_view_access_020(text,uuid,text)','bb6000085c1f1892ed8cab4099fb9945f3ef3980d17279a567d8e8e09a1a06cc',true),
('public.guest_view_request_020(uuid,text,text,text,jsonb,text)','57ce519862218af04458dfa82d8802f43554a314ee89ef70c002792daa92d4fb',true),
('public.guest_view_intakes_020(uuid,text)','fa39ff55911b0716a8a7582cb80e14f8c274766e8e6fc916b74fd664978b30f9',true),
('public.guest_view_resolve_020(uuid,uuid,bigint,text,text,text)','48f2461644ad89c3075c0f37989258c0f75a8a7ba26ffad1ce5ab96dddbdab28',true),
('public.guest_view_revoke_020(uuid,uuid,text)','a91a1e12a2aa674948511381a573d9be93b74785a2c19cb9604763e895179db6',true)), new_functions as (
 select e.*,p.oid,p.proowner,p.prosecdef,p.proconfig,p.proacl,p.prosrc from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature)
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
), new_indexes as (
 select t.oid::regclass::text table_name,c.relname index_name,pg_get_indexdef(x.indexrelid) definition,
 x.indisunique is_unique,x.indisprimary is_primary,x.indisvalid is_valid,x.indisready is_ready,x.indislive is_live,
 pg_get_expr(x.indpred,x.indrelid) predicate,
 not exists(select 1 from pg_constraint k where k.conindid=x.indexrelid) standalone
 from pg_index x join pg_class c on c.oid=x.indexrelid join pg_class t on t.oid=x.indrelid
 where t.relnamespace='public'::regnamespace and t.relname in
 ('guest_order_view_control','guest_order_view_jobs','guest_order_view_grants','guest_order_view_recovery')
)
select jsonb_build_object('phase','POST','database',current_database(),'role',current_user,'postgres',current_setting('server_version'),
 'criticalIndexesApproved',(select count(*)=2 and bool_and(is_unique and is_valid and is_ready and is_live and standalone
 and table_name='public.guest_order_view_jobs' and definition=case index_name
 when 'guest_order_view_initial_020' then 'CREATE UNIQUE INDEX guest_order_view_initial_020 ON public.guest_order_view_jobs USING btree (order_id) WHERE (source_request IS NULL)'
 when 'guest_view_nonce_020' then 'CREATE UNIQUE INDEX guest_view_nonce_020 ON public.guest_order_view_jobs USING btree (key_id, nonce) WHERE (nonce IS NOT NULL)' end)
 from new_indexes where index_name in ('guest_order_view_initial_020','guest_view_nonce_020')),
 'newFunctionsApproved',(select count(*)=24 and bool_and(oid is not null and proowner='postgres'::regrole and prosecdef=definer
 and proconfig=case when definer then array['search_path=""','lock_timeout=5s'] else array['search_path=""'] end
 and encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex')=hash
 and not exists(select 1 from aclexplode(coalesce(proacl,acldefault('f',proowner))) a where a.grantee<>proowner and not (a.grantee='service_role'::regrole and definer and a.privilege_type='EXECUTE' and not a.is_grantable))
 and has_function_privilege('service_role',oid,'EXECUTE')=definer) from new_functions)
 and (select count(*)=24 from pg_proc where pronamespace='public'::regnamespace and proname like 'guest_view_%_020'),
 'newTablesProtected',(select count(*)=4 and bool_and(c.relowner='postgres'::regrole and c.relrowsecurity and not c.relforcerowsecurity
 and not exists(select 1 from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a where a.grantee<>c.relowner)
 and not exists(select 1 from pg_policy p where p.polrelid=c.oid)) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in ('guest_order_view_control','guest_order_view_jobs','guest_order_view_grants','guest_order_view_recovery')),
 'controls',(select to_jsonb(c) from public.guest_order_view_control c where singleton),
 'newObjects',jsonb_build_object(
 'indexes',(select jsonb_agg(jsonb_build_object('table',table_name,'name',index_name,'definition',definition,
 'unique',is_unique,'primary',is_primary,'valid',is_valid,'ready',is_ready,'live',is_live,'predicate',predicate,'standalone',standalone)
 order by table_name,index_name) from new_indexes),
 'functions',(select jsonb_agg(jsonb_build_object('signature',signature,'owner',pg_get_userbyid(proowner),'definer',prosecdef,'settings',proconfig,'acl',proacl,'bodyLFsha256',encode(sha256(convert_to(replace(prosrc,E'\r\n',E'\n'),'UTF8')),'hex')) order by signature) from new_functions),
 'tables',(select jsonb_agg(jsonb_build_object('name',c.relname,'owner',pg_get_userbyid(c.relowner),'acl',c.relacl,'rls',c.relrowsecurity,
 'columns',(select jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,pg_get_expr(d.adbin,d.adrelid)) order by a.attnum) from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
 'constraints',(select jsonb_agg(jsonb_build_array(k.conname,pg_get_constraintdef(k.oid,true)) order by k.conname) from pg_constraint k where k.conrelid=c.oid)) order by c.relname) from pg_class c where c.relnamespace='public'::regnamespace and c.relname in ('guest_order_view_control','guest_order_view_jobs','guest_order_view_grants','guest_order_view_recovery')),
 'triggers',(select jsonb_agg(jsonb_build_array(t.tgrelid::regclass::text,t.tgname,t.tgenabled,pg_get_triggerdef(t.oid,true)) order by t.tgrelid::regclass::text,t.tgname) from pg_trigger t where not t.tgisinternal and (t.tgname='zz_guest_order_view_intent_020' or t.tgrelid in (select oid from pg_class where relnamespace='public'::regnamespace and relname='guest_order_view_jobs')))),
 'existingInventory',i.inventory) guest_view020_verification from existing_inventory i;
rollback;
