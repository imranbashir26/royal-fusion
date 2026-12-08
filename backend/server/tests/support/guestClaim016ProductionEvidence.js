import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import path from 'node:path'

export const lf=text=>text.replaceAll('\r\n','\n')
export const lineStyle=(text,style)=>style==='CRLF'?lf(text).replaceAll('\n','\r\n'):lf(text)
// Portable CI needs only code, never the private PRE inventory/recovery export.
// Retain exact code-fixture and archived-migration hashes. The individual
// predecessor body hashes are also checked before any fixture can be restored.
export async function portableClaimEvidence(file=new URL('../fixtures/guest-claims016-code.json',import.meta.url)) {
 const text=lf(await readFile(file,'utf8'))
 assert.equal(createHash('sha256').update(text).digest('hex'),'b873f1a15d9b0fbd915c372798d4cbe14c4e95502f606ae9ffd4cf324afd5b82','Reviewed code-only fixture changed')
 const evidence=JSON.parse(text)
 assert.deepEqual(Object.keys(evidence).sort(),['description','functions','original','schemaVersion'])
 assert.equal(evidence.schemaVersion,1);assert.equal(evidence.functions.length,5)
 assert.equal(new Set(evidence.functions.map(f=>f.signature)).size,5)
 for(const f of evidence.functions){
  assert.deepEqual(Object.keys(f).sort(),['body_hash','definition','signature'])
  assert.match(f.signature,/^public\./);assert.match(f.definition,/^CREATE OR REPLACE FUNCTION public\./)
  const body=lf(f.definition).match(/AS \$function\$([\s\S]*)\$function\$/)?.[1]
  assert.notEqual(body,undefined)
  assert.equal(createHash('sha256').update(body).digest('hex'),f.body_hash,'Code-only predecessor hash changed')
 }
 assert.equal(createHash('sha256').update(evidence.original).digest('hex'),'c793bfc7f6d5913bc681d3220fc8c2de882b5aacaaf77b0f94e7e6717ba0ee12','Archived approved migration changed')
 return {functions:evidence.functions,original:evidence.original}
}
// Frozen, access-controlled production PRE export. No provider calls or credentials.
export async function productionClaimEvidence(file) {
 if(!file)return portableClaimEvidence()
 assert(file,'Pass --production-pre with the saved production PRE CSV')
 const bytes=await readFile(file)
 assert.equal(createHash('sha256').update(bytes).digest('hex'),'54ea9163ac826272a6da9bc95029e0c543e9408a4675a89d4ac99639cd9052ea','Reviewed production PRE export changed')
 const csv=bytes.toString('utf8').replace(/^\uFEFF/,''),rows=[]
 let row=[],field='',quoted=false
 for(let i=0;i<csv.length;i++){
  const char=csv[i]
  if(char==='"'){if(quoted&&csv[i+1]==='"'){field+='"';i++}else quoted=!quoted}
  else if(!quoted&&char===','){row.push(field);field=''}
  else if(!quoted&&(char==='\n'||char==='\r')){if(char==='\r'&&csv[i+1]==='\n')i++;row.push(field);if(row.some(Boolean))rows.push(row);row=[];field=''}
  else field+=char
 }
 if(field||row.length){row.push(field);rows.push(row)}
 assert.equal(quoted,false);assert.equal(rows.length,2);assert.deepEqual(rows[0],['guest_claim016_verification']);assert.equal(rows[1].length,1)
 const pre=JSON.parse(rows[1][0])
 assert.equal(pre.phase,'PRE');assert.equal(pre.server_version,'17.6');assert.equal(pre.exact_definitions_match,true)
 assert.equal(pre.claims.total,0);assert.equal(pre.new_function_name_count,0)
 const functions=pre.functions.filter(f=>f.exists)
 assert.equal(functions.length,5);assert.equal(pre.data_fingerprints.length,9);assert(pre.data_fingerprints.every(f=>f.complete))
 const original=await readFile(path.join(path.dirname(file),'migration-approved-source.sql'),'utf8')
 assert.equal(createHash('sha256').update(original).digest('hex'),'c793bfc7f6d5913bc681d3220fc8c2de882b5aacaaf77b0f94e7e6717ba0ee12','Archived approved migration changed')
 return {functions,original}
}
export async function restoreProductionPredecessors(db,evidence,style=null) {
 for(const f of evidence.functions){
  await db.query(style?lineStyle(f.definition,style):f.definition)
  const row=(await db.query("select encode(sha256(convert_to(replace(prosrc,E'\\r\\n',E'\\n'),'UTF8')),'hex') hash from pg_proc where oid=to_regprocedure($1)",[f.signature])).rows[0]
  assert.equal(row.hash,f.body_hash,'Restored production body must retain its approved normalized hash')
 }
}
