import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import cookieParser from 'cookie-parser'
import {readFile} from 'node:fs/promises'
import {createAuthConfig} from '../auth/config.js'
import {getAuthCookieNames,getSessionCsrfToken} from '../auth/cookies.js'
import {requestContext,authErrorHandler} from '../middleware/authSecurity.js'
import {createAdminPhase3V1Router} from '../routes/adminPhase3V1.js'
import {createSeoDiscovery} from '../services/seoV1Service.js'
import {AuthSessionError} from '../services/authSessionService.js'
import {actor,origin,copy,snapshot,mutation} from './support/seoFixture.js'

const config=createAuthConfig({NODE_ENV:'test',CLIENT_ORIGIN:origin,AUTH_CSRF_SECRET:'seo-adapter-test-secret-123456789012345678',ADMIN_AUTH_PROVIDER:'prototype',CUSTOMER_AUTH_PROVIDER:'prototype',ENABLE_ADMIN_MFA:'false'})
const names=getAuthCookieNames(config),session={sessionClass:'administrator',mfaAssurance:'aal2',csrfSecret:'fixture-session-secret'}
const csrf=getSessionCsrfToken('fixture-session',config)
function source(){
  const state={snapshot:snapshot(),calls:[],reads:0,audits:0,discover:true,readError:null,writeError:null,throwWrite:false,malformRead:null,malformWrite:null}
  return {state,async rpc(name,args){state.calls.push({name,args:copy(args)})
    if(name==='seo_snapshot_015'){if(state.readError)return{error:state.readError};return{data:state.malformRead??copy(state.snapshot)}}
    if(name==='update_seo_page_015'){if(state.throwWrite)throw Error('PRIVATE_PROVIDER_DETAIL');if(state.writeError)return{error:state.writeError};const before=state.snapshot.pages.find(p=>p.pageKey===args.p_page_key)
      const result=mutation(before,args.p_patch,args.p_request_id);state.snapshot.pages=state.snapshot.pages.map(p=>p.pageKey===result.pageKey?copy(result.page):p);return{data:state.malformWrite?.(result)??result}}
    throw Error('Unexpected RPC')
  },from(table){assert.equal(table,'seo_settings');state.reads++;return{select(){return this},range:async()=>({data:[]}),insert(){throw Error('DIRECT_WRITE')},update(){throw Error('DIRECT_WRITE')}}}}
}
async function start(t,client=source(),options={}){
  const runtime={config,repository:{client},sessionService:{restore:async({accessToken})=>{if(!accessToken)throw new AuthSessionError('AUTH_REQUIRED');return{record:session,identity:{id:accessToken==='owner'?actor:'22222222-2222-4222-8222-222222222222',assuranceLevel:'aal2'}}}},
    adminAuthorization:{resolve:async id=>({userId:id,permissions:id===actor?['*']:[]})}}
  const app=express();app.use(requestContext,cookieParser());app.use('/api/v1/admin/seo',createAdminPhase3V1Router(runtime,'seo',{client,seoDiscovery:async()=>{if(options.discoveryError)throw options.discoveryError;return client.state.discover}}));app.use(authErrorHandler(config))
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)))
  const base=`http://127.0.0.1:${server.address().port}/api/v1/admin/seo`
  const request=async(method='GET',body,path='',token='owner',extra={})=>{
    const response=await fetch(base+path,{method,headers:{Origin:origin,'Content-Type':'application/json','X-Request-ID':'forged-client-request',
      Cookie:token?`${names.access}=${token}; ${names.refresh}=fixture-refresh; ${names.session}=fixture-session; ${names.csrf}=${csrf}`:'',...(method==='GET'?{}:{'X-RF-CSRF':csrf}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})})
    return{status:response.status,cache:response.headers.get('cache-control'),body:await response.json()}
  }
  return{client,request}
}
test('authorized GET validates all six pages; PUT binds trusted actor/origin/request and original revision',async t=>{
  const {client,request}=await start(t),loaded=await request();assert.equal(loaded.status,200);assert.equal(loaded.cache,'no-store');assert.equal(loaded.body.data.pages.length,6)
  const revision=loaded.body.data.pages[0].revision,result=await request('PUT',{patch:{title:' Owner title '},expectedRevision:revision},'/home')
  assert.equal(result.status,200);assert.equal(result.body.data.page.readOnly.active,false)
  const writes=client.state.calls.filter(c=>c.name==='update_seo_page_015');assert.equal(writes.length,1)
  assert.deepEqual(writes[0].args,{p_page_key:'home',p_patch:{title:'Owner title'},p_expected_revision:revision,p_actor_id:actor,p_request_id:result.body.data.requestId,p_canonical_origin:origin})
  assert.notEqual(writes[0].args.p_request_id,'forged-client-request');assert.equal(client.state.reads,0);assert.equal(client.state.audits,0)
})
test('authentication/RBAC/CSRF/Origin and strict envelopes reject before any SEO operation',async t=>{
  const {client,request}=await start(t),revision=client.state.snapshot.pages[0].revision
  assert.equal((await request('GET',undefined,'','denied')).status,403)
  assert.equal((await request('GET',undefined,'','')).status,401)
  const body={patch:{title:'X'},expectedRevision:revision}
  assert.equal((await request('PUT',body,'/home','owner',{'X-RF-CSRF':'bad'})).status,403)
  assert.equal((await request('PUT',body,'/home','owner',{Origin:'https://evil.invalid'})).status,403)
  for(const input of [{patch:{title:'X'}},{...body,actorId:actor},{...body,requestId:'forged'},{...body,canonicalOrigin:'https://evil.invalid'},{patch:{ogImage:'https://example.com/image'},expectedRevision:revision},{patch:{active:true},expectedRevision:revision},{...body,expectedRevision:null}])assert.equal((await request('PUT',input,'/home')).status,400)
  assert.equal((await request('PUT',body,'/privacy-policy')).status,400);assert.equal(client.state.calls.length,0)
})
test('only confirmed missing RPC permits authorized read-only fallback with null revisions',async t=>{
  const {client,request}=await start(t);client.state.discover=false
  let result=await request();assert.equal(result.status,200);assert.equal(result.body.data.writeAccess.enabled,false);assert(result.body.data.pages.every(p=>p.revision===null));assert.equal(client.state.reads,1)
  const revision=snapshot().pages[0].revision;assert.equal((await request('PUT',{patch:{title:'X'},expectedRevision:revision},'/home')).body.error.code,'SEO_RELEASE_UNAVAILABLE');assert.equal(client.state.calls.length,0)
  client.state.discover=true;client.state.readError={code:'PGRST202'};result=await request();assert.equal(result.body.data.writeAccess.enabled,false)
})
test('authorization, unexpected provider errors and malformed snapshots never fall back',async t=>{
  for(const code of ['42501','PGRST301','XX000']){const client=source();client.state.readError={code,message:'PRIVATE_PROVIDER_DETAIL'};const {request}=await start(t,client);const result=await request();assert.equal(result.status,code==='42501'?403:503);assert.equal(client.state.reads,0);assert(!JSON.stringify(result).includes('PRIVATE_PROVIDER_DETAIL'))}
  for(const change of [s=>s.pages.pop(),s=>s.pages.reverse(),s=>s.pages[0].revision.token='forged',s=>s.pages[0].readOnly.active=true,s=>s.pages[0].metadata.private='PRIVATE',s=>s.canonicalOrigin='https://evil.invalid']){
    const client=source(),bad=snapshot();change(bad);client.state.malformRead=bad;const {request}=await start(t,client);assert.equal((await request()).body.error.code,'SEO_RESPONSE_INVALID');assert.equal(client.state.reads,0)
  }
  const client=source(),{request}=await start(t,client,{discoveryError:Error('PRIVATE')});assert.equal((await request()).status,503);assert.equal(client.state.calls.length,0);assert.equal(client.state.reads,0)
})
test('stale revisions are never rebased and mutation errors never retry or directly write',async t=>{
  for(const [error,expected] of [[{code:'40001'},'SEO_CONFLICT'],[{code:'55P03'},'SEO_CONFLICT'],[{code:'40P01'},'SEO_CONFLICT'],[{code:'PGRST202'},'SEO_RELEASE_UNAVAILABLE'],[{code:'42501'},'SEO_PERMISSION_DENIED'],[{code:'55000'},'SEO_UPDATE_REJECTED'],[{code:'',message:'fetch failed'},'SEO_UPDATE_UNCONFIRMED']]){
    const client=source();client.state.writeError=error;const{request}=await start(t,client);const result=await request('PUT',{patch:{title:'X'},expectedRevision:client.state.snapshot.pages[0].revision},'/home')
    assert.equal(result.body.error.code,expected);assert.equal(client.state.calls.filter(x=>x.name==='update_seo_page_015').length,1);assert.equal(client.state.reads,0)
  }
  const client=source(),{request}=await start(t,client),old=copy(client.state.snapshot.pages[0].revision)
  client.state.snapshot.pages[0]=mutation(client.state.snapshot.pages[0],{title:'Another save'}).page
  assert.equal((await request('PUT',{patch:{description:'Draft'},expectedRevision:old},'/home')).status,409)
  assert.equal(client.state.calls.filter(x=>x.name==='update_seo_page_015').length,0)
})
test('unresolved transport and malformed acknowledgements are unconfirmed, never replayed',async t=>{
  for(const change of [null,r=>({...r,auditId:null}),r=>({...r,page:{...r.page,readOnly:{...r.page.readOnly,active:true}}}),r=>({...r,requestId:'forged'}),r=>({...r,page:{...r.page,metadata:{...r.page.metadata,title:'Wrong'}}})]){
    const client=source();if(change)client.state.malformWrite=change;else client.state.throwWrite=true
    const{request}=await start(t,client);const result=await request('PUT',{patch:{title:'X'},expectedRevision:client.state.snapshot.pages[0].revision},'/home')
    assert.equal(result.body.error.code,'SEO_UPDATE_UNCONFIRMED');assert.equal(client.state.calls.filter(x=>x.name==='update_seo_page_015').length,1)
  }
})
test('service REST discovery is GET-only and never downgrades an authentication or malformed response',async()=>{
  const env={SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SECRET_KEY:'fixture-server-only'},calls=[]
  const discover=createSeoDiscovery(env,async(url,options)=>{calls.push(options);return new Response(JSON.stringify({paths:{'/rpc/seo_snapshot_015':{},'/rpc/update_seo_page_015':{}}}))})
  assert.equal(await discover(),true);assert.equal(calls[0].method,'GET');assert.equal(calls[0].headers.apikey,'fixture-server-only')
  assert.equal(await createSeoDiscovery(env,async()=>new Response(JSON.stringify({paths:{}})))(),false)
  for(const response of [new Response('{}',{status:403}),new Response('invalid'),new Response(JSON.stringify({paths:[]}))])await assert.rejects(createSeoDiscovery(env,async()=>response)(),/unavailable/i)
})
test('legacy resource mutations are retired; modern SEO service has no direct writes or audit insertion',async()=>{
  const legacy=await readFile(new URL('../routes/admin.js',import.meta.url),'utf8'),service=await readFile(new URL('../services/seoV1Service.js',import.meta.url),'utf8')
  assert.match(legacy,/mode === 'write' && normalizeResource\(req.params.resource\) === 'seo'[\s\S]*?status\(410\)/)
  assert.doesNotMatch(service,/\.insert\(|\.update\(|admin_audit_logs/)
})
