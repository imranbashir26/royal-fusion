import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import cookieParser from 'cookie-parser'
import express from 'express'
import test, { after } from 'node:test'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../auth/cookies.js'
import { authErrorHandler, requestContext } from '../middleware/authSecurity.js'
import { createAdminSettingsV1Router } from '../routes/settingsV1.js'
import { projectionKeys, settingProjection } from '../../../shared/storeSettings.js'

const origin='https://shop.example.invalid'
const config=createAuthConfig({NODE_ENV:'test',CLIENT_ORIGIN:origin,AUTH_CSRF_SECRET:'settings-contract-secret-1234567890',
  ADMIN_AUTH_PROVIDER:'prototype',CUSTOMER_AUTH_PROVIDER:'prototype',ENABLE_ADMIN_MFA:'false'})
const names=getAuthCookieNames(config),servers=[]
after(async()=>Promise.all(servers.map(server=>new Promise(resolve=>server.close(resolve)))))
const clone=v=>structuredClone(v)
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex')
class Query {
  constructor(db,table){this.db=db;this.table=table;this.filters=[]}
  select(){return this}
  eq(k,v){this.filters.push(r=>r[k]===v);return this}
  in(k,v){this.filters.push(r=>v.includes(r[k]));return this}
  limit(){return this}
  maybeSingle(){return Promise.resolve({data:clone(this.db[this.table].find(r=>this.filters.every(f=>f(r)))??null),error:null})}
  then(resolve,reject){return Promise.resolve({data:clone(this.db[this.table].filter(r=>this.filters.every(f=>f(r)))),error:null}).then(resolve,reject)}
}
async function start(mode='ready'){
  const db={site_settings:[{id:'site',settings:{footerDescription:'Original footer.',contactReceiverEmail:'private@example.com',apiSecret:'never-expose'},
    homepage:{},shipping:{defaultShippingFee:200,freeShippingAbove:5000},payments:[
      {name:'Cash on Delivery',active:true,privateAccount:'never-expose'},{name:'Bank Transfer',active:true}]}],
    public_site_settings:[{key:'settings',active:true,value:{footerDescription:'Original footer.',unknownPrivate:'never-expose'}},
      {key:'shipping',active:true,value:{defaultShippingFee:200,freeShippingAbove:5000}},
      {key:'payments',active:true,value:[{name:'Cash on Delivery',active:true},{name:'Bank Transfer',active:true}]},
      {key:'commerce',active:true,value:{announcementEnabled:false}}],audit:[]}
  const api={db,mode,calls:[],reads:[],writerError:null,beforeWrite:null}
  api.revision=()=>({site:hash(db.site_settings[0]),public:Object.fromEntries(projectionKeys.map(k=>[k,db.public_site_settings.find(r=>r.key===k)?hash(db.public_site_settings.find(r=>r.key===k)):null]))})
  const client={from:table=>{api.reads.push(table);assert.ok(['site_settings','public_site_settings','shipping_methods','shipping_rates'].includes(table),'No direct write or audit path');return new Query(db,table)},
    rpc:async(name,args)=>{
      api.calls.push({name,args:clone(args)})
      if(name==='settings_snapshot_014'){
        if(api.mode==='snapshotTransport')throw Error('private provider detail never-expose')
        if(api.mode==='missing')return {error:{code:'PGRST202',message:'private provider detail never-expose'}}
        const data={...clone(db.site_settings[0]),publicRows:clone(db.public_site_settings),revision:api.revision(),contractVersion:14}
        if(api.mode==='badSnapshot')data.revision={site:'invented'}
        return {data,error:null}
      }
      assert.equal(name,'update_site_settings_section')
      assert.deepEqual(Object.keys(args).sort(),['p_section','p_patch','p_expected_revision','p_actor_id','p_request_id'].sort())
      assert.equal(args.p_actor_id,'manager');assert.match(args.p_request_id,/^req_/)
      if(api.writerError)return {error:{...api.writerError,details:'never-expose'}}
      api.beforeWrite?.()
      if(JSON.stringify(api.revision())!==JSON.stringify(args.p_expected_revision))return {error:{code:'40001',message:'RF_SETTINGS_STALE_REVISION'}}
      const before=JSON.stringify(db)
      if(args.p_section==='payments'){
        for(const p of args.p_patch)Object.assign(db.site_settings[0].payments.find(x=>x.name===p.name),{active:p.active})
      }else Object.assign(db.site_settings[0][args.p_section],args.p_patch)
      const projected={}
      if(args.p_section==='payments')projected.payments=args.p_patch
      else for(const [k,v] of Object.entries(args.p_patch)){
        const target=args.p_section==='homepage'?['homepage',k]:settingProjection[k]
        if(target){projected[target[0]]??={};projected[target[0]][target[1]]=v}
      }
      for(const [k,patch] of Object.entries(projected)){
        let row=db.public_site_settings.find(r=>r.key===k)
        if(!row){row={key:k,value:{},active:true};db.public_site_settings.push(row)}
        row.value=k==='payments'?clone(patch):{...row.value,...patch}
      }
      const changed=before!==JSON.stringify(db),auditId=changed?randomUUID():null
      if(changed){db.site_settings[0].updated_at=new Date(Date.now()+api.calls.length).toISOString();db.audit.push({id:auditId,actor:args.p_actor_id,request:args.p_request_id,keys:Object.keys(args.p_patch)})}
      if(api.mode==='lostResponse')throw Error('private provider never-expose')
      return {data:{contractVersion:14,section:args.p_section,changed,revision:api.revision(),auditId,requestId:args.p_request_id,updatedAt:new Date().toISOString()},error:null}
    }}
  const runtime={config,repository:{client},sessionService:{restore:async({accessToken})=>{
    if(!accessToken)throw Object.assign(Error('Authentication required'),{code:'AUTH_REQUIRED'})
    return {record:{sessionClass:'administrator',mfaAssurance:'aal2'},identity:{id:accessToken,assuranceLevel:'aal2'}}
  }},adminAuthorization:{resolve:async id=>({userId:id,permissions:id==='manager'?['settings.manage']:[]})}}
  const app=express();app.use(requestContext,express.json(),cookieParser())
  app.use('/api/v1/admin/settings',createAdminSettingsV1Router(runtime,{client,logger:{warn(){assert.fail('No duplicate best-effort audit')}}}))
  app.use(authErrorHandler(config));app.use((_error,req,res,_next)=>res.status(500).json({error:{code:'UNEXPECTED',requestId:req.requestId}}))
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));servers.push(server)
  api.base=`http://127.0.0.1:${server.address().port}/api/v1/admin/settings`;return api
}
async function request(api,path='',{method='GET',actor='manager',body,csrf=true,requestOrigin=origin}={}){
  const headers={'Content-Type':'application/json','X-Request-ID':'untrusted-client-id'}
  if(actor){const token=getSessionCsrfToken('handle',config);headers.Cookie=`${names.access}=${actor}; ${names.refresh}=refresh; ${names.session}=handle; ${names.csrf}=${token}`;if(csrf)headers['X-RF-CSRF']=token}
  if(method!=='GET'&&requestOrigin)headers.Origin=requestOrigin
  const r=await fetch(api.base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)})
  return {status:r.status,body:await r.json()}
}
const put=(api,section,patch,options={})=>request(api,'/'+section,{method:'PUT',body:{patch,expectedRevision:api.revision()},...options})

