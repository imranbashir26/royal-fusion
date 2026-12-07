-- Royal Fusion release 006-010: manual READ-ONLY verification; never an installer.
-- Run this entire file once in Supabase SQL Editor with the postgres role.
-- Corrected post-008/009/010 hashes independently measured on PostgreSQL 17.11:
-- backend/supabase/tests/release008_010_catalog_manifest.json.
-- Reuses the identical catalog expression and predecessor hashes in releases 006-010,
-- also used by server/tests/support/catalogManifest.js. No business RPC is invoked.
-- Historical hashes and legacy object diagnostics are retained. Only exact known
-- full catalog hashes establish a recognized level; object matches never do.
-- Migration-time before/after data preservation cannot be reconstructed retrospectively.
-- This file does not authorize any migration, reapplication, repair or ordering change.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL search_path = pg_catalog, public;
SET LOCAL statement_timeout = '30s';
WITH
catalog AS MATERIALIZED (SELECT encode(sha256(convert_to(jsonb_build_object(
 'tables',(select jsonb_agg(jsonb_build_array(c.relname,c.relkind,c.relrowsecurity,c.relforcerowsecurity,r.rolname,
  (select jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attgenerated,pg_get_expr(d.adbin,d.adrelid),
   (select jsonb_agg(
 jsonb_build_array(coalesce(grantor.rolname,'PUBLIC'),coalesce(grantee.rolname,'PUBLIC'),a.privilege_type,a.is_grantable)
 order by coalesce(grantee.rolname,'PUBLIC'),a.privilege_type,coalesce(grantor.rolname,'PUBLIC'),a.is_grantable)
 from aclexplode(a.attacl) a left join pg_roles grantor on grantor.oid=a.grantor
 left join pg_roles grantee on grantee.oid=a.grantee where not (false)),coalesce((select jsonb_agg(jsonb_build_array(
 k.convalidated,coalesce((to_jsonb(k)->>'conenforced')::boolean,true),k.condeferrable,k.condeferred,
 k.conislocal,k.coninhcount,k.connoinherit,cardinality(k.conkey),k.conparentid=0)
 order by k.convalidated,k.condeferrable,k.condeferred,k.conislocal,k.coninhcount,k.connoinherit,k.conname)
 from pg_constraint k where k.conrelid=c.oid and k.contype='n' and a.attnum=any(k.conkey)),
 case when a.attnotnull then jsonb_build_array(jsonb_build_array(true,true,false,false,a.attislocal,a.attinhcount,false,1,true)) end),
   (select jsonb_agg(jsonb_build_array(rr.rolname,priv.name,has_column_privilege(rr.oid,c.oid,a.attnum,priv.name)) order by rr.rolname,priv.name)
    from pg_roles rr cross join (values('SELECT'),('INSERT'),('UPDATE'),('REFERENCES')) priv(name) where rr.rolname in ('anon','authenticated','service_role')))
   order by a.attnum) from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
  (select jsonb_agg(jsonb_build_array(x.conname,pg_get_constraintdef(x.oid,false),x.convalidated,
   coalesce((to_jsonb(x)->>'conenforced')::boolean,true),x.condeferrable,x.condeferred,x.conislocal,x.coninhcount,x.connoinherit)
   order by x.conname) from pg_constraint x where x.conrelid=c.oid and x.contype<>'n'),
  (select jsonb_agg(jsonb_build_array(t.tgname,pg_get_triggerdef(t.oid,false),t.tgenabled) order by t.tgname) from pg_trigger t where t.tgrelid=c.oid and not t.tgisinternal),
  (select jsonb_agg(jsonb_build_array(i.relname,pg_get_indexdef(i.oid)) order by i.relname) from pg_index ix join pg_class i on i.oid=ix.indexrelid where ix.indrelid=c.oid),
  (select jsonb_agg(jsonb_build_array(p.polname,p.polcmd,p.polpermissive,pg_get_expr(p.polqual,p.polrelid),pg_get_expr(p.polwithcheck,p.polrelid),(select jsonb_agg(rr.rolname order by rr.rolname) from unnest(p.polroles) pr(id) join pg_roles rr on rr.oid=pr.id)) order by p.polname) from pg_policy p where p.polrelid=c.oid),
  (select jsonb_agg(
 jsonb_build_array(coalesce(grantor.rolname,'PUBLIC'),coalesce(grantee.rolname,'PUBLIC'),a.privilege_type,a.is_grantable)
 order by coalesce(grantee.rolname,'PUBLIC'),a.privilege_type,coalesce(grantor.rolname,'PUBLIC'),a.is_grantable)
 from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a left join pg_roles grantor on grantor.oid=a.grantor
 left join pg_roles grantee on grantee.oid=a.grantee where not (c.relkind='v' and a.privilege_type='MAINTAIN' and not a.is_grantable
 and a.grantor=c.relowner and (a.grantee=c.relowner or grantee.rolname='service_role')
 and has_table_privilege(a.grantee,c.oid,'UPDATE,DELETE,TRUNCATE'))),
  (select jsonb_agg(jsonb_build_array(rr.rolname,
   case when c.relkind='v' and priv.name='MAINTAIN' then 'LOCK_ANY_MODE' else priv.name end,
   case when c.relkind='v' and priv.name='MAINTAIN' then has_table_privilege(rr.oid,c.oid,'MAINTAIN,UPDATE,DELETE,TRUNCATE')
    else has_table_privilege(rr.oid,c.oid,priv.name) end) order by rr.rolname,priv.name)
   from pg_roles rr cross join (values('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) priv(name)
   where rr.rolname in ('anon','authenticated','service_role'))) order by c.relname)
  from pg_class c join pg_roles r on r.oid=c.relowner where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v')
   and not exists(select 1 from pg_depend dep where dep.classid='pg_class'::regclass and dep.objid=c.oid and dep.deptype='e')),
 'functions',(select jsonb_agg(jsonb_build_array(p.proname,pg_get_function_arguments(p.oid),pg_get_function_result(p.oid),r.rolname,l.lanname,p.prosecdef,p.provolatile,p.proisstrict,p.proleakproof,p.proparallel,p.proconfig,
  replace(p.prosrc,E'\r\n',E'\n'),(select jsonb_agg(
 jsonb_build_array(coalesce(grantor.rolname,'PUBLIC'),coalesce(grantee.rolname,'PUBLIC'),a.privilege_type,a.is_grantable)
 order by coalesce(grantee.rolname,'PUBLIC'),a.privilege_type,coalesce(grantor.rolname,'PUBLIC'),a.is_grantable)
 from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a left join pg_roles grantor on grantor.oid=a.grantor
 left join pg_roles grantee on grantee.oid=a.grantee where not (false)),
  (select jsonb_agg(jsonb_build_array(rr.rolname,has_function_privilege(rr.oid,p.oid,'EXECUTE')) order by rr.rolname) from pg_roles rr where rr.rolname in ('anon','authenticated','service_role')))
  order by p.proname,pg_get_function_identity_arguments(p.oid))
  from pg_proc p join pg_roles r on r.oid=p.proowner join pg_language l on l.oid=p.prolang where p.pronamespace='public'::regnamespace and p.prokind='f'
   and not exists(select 1 from pg_depend dep where dep.classid='pg_proc'::regclass and dep.objid=p.oid and dep.deptype='e')),
 -- Event triggers are database-wide, including callbacks outside public. Pin every
 -- attachment so deleting, disabling, redirecting, or duplicating ensure_rls fails.
 'eventTriggers',(select jsonb_agg(jsonb_build_array(e.evtname,e.evtevent,r.rolname,e.evtenabled,
  n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),fr.rolname,p.prosecdef,p.proconfig,
  case when e.evttags is null then null else
   coalesce((select jsonb_agg(tag order by tag) from unnest(e.evttags) tag),'[]'::jsonb) end) order by e.evtname)
  from pg_event_trigger e join pg_roles r on r.oid=e.evtowner
  join pg_proc p on p.oid=e.evtfoid join pg_namespace n on n.oid=p.pronamespace
  join pg_roles fr on fr.oid=p.proowner)
 )::text,'UTF8')),'hex') AS shape),
