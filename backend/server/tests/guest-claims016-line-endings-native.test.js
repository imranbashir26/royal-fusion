import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {checkedFixture} from './support/checkedV1Database.js'
import {apply009} from './support/scheduledSalesDatabase.js'
import {productionClaimEvidence,restoreProductionPredecessors,lineStyle,lf} from './support/guestClaim016ProductionEvidence.js'

test('Release 016 exact production predecessor line-ending reproduction and matching gates',async t=>{
 const f=await checkedFixture(t),{db}=f
 await apply009(db)
 for(const name of ['010_coupon_sale_comparison.sql','011_configurable_tester_minimum.sql','013_fragrance_finder_preferences.sql','014_revision_aware_settings_writer.sql','015_guarded_seo_writer.sql'])await db.query(await readFile(new URL('../../supabase/release-migrations/'+name,import.meta.url),'utf8'))
 await db.query('alter table auth.users add column email_confirmed_at timestamptz')
 const evidence=await productionClaimEvidence(process.env.RF_GUESTCLAIM016_PRODUCTION_PRE)
 await restoreProductionPredecessors(db,evidence)
 const check=async(name,run)=>{let failure;await t.test(name,async()=>{try{await run()}catch(e){failure=e;throw e}});if(failure)throw failure}
 const verify=async stage=>{const results=await db.query(await readFile(new URL('../../../docs/guest-order-claims-release016-'+stage+'.sql',import.meta.url),'utf8'));return results.find(r=>r.rows?.[0]?.guest_claim016_verification).rows[0].guest_claim016_verification}
 const original=await verify('preflight')
 const assertRestored=async()=>{const current=await verify('preflight');assert.equal(current.install_state,'not_installed');assert.equal(current.exact_definitions_match,true);assert.equal(current.existing_object_fingerprint,original.existing_object_fingerprint);assert.deepEqual(current.data_fingerprints,original.data_fingerprints);assert.deepEqual(current.functions,original.functions);assert.deepEqual(current.new_triggers,original.new_triggers)}
 const count=(text,anchor)=>(text.length-text.replaceAll(anchor,'').length)/anchor.length
 const anchor=lf(evidence.original).match(/anchor text:=\$old1\$([\s\S]*?)\$old1\$/)[1]
 await check('saved production compat1 body: LF anchor matches once; CRLF anchor cannot match the LF-normalized definition',async()=>{
  const row=(await db.query("select pg_get_functiondef('public.fulfillment_v2_snapshot_014(uuid)'::regprocedure) definition")).rows[0]
  assert.equal(count(lf(row.definition),anchor),1);assert.equal(count(lf(row.definition),lineStyle(anchor,'CRLF')),0)
 })
 await check('archived approved migration with CRLF input reproduces PATCH_ANCHOR and rolls back all earlier blocks and data',async()=>{
  await assert.rejects(db.query(lineStyle(evidence.original,'CRLF')),/RF_CLAIM016_PATCH_ANCHOR/);await db.query('rollback');await assertRestored()
 })
 if(process.env.RF_GUESTCLAIM016_MATRIX_MODE==='reproduction')return
 const migration=await readFile(new URL('../../supabase/release-migrations/016_atomic_guest_order_claims.sql',import.meta.url),'utf8')
 const reset=async()=>{
  await restoreProductionPredecessors(db,evidence)
  await db.query(`drop trigger guest_order_claims_evidence_016 on public.guest_order_claims;drop trigger guest_order_claims_no_truncate_016 on public.guest_order_claims;
   drop function public.issue_guest_order_claim_016(uuid,text,text),public.claim_guest_order_016(text,uuid,text),public.guest_order_original_customer_016(uuid,uuid),public.guest_order_claim_evidence_guard_016()`)
  await assertRestored()
 }
 for(const definitionStyle of ['LF','CRLF'])for(const inputStyle of ['LF','CRLF']){
  await check(`corrected migration ${inputStyle}, production definitions ${definitionStyle}: exact approved POST hashes, attributes, ACLs and data`,async()=>{
   await restoreProductionPredecessors(db,evidence,definitionStyle)
   await db.query(lineStyle(migration,inputStyle))
   const post=await verify('post');assert.equal(post.install_state,'all_four_functions_present');assert.equal(post.exact_definitions_match,true)
   assert.equal(post.functions.length,9);assert(post.functions.filter(f=>f.new_security_matches!==null).every(f=>f.new_security_matches))
   assert.equal(post.existing_object_fingerprint,original.existing_object_fingerprint);assert.deepEqual(post.data_fingerprints,original.data_fingerprints)
   await reset()
  })
 }
 const targets=['checkout_snapshot_write_guard_013','fulfillment_v2_snapshot_014','create_order_transaction','guard_v1_confirmation_007','apply_admin_order_action_v2_014_internal']
 for(let block=0;block<5;block++)await check(`compat${block} mismatch identifies ${targets[block]} and rolls back the full migration`,async()=>{
  const bad=migration.replace(new RegExp('anchor text:=\\$old'+block+'\\$'),()=>`anchor text:=$old${block}$INTENTIONAL_NO_MATCH_`)
  await assert.rejects(db.query(lineStyle(bad,'CRLF')),error=>error.code==='P0001'&&error.message.includes('RF_CLAIM016_PATCH_ANCHOR')&&error.message.includes('compat'+block)&&error.message.includes(targets[block]))
  await db.query('rollback');await assertRestored()
 })
 await check('actual predecessor body drift remains rejected by the exact hash gate, not normalized away',async()=>{
  const functionRow=evidence.functions.find(f=>f.signature==='public.fulfillment_v2_snapshot_014(uuid)')
  const altered=functionRow.definition.replace(/AS \$function\$/,()=> 'AS $function$\n-- deliberate non-line-ending drift')
  await db.query(altered)
  await assert.rejects(db.query(migration),/RF_CLAIM016_PREDECESSOR_DRIFT/);await db.query('rollback')
  await restoreProductionPredecessors(db,evidence);await assertRestored()
 })
})