test('settings guard retains authentication, RBAC, Origin and CSRF checks',async()=>{
  const api=await start()
  assert.equal((await request(api,'',{actor:null})).status,401)
  assert.equal((await request(api,'',{actor:'denied'})).status,403)
  for(const options of [{actor:'denied'},{csrf:false},{requestOrigin:'https://evil.invalid'}])assert.equal((await put(api,'settings',{footerDescription:'Allowed short copy.'},options)).status,403)
  assert.equal(api.calls.length,0)
})

test('authoritative shipping read is protected, read-only and does not use display-only fees',async()=>{
  const api=await start()
  api.db.shipping_methods=[{code:'standard-pakistan',name:'Standard delivery - Pakistan',base_fee:200,free_shipping_threshold:5000,active:true,display_order:0,secret:'never-expose'}]
  api.db.shipping_rates=[]
  api.db.site_settings[0].shipping.defaultShippingFee=999
  assert.equal((await request(api,'/shipping-configuration',{actor:null})).status,401)
  assert.equal((await request(api,'/shipping-configuration',{actor:'denied'})).status,403)
  const r=await request(api,'/shipping-configuration')
  assert.equal(r.status,200);assert.equal(r.body.data.methods[0].fee,200)
  assert.equal(r.body.data.methods[0].freeShippingThreshold,5000);assert.equal(r.body.data.rateCount,0)
  assert.equal(JSON.stringify(r.body).includes('never-expose'),false);assert.equal(api.calls.length,0);assert.equal(api.db.audit.length,0)
  api.db.shipping_methods[0].base_fee=null
  assert.equal((await request(api,'/shipping-configuration')).status,500)
  api.db.shipping_methods[0].base_fee=200;api.db.shipping_rates=Array.from({length:501},(_,i)=>({id:String(i)}))
  assert.equal((await request(api,'/shipping-configuration')).status,500)
  assert.equal(api.calls.length,0);assert.equal(api.db.audit.length,0)
})
test('snapshot is consistent, filtered, revision-bound and contains no private metadata',async()=>{
  const api=await start()
  api.db.public_site_settings.push({key:'homepage',active:true,value:{primaryCtaLink:'https://user:never-expose@example.com/shop'}})
  const r=await request(api)
  assert.equal(r.status,200);assert.deepEqual(r.body.data.revision,api.revision());assert.equal(r.body.data.writeAccess.enabled,true)
  assert.equal(r.body.data.settings.contactReceiverEmail,'private@example.com')
  assert.equal(JSON.stringify(r.body).includes('never-expose'),false)
  assert.equal(JSON.stringify(r.body.data.validationContext).includes('private@example.com'),false)
  assert.deepEqual(api.calls.map(x=>x.name),['settings_snapshot_014']);assert.equal(api.reads.length,0)
})
test('successful guarded write uses trusted identity/request, original token, and one RPC audit',async()=>{
  const api=await start(),original=api.revision(),beforeShipping=clone(api.db.site_settings[0].shipping),beforePayments=clone(api.db.site_settings[0].payments)
  const r=await put(api,'settings',{footerDescription:'A considered Royal Fusion fragrance.'})
  assert.equal(r.status,200);assert.notDeepEqual(r.body.data.revision,original)
  assert.deepEqual(api.calls[1].args.p_expected_revision,original)
  assert.equal(api.calls[1].args.p_actor_id,'manager');assert.notEqual(api.calls[1].args.p_request_id,'untrusted-client-id')
  assert.equal(api.db.audit.length,1);assert.equal(api.db.site_settings[0].settings.apiSecret,'never-expose')
  assert.deepEqual(api.db.site_settings[0].shipping,beforeShipping);assert.deepEqual(api.db.site_settings[0].payments,beforePayments)
  assert.equal(api.reads.length,0);assert.equal(api.calls.filter(x=>x.name==='settings_snapshot_014').length,1)
})
test('confirmed no-op keeps its revision and does not fabricate an audit event',async()=>{
  const api=await start(),before=clone(api.db),revision=api.revision()
  const r=await put(api,'settings',{footerDescription:'Original footer.'})
  assert.equal(r.status,200);assert.equal(r.body.data.changed,false);assert.deepEqual(r.body.data.revision,revision)
  assert.deepEqual(api.db,before);assert.equal(r.body.data.auditId,null)
})
test('missing Release 014 keeps legacy reads working without any writable revision',async()=>{
  for(const mode of ['missing','snapshotTransport']){
  const api=await start(mode),r=await request(api)
  assert.equal(r.status,200);assert.equal(r.body.data.revision,null);assert.equal(r.body.data.writeAccess.enabled,false)
  assert.equal(r.body.data.settings.footerDescription,'Original footer.')
  assert.equal(JSON.stringify(r.body).includes('never-expose'),false)
  const before=clone(api.db);assert.equal((await put(api,'settings',{footerDescription:'Must not save'})).status,503)
  assert.deepEqual(api.db,before);assert.equal(api.calls.some(x=>x.name==='update_site_settings_section'),false)
  }
})
test('strict envelope rejects missing/malformed revisions, identity injection and legacy bodies',async()=>{
  const api=await start()
  assert.equal((await request(api,'/settings',{method:'PUT',body:{footerDescription:'Old format'}})).status,428)
  for(const body of [{patch:{footerDescription:'Text'},expectedRevision:null},{patch:{footerDescription:'Text'},expectedRevision:api.revision(),actorId:'spoof'},
    {patch:{footerDescription:'Text'},expectedRevision:{...api.revision(),extra:true}}])assert.equal((await request(api,'/settings',{method:'PUT',body})).status,400)
  assert.equal(api.calls.length,0)
})
test('stale snapshots and writer races fail without fetching replacement tokens or retrying',async()=>{
  const api=await start(),stale=api.revision();api.db.site_settings[0].settings.footerDescription='External update'
  assert.equal((await put(api,'settings',{footerDescription:'Overwrite?'},{body:{patch:{footerDescription:'Overwrite?'},expectedRevision:stale}})).status,409)
  assert.equal(api.calls.length,1);assert.equal(api.db.audit.length,0)
  api.calls=[];api.beforeWrite=()=>{api.db.site_settings[0].settings.external='new revision'}
  assert.equal((await put(api,'settings',{footerDescription:'Concurrent overwrite?'})).status,409)
  assert.equal(api.calls.length,2);assert.equal(api.db.audit.length,0)
})
test('lock conflicts, unavailable writer and ambiguous transport outcomes are sanitized',async()=>{
  for(const [code,message,status,expected] of [['40001','RF_SETTINGS_PROJECTION_WRITE_CONFLICT',409,'SETTINGS_LOCK_CONFLICT'],
    ['55P03','private provider',409,'SETTINGS_LOCK_CONFLICT'],['PGRST202','private provider',503,'SETTINGS_RELEASE_UNAVAILABLE'],
    ['42501','private provider',403,'SETTINGS_WRITE_DENIED'],['22023','private provider',400,'INVALID_SETTINGS_REQUEST'],['XX000','private provider',503,'SETTINGS_UPDATE_UNCONFIRMED']]){
    const api=await start();api.writerError={code,message};const before=clone(api.db)
    const r=await put(api,'settings',{footerDescription:'Safe short text.'})
    assert.equal(r.status,status);assert.equal(r.body.error.code,expected);assert.deepEqual(api.db,before)
    assert.equal(JSON.stringify(r.body).includes('private provider'),false);assert.equal(JSON.stringify(r.body).includes('never-expose'),false)
    assert.equal(api.calls.length,2)
  }
  const api=await start('lostResponse'),r=await put(api,'settings',{footerDescription:'Committed but unconfirmed.'})
  assert.equal(r.status,503);assert.equal(r.body.error.code,'SETTINGS_UPDATE_UNCONFIRMED');assert.equal(api.db.audit.length,1);assert.equal(api.calls.length,2)
})
test('read-only/ineffective fields and shipping writes are rejected before mutation',async()=>{
  const api=await start()
  for(const [section,patch] of [['settings',{logo:'/logo.webp'}],['settings',{brandName:'A new brand'}],['settings',{currency:'PKR'}],
    ['settings',{copyrightText:'New copyright'}],['settings',{contactReceiverEmail:'staff@example.com'}],['settings',{bankInstructions:'Unsupported'}],
    ['homepage',{heroImage:'https://cdn.example.com/picture.webp'}],['homepage',{bestSellerProductIds:[]}],['homepage',{collectionTitle:'Unused'}]])assert.equal((await put(api,section,patch)).status,400)
  assert.equal((await put(api,'shipping',{defaultShippingFee:0})).status,409);assert.equal(api.calls.length,0)
})
test('effective announcement validation merges unchanged values before accepting a CTA',async()=>{
  const api=await start();const c=api.db.public_site_settings.find(x=>x.key==='commerce')
  c.value={announcementEnabled:true,announcementText:'Free shipping on eligible orders'}
  const r=await put(api,'settings',{announcementCtaLabel:'Shop',announcementCtaUrl:'/shop'})
  assert.equal(r.status,400);assert.ok(r.body.error.fieldErrors.announcementText);assert.equal(api.db.audit.length,0)
  assert.equal((await put(api,'settings',{announcementEnabled:false})).status,200)
})
test('unsupported URLs, merged CTA destinations, line budgets and malformed snapshots fail safely',async()=>{
  const api=await start()
  for(const [section,patch] of [['settings',{whatsappNumber:'123'}],['settings',{googleMapsUrl:'https://evil.invalid/maps'}],
    ['settings',{instagramLink:'https://user:password@instagram.com/profile'}],['settings',{footerDescription:'W'.repeat(150)}],
    ['homepage',{heroHeading:'W'.repeat(35)}],['homepage',{secondaryCtaLink:''}],['homepage',{heroSubtitle:'Too\nmany\nforced lines'}]]){
    assert.equal((await put(api,section,patch)).status,400)
  }
  assert.equal(api.db.audit.length,0)
  api.mode='badSnapshot';assert.equal((await request(api)).status,503)
})
test('sparse homepage changes preserve omitted keys and do not write campaign data',async()=>{
  const api=await start(),r=await put(api,'homepage',{heroSubtitle:'Distinctive scents for every occasion.'})
  assert.equal(r.status,200)
  assert.deepEqual(api.db.site_settings[0].homepage,{heroSubtitle:'Distinctive scents for every occasion.'})
  assert.deepEqual(api.db.public_site_settings.find(x=>x.key==='homepage').value,{heroSubtitle:'Distinctive scents for every occasion.'})
  assert.equal(api.calls.some(c=>c.name.includes('promotion')),false)
})