known_state(level, shape) AS (VALUES
 (5,'9f09f8db7c51e08bb92fd8e0e1fa1de15c628456ba8b8ff88c5a3be2853b3987'),
 (6,'56e23c44b26187f5cd2a8d6407be3da0b21cedf07aa29d181e9a89052c7042b8'),
 (7,'6076eb77ec31ddf953f6207c193cbebe5afb4c2568592676d19da736e8460fcb'),
 (8,'00bf3eb3276b0ddf57d260397f117c30c175d29c86d8cc9c9c9c33476a8663b3'),
 (9,'a4a6ef3716008af318b9de692a640d4e8370704dcd8a3b89d962f8573f4c03a3'),
 (8,'ef503bf722574c1c6f7febbd628cc93951d772928d0d28a735f75637ad31e819'),
 (9,'5de6e703dc17045b6e3d45ea7ab500e94196300f8a205ed8f279a10a894e86b2'),
 (10,'127f33387da3b40f4663a2917b110e2b01f5837a55f99f7e63c539470c584c34')
),
actual_defaults AS (select coalesce(jsonb_agg(jsonb_build_array(g.rolname,r.rolname,a.privilege_type,a.is_grantable)
 order by g.rolname,r.rolname,a.privilege_type,a.is_grantable),'[]'::jsonb) as actual from pg_default_acl d cross join lateral aclexplode(d.defaclacl) a
 join pg_roles g on g.oid=a.grantor left join pg_roles r on r.oid=a.grantee
 where d.defaclrole=(select oid from pg_roles where rolname='postgres')
 and d.defaclnamespace=to_regnamespace('public') and d.defaclobjtype='r'),
expected_defaults AS (select jsonb_agg(jsonb_build_array('postgres',x.grantee,x.privilege,false)
 order by x.grantee,x.privilege) state from (
 select 'postgres' grantee,p.name privilege
 from (values('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(name)
 union all
 select r.name grantee,p.name privilege from unnest(array['service_role']) r(name)
 cross join (values('TRUNCATE'),('REFERENCES'),('TRIGGER'),('MAINTAIN')) p(name)
 ) x),
prerequisites AS MATERIALIZED (SELECT
 current_user = 'postgres' AND current_setting('server_version_num')::int BETWEEN 170000 AND 179999 AS context_ok,
 NOT (not ((select count(*)=5 from pg_roles where rolname in
 ('postgres','anon','authenticated','service_role','supabase_admin'))
 and not exists(select 1 from pg_roles where rolname in ('anon','authenticated')
 and (rolsuper or rolcreaterole or rolcreatedb or rolbypassrls))
 and not exists(select 1 from pg_roles b cross join pg_roles r
 where b.rolname in ('anon','authenticated') and b.oid<>r.oid
 and (r.rolname in ('postgres','service_role','supabase_admin','pg_maintain') or r.rolsuper or r.rolcreaterole or r.rolbypassrls)
 and (pg_has_role(b.oid,r.oid,'USAGE') or pg_has_role(b.oid,r.oid,'SET')))) or not (exists(select 1 from pg_namespace n join pg_roles r on r.oid=n.nspowner
 where n.nspname='public' and r.rolname in ('postgres','pg_database_owner'))
 and exists(select 1 from pg_database d join pg_roles r on r.oid=d.datdba
 where d.datname=current_database() and r.rolname='postgres')) or not (not exists(select 1 from pg_default_acl where
 defaclrole=(select oid from pg_roles where rolname='postgres') and defaclnamespace=0 and defaclobjtype='r'))) AND (SELECT actual FROM actual_defaults) IS NOT DISTINCT FROM (SELECT state FROM expected_defaults) AS security_ok
),
expected_function(signature, body_sha256, result_type, language_name, definer, volatility, access_mode) AS (VALUES
 ('public.derive_standard_availability()','5f174a624d350566ad8a0394853293bb95cabdac38e620883f42225f9f196ab2','trigger','plpgsql',true,'v','private'),
 ('public.save_catalog_product(uuid,jsonb,jsonb,text)','d9531b9266312547b45efe6b1f1bcd3022b92b460d8df91069ab75d90f4d709c','jsonb','plpgsql',true,'v','service'),
 ('public.checkout_v1_payments_007(jsonb)','9192c64390d04a1734321672572061b8437884fca6da635b0f49be40468b4a1c','jsonb','plpgsql',true,'v','private'),
 ('public.resolve_checkout_v1_007(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)','2f34802f07f7c97e57856b65040112c9baae587ee6302e371a53e900713adc62','jsonb','plpgsql',true,'v','private'),
 ('public.create_order_v1_effects_007(text,jsonb,jsonb,jsonb,text,text,uuid,uuid,jsonb)','168621ea19edccd608da445a7887cd3eeedafe0e7156c85a822a7ac394d341a2','jsonb','plpgsql',true,'v','private'),
 ('public.create_order_transaction(text,jsonb,jsonb,jsonb,text,text,uuid,uuid)','208bbe27cba29dd3ce567672e3b7f2888dedbe0b828962650b0ddd582a77916e','jsonb','plpgsql',true,'v','service'),
 ('public.quote_checkout_v1_checked(jsonb,uuid)','2347772b3b25853daac7dcde798c9273a0613de19299dc5e62f2f2762fa4cc6e','jsonb','plpgsql',true,'v','service'),
 ('public.create_order_transaction_v1_checked(text,jsonb,jsonb,jsonb,text,text,uuid,uuid,text)','a876f75d616ff6ed1daab654507f7f7049792878ec0cbdff6af9499ed84ed6b2','jsonb','plpgsql',true,'v','service'),
 ('public.guard_v1_confirmation_007()','c600688f6176d86b9085ba966309323fd5c52001a2914ed4f09b566e924b61d3','trigger','plpgsql',false,'v','private'),
 ('public.checkout_v1_attempt_guard_008()','1ab855e0dd72fe3d89fbda62fb0314cc32a286c75e26bb04995ce211eeee0b65','trigger','plpgsql',false,'v','private'),
 ('public.checkout_v1_quote_identity_008(jsonb,text,jsonb,text,uuid)','6d141928dc67252c88d1fa2876edbc1674ed871455d16f6e48b38c5d5630afc8','jsonb','sql',false,'i','private'),
 ('public.checkout_v1_request_identity_008(jsonb,jsonb,jsonb,text,text,uuid,uuid,text)','4442091ceadafe1314fa1fa5347e45255e84e48ca46b0a1a30b2d080c3cc303a','jsonb','plpgsql',false,'i','private'),
 ('public.create_order_transaction_v2(jsonb,uuid)','77996a4176334577566172f67073820191fc29006b9799ae4720e5651cc70f57','jsonb','plpgsql',true,'v','service'),
 ('public.effective_sale_price_009(numeric,numeric,timestamptz,timestamptz,timestamptz)','821ee2a41b1fdfee3a4bb655baea2793302a497d0243ccb8aa0e7173b09647f2','numeric','plpgsql',false,'i','public_read'),
 ('public.sale_timestamp_009(jsonb)','896a9912dfcd052d884abecc6d2e3dce71055d78040f9daaf9060b121b8225e9','timestamptz','plpgsql',false,'i','private'),
 ('public.save_catalog_product_012_internal(uuid,jsonb,jsonb,text)','087d27ea42be7f74c898b506d47d79a3af1dbc88ae32e90697c3024d9372a081','jsonb','plpgsql',true,'v','private'),
 ('public.save_tester_product(uuid,jsonb,jsonb,uuid,text,uuid,text)','0af99f2341186a9e2601cb2f53ba7289a3b60240993ed55cda38b13d92eab9b1','jsonb','plpgsql',true,'v','service'),
 ('public.tester_pack_definition_hash(uuid)','d9cd0ec70cb6832b098d9e36d206ddac373402dcf41cfacc4423b10a4c7f1ace','text','sql',true,'s','private'),
 ('public.save_tester_pack(uuid,jsonb,jsonb,text,text,uuid,text)','b1ca5ac56bdabf6bce9cf86a6994fa6a92f279681b81de8c3e3b369a44af0653','jsonb','plpgsql',true,'v','service'),
 ('public.quote_checkout_v1_007_internal(jsonb,uuid)','c4e0b2c95ce50414f3c83408cc4bec89444bc942375565a59bdcab7063760d13','jsonb','plpgsql',true,'v','private'),
 ('public.checkout_v2_resolve(jsonb,boolean)','59813b39293ad833a19eb104a55cdbf318a25b151ace2331f5c52eccf8e7fc60','jsonb','plpgsql',true,'v','private'),
 ('public.catalog_sale_prices_009(uuid[],uuid[])','d6f886a7c8afb980fb5f7d7ca0f550b8b3fbcf79a035199be45d2a374617e183','jsonb','plpgsql',true,'s','service'),
 ('public.coupon_policy_guard_010()','a02e2d2dc11b8411124109281d0a7054010bfa4493dfeaaa7da19fa331d0172f','trigger','plpgsql',false,'v','private'),
 ('public.coupon_scope_guard_010()','4cf2616a3d069f6c0c90dfab8aae19b2b74e96ce8ad9eb639ecf55431e47a7ab','trigger','plpgsql',true,'v','private'),
 ('public.coupon_sale_choice_010(numeric,numeric,public.coupons)','beebb4840d36f5a2c74101c0e9953e86ced89dfb943ad7954d46d0b026e2fc31','jsonb','plpgsql',false,'i','private'),
 ('public.checkout_v2_v1_receipt(uuid,boolean)','d1140e0a8ccc923fb2442a7ce038a76fd647fb3cb518156a5df6d9bf71d51199','jsonb','sql',true,'s','private'),
 ('public.checkout_v2_receipt(uuid,boolean)','fd70daece6de7aa0b7af6c946c25e84dd123021cc64d8d7ff752c51dc844e348','jsonb','sql',true,'s','private'),
 ('public.pricing_items_guard_010()','a37e894fa6e008f16ac6b7dbbcd9141ec1ea8167156ab5e18776b3a0ee1afa17','trigger','plpgsql',true,'v','private'),
 ('public.pricing_outcome_validate_010()','618d6267fcc8fc60eb6d1ba408dafb09ef70aacc84bd74ec64e727116ebc6636','trigger','plpgsql',true,'v','private')
),
function_check AS MATERIALIZED (
 SELECT e.signature,
  coalesce(p.oid IS NOT NULL AND p.prokind='f'
   AND encode(sha256(convert_to(replace(p.prosrc,E'\r\n',E'\n'),'UTF8')),'hex')=e.body_sha256
   AND pg_get_function_result(p.oid)=e.result_type AND l.lanname=e.language_name
   AND owner.rolname='postgres' AND p.prosecdef=e.definer AND p.provolatile::text=e.volatility
   AND NOT p.proisstrict AND NOT p.proleakproof AND p.proparallel='u'
   AND p.proconfig IS NOT DISTINCT FROM ARRAY['search_path=""']::text[]
   AND NOT EXISTS (SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
    LEFT JOIN pg_roles r ON r.oid=a.grantee
    WHERE a.grantee<>p.proowner AND (a.privilege_type<>'EXECUTE' OR a.is_grantable OR
      CASE e.access_mode WHEN 'private' THEN true WHEN 'service' THEN r.rolname IS DISTINCT FROM 'service_role'
       ELSE coalesce(r.rolname,'PUBLIC') NOT IN ('anon','authenticated','service_role') END))
   AND NOT EXISTS (SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role')
    AND has_function_privilege(r.oid,p.oid,'EXECUTE') IS DISTINCT FROM
     (e.access_mode='public_read' OR e.access_mode='service' AND r.rolname='service_role'))
   AND (e.access_mode<>'private' OR NOT EXISTS (
    SELECT 1 FROM pg_roles b CROSS JOIN pg_roles r
    WHERE b.rolname !~ '^pg_' AND b.rolname<>'postgres' AND NOT(b.rolname='supabase_admin' AND b.rolsuper)
     AND (b.oid=r.oid OR pg_has_role(b.oid,r.oid,'USAGE') OR pg_has_role(b.oid,r.oid,'SET'))
     AND has_function_privilege(r.oid,p.oid,'EXECUTE'))),false) AS matches
 FROM expected_function e LEFT JOIN pg_proc p ON p.oid=CASE
  WHEN e.signature LIKE '%public.coupons)%' AND to_regtype('public.coupons') IS NULL THEN NULL
  ELSE to_regprocedure(e.signature) END
 LEFT JOIN pg_roles owner ON owner.oid=p.proowner LEFT JOIN pg_language l ON l.oid=p.prolang
),
expected_column(table_name,column_name,type_name,not_null,default_expression) AS (VALUES
 ('product_variants','standard_manual_available','boolean',true,'true'),
 ('orders','v1_quote_fingerprint','text',false,null),
 ('product_variants','sale_starts_at','timestamp with time zone',false,null),
 ('product_variants','sale_ends_at','timestamp with time zone',false,null),
 ('tester_packs','fixed_sale_starts_at','timestamp with time zone',false,null),
 ('tester_packs','fixed_sale_ends_at','timestamp with time zone',false,null),
 ('coupons','pricing_policy','text',true,'''GLOBAL_PERCENTAGE_V1''::text'),
 ('orders','pricing_outcome','jsonb',false,null),
 ('checkout_v1_attempts','token','text',true,null),
 ('checkout_v1_attempts','credential','text',true,null),
 ('checkout_v1_attempts','customer_id','uuid',false,null),
 ('checkout_v1_attempts','quote_identity','jsonb',true,null),
 ('checkout_v1_attempts','price_fingerprint','text',true,null),
 ('checkout_v1_attempts','request_identity','jsonb',false,null),
 ('checkout_v1_attempts','state','text',true,'''active''::text'),
 ('checkout_v1_attempts','created_at','timestamp with time zone',true,'clock_timestamp()'),
 ('checkout_v1_attempts','retired_at','timestamp with time zone',false,null)
),
column_check AS MATERIALIZED (
 SELECT e.table_name||'.'||e.column_name AS object_name,
  coalesce(a.attnum>0 AND NOT a.attisdropped AND a.attgenerated=''
   AND format_type(a.atttypid,a.atttypmod)=e.type_name AND a.attnotnull=e.not_null
   AND pg_get_expr(d.adbin,d.adrelid) IS NOT DISTINCT FROM e.default_expression,false) AS matches
 FROM expected_column e LEFT JOIN pg_attribute a
  ON a.attrelid=to_regclass('public.'||e.table_name) AND a.attname=e.column_name
 LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
),
expected_trigger(table_name,trigger_name,signature,trigger_type,deferred) AS (VALUES
 ('product_variants','variants_standard_availability','public.derive_standard_availability()',23,false),
 ('orders','orders_v1_confirmation_007','public.guard_v1_confirmation_007()',31,false),
 ('checkout_v1_attempts','checkout_v1_attempt_immutable','public.checkout_v1_attempt_guard_008()',27,false),
 ('checkout_v1_attempts','checkout_v1_attempt_no_truncate','public.checkout_v1_attempt_guard_008()',34,false),
 ('coupons','coupons_policy_010','public.coupon_policy_guard_010()',23,false),
 ('coupon_products','coupon_products_policy_010','public.coupon_scope_guard_010()',23,false),
 ('coupon_categories','coupon_categories_policy_010','public.coupon_scope_guard_010()',23,false),
 ('order_items','pricing_items_immutable_010','public.pricing_items_guard_010()',27,false),
 ('payments','pricing_payments_immutable_010','public.pricing_items_guard_010()',27,false),
 ('coupon_redemptions','pricing_redemptions_immutable_010','public.pricing_items_guard_010()',27,false),
 ('orders','pricing_outcome_orders_010','public.pricing_outcome_validate_010()',21,true),
 ('order_items','pricing_outcome_items_010','public.pricing_outcome_validate_010()',21,true),
 ('payments','pricing_outcome_payments_010','public.pricing_outcome_validate_010()',21,true),
 ('coupon_redemptions','pricing_outcome_redemptions_010','public.pricing_outcome_validate_010()',21,true)
),
trigger_check AS MATERIALIZED (
 SELECT e.trigger_name AS object_name,
  coalesce(t.tgfoid=to_regprocedure(e.signature) AND t.tgenabled='O' AND t.tgtype=e.trigger_type
   AND t.tgdeferrable=e.deferred AND t.tginitdeferred=e.deferred
   AND t.tgnargs=0 AND t.tgqual IS NULL AND t.tgattr::text='' AND NOT t.tgisinternal,false) AS matches
 FROM expected_trigger e LEFT JOIN pg_trigger t
  ON t.tgrelid=to_regclass('public.'||e.table_name) AND t.tgname=e.trigger_name
),
expected_constraint(table_name,constraint_name) AS (VALUES
 ('orders','orders_v1_confirmation_007'),
 ('product_variants','variants_sale_schedule_009'),
 ('tester_packs','packs_sale_schedule_009'),
 ('coupons','coupons_policy_010'),
 ('coupons','coupons_global_terms_010'),
 ('orders','orders_pricing_outcome_010')
),
constraint_evidence AS MATERIALIZED (
 SELECT e.table_name,e.constraint_name,
  coalesce(c.contype='c' AND c.convalidated AND NOT c.condeferrable AND NOT c.condeferred,false) AS structurally_present,
  pg_get_constraintdef(c.oid,false) AS definition
 FROM expected_constraint e LEFT JOIN pg_constraint c
  ON c.conrelid=to_regclass('public.'||e.table_name) AND c.conname=e.constraint_name
),
object_checks AS MATERIALIZED (
 SELECT 'attempt_table_private_rls' AS name, EXISTS (
  SELECT 1 FROM pg_class c JOIN pg_roles owner ON owner.oid=c.relowner
  WHERE c.oid=to_regclass('public.checkout_v1_attempts') AND c.relkind='r' AND owner.rolname='postgres' AND c.relrowsecurity
   AND NOT EXISTS(SELECT 1 FROM pg_policy WHERE polrelid=c.oid)
   AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE a.grantee<>c.relowner)
   AND NOT EXISTS(SELECT 1 FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) x WHERE a.attrelid=c.oid AND x.grantee<>c.relowner)
   AND NOT EXISTS(SELECT 1 FROM pg_roles b CROSS JOIN pg_roles r
    WHERE b.rolname !~ '^pg_' AND b.rolname<>'postgres' AND NOT(b.rolname='supabase_admin' AND b.rolsuper)
     AND (b.oid=r.oid OR pg_has_role(b.oid,r.oid,'USAGE') OR pg_has_role(b.oid,r.oid,'SET'))
     AND (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
      OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))) AS matches
 UNION ALL SELECT '008_internal_signature_private',EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_roles owner ON owner.oid=p.proowner
  WHERE p.oid=to_regprocedure('public.create_order_transaction_v2_008_internal(jsonb,uuid)')
   AND owner.rolname='postgres' AND p.prosecdef AND p.proconfig IS NOT DISTINCT FROM ARRAY['search_path=""']::text[]
   AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee<>p.proowner))
 UNION ALL SELECT '009_security_invoker_view',EXISTS (
  SELECT 1 FROM pg_class c JOIN pg_roles owner ON owner.oid=c.relowner
  WHERE c.oid=to_regclass('public.storefront_variant_prices') AND c.relkind='v' AND owner.rolname='postgres'
   AND 'security_invoker=true'=ANY(c.reloptions)
   AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
    LEFT JOIN pg_roles r ON r.oid=a.grantee
    WHERE a.grantee<>c.relowner AND (coalesce(r.rolname,'PUBLIC') NOT IN ('anon','authenticated','service_role') OR a.privilege_type<>'SELECT' OR a.is_grantable)))
),
observed(level, markers) AS (VALUES
 (6,jsonb_build_object('manual_column',EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.product_variants') AND attname='standard_manual_available' AND NOT attisdropped),'trigger_function',to_regprocedure('public.derive_standard_availability()') IS NOT NULL)),
 (7,jsonb_build_object('quote_column',EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.orders') AND attname='v1_quote_fingerprint' AND NOT attisdropped),'checked_rpc',to_regprocedure('public.quote_checkout_v1_checked(jsonb,uuid)') IS NOT NULL)),
 (8,jsonb_build_object('attempt_table',to_regclass('public.checkout_v1_attempts') IS NOT NULL,'identity_function',to_regprocedure('public.checkout_v1_request_identity_008(jsonb,jsonb,jsonb,text,text,uuid,uuid,text)') IS NOT NULL)),
 (9,jsonb_build_object('pricing_view',to_regclass('public.storefront_variant_prices') IS NOT NULL,'pricing_rpc',to_regprocedure('public.catalog_sale_prices_009(uuid[],uuid[])') IS NOT NULL)),
 (10,jsonb_build_object('coupon_policy_column',EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=to_regclass('public.coupons') AND attname='pricing_policy' AND NOT attisdropped),'outcome_guard',to_regprocedure('public.pricing_outcome_validate_010()') IS NOT NULL))
),
assessment AS MATERIALIZED (
 SELECT c.shape,k.level,p.context_ok,p.security_ok,
  NOT EXISTS(SELECT 1 FROM function_check WHERE NOT matches)
   AND NOT EXISTS(SELECT 1 FROM column_check WHERE NOT matches)
   AND NOT EXISTS(SELECT 1 FROM trigger_check WHERE NOT matches)
   AND NOT EXISTS(SELECT 1 FROM constraint_evidence WHERE NOT structurally_present)
   AND NOT EXISTS(SELECT 1 FROM object_checks WHERE NOT matches) AS final_definition_set_matches
 FROM catalog c CROSS JOIN prerequisites p LEFT JOIN known_state k ON k.shape=c.shape
),
results AS (
 SELECT 0 AS sort,'overall'::text AS item,
  CASE WHEN level IS NULL THEN 'UNRECOGNIZED_CATALOG_STATE'
   WHEN NOT context_ok OR NOT security_ok THEN 'UNVERIFIED_CONTEXT_OR_SECURITY'
   ELSE 'EXACT_KNOWN_CATALOG_STATE' END AS result,
  jsonb_build_object('recognized_through',CASE WHEN context_ok AND security_ok THEN level END,
   'catalog_sha256',shape,'postgres_role_and_pg17',context_ok,'predecessor_security_and_defaults',security_ok,
   'note','Current-state evidence only; historical migration execution/data preservation is UNVERIFIED. Never infer absence or rerun a migration from an unmatched fingerprint.') AS details
 FROM assessment
 UNION ALL
 SELECT o.level,'release_'||lpad(o.level::text,3,'0'),
  CASE WHEN a.context_ok AND a.security_ok AND a.level IS NOT NULL THEN
   CASE WHEN o.level<=a.level THEN 'PRESENT_IN_EXACT_CATALOG_STATE' ELSE 'ABSENT_FROM_EXACT_CATALOG_STATE' END
   ELSE 'UNVERIFIED' END,o.markers
 FROM observed o CROSS JOIN assessment a
 UNION ALL
 SELECT 11,'legacy_010_definition_checks',CASE WHEN final_definition_set_matches THEN 'LEGACY_DEFINITION_MATCH_NOT_RECOGNIZED' ELSE 'MISSING_OR_MISMATCHED' END,
  jsonb_build_object('function_failures',(SELECT coalesce(jsonb_agg(signature ORDER BY signature),'[]'::jsonb) FROM function_check WHERE NOT matches),
   'column_failures',(SELECT coalesce(jsonb_agg(object_name ORDER BY object_name),'[]'::jsonb) FROM column_check WHERE NOT matches),
   'trigger_failures',(SELECT coalesce(jsonb_agg(object_name ORDER BY object_name),'[]'::jsonb) FROM trigger_check WHERE NOT matches),
   'object_failures',(SELECT coalesce(jsonb_agg(name ORDER BY name),'[]'::jsonb) FROM object_checks WHERE NOT matches),
   'constraint_evidence',(SELECT jsonb_agg(jsonb_build_object('table',table_name,'name',constraint_name,'validated_check',structurally_present,'definition',definition) ORDER BY table_name,constraint_name) FROM constraint_evidence),
   'limitation','Legacy object diagnostics only; these definitions predate the corrected 008-010 catalogs. An unmatched full hash remains unrecognized even if all legacy definitions match. Historical migration execution/data preservation is UNVERIFIED.')
 FROM assessment WHERE level IS NULL
)
SELECT item,result,details FROM results ORDER BY sort;
ROLLBACK;
