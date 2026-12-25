import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import cookieParser from 'cookie-parser'
import { randomUUID } from 'node:crypto'
import { createAuthConfig } from '../auth/config.js'
import { createSessionCookieValues,getAuthCookieNames } from '../auth/cookies.js'
import { requestContext,authErrorHandler,createRedactedErrorHandler } from '../middleware/authSecurity.js'
import { createWhatsAppAdminV1Router } from '../routes/whatsappAdminV1.js'
import { WhatsAppAdminService } from '../services/whatsappAdminService.js'

test('canonical cookie/Owner admission, CSRF, Origin, recent auth, private QR and fixed test action',async t=>{
  const config=createAuthConfig({NODE_ENV:'test',JWT_SECRET:'x'.repeat(48),CLIENT_ORIGIN:'http://localhost:5173'})
  const cookies=createSessionCookieValues(config),names=getAuthCookieNames(config),id=randomUUID()
  let role='administrator',permissions=['*'],recent=true,calls=[]
  const access='x.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.fixture'
  const cookie=Object.entries({access,refresh:'fixture',session:cookies.sessionHandle,csrf:cookies.csrfToken}).map(([k,v])=>names[k]+'='+v).join('; ')
  const runtime={config,repository:{},sessionService:{restore:async values=>{
    if(!values.accessToken)throw Object.assign(Error('Missing'),{code:'AUTH_REQUIRED'})
    return {identity:{id,assuranceLevel:'aal1'},record:{sessionClass:role,createdAt:new Date(Date.now()-(recent?0:3600000)).toISOString()}}
  }},adminAuthorization:{resolve:async()=>({permissions})}}
  const service={configured:true,gateway:async op=>op==='qr'?{image:'data:image/png;base64,RklY',expiresAt:Date.now()+45000}:{state:'connected',number:'12025550100',reconnects:0},rpc:async(...args)=>{calls.push(args);return {ok:true}}}
  const app=express();app.use(requestContext,cookieParser());app.use('/whatsapp',createWhatsAppAdminV1Router(runtime,service));app.use(authErrorHandler(config),createRedactedErrorHandler({error(){}}))
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)))
  const base='http://127.0.0.1:'+server.address().port+'/whatsapp',headers={Cookie:cookie,Origin:'http://localhost:5173','X-RF-CSRF':cookies.csrfToken,'Content-Type':'application/json'}
  const post=(body,patch={})=>fetch(base+'/action',{method:'POST',headers:{...headers,...patch},body:JSON.stringify(body)})
  assert.equal((await fetch(base+'/status')).status,401)
  role='customer';assert.equal((await fetch(base+'/status',{headers})).status,403);role='administrator'
  permissions=[];assert.equal((await fetch(base+'/status',{headers})).status,403);permissions=['*']
  const qr={action:'gateway',operation:'qr'}
  assert.equal((await post(qr,{'X-RF-CSRF':''})).status,403)
  assert.equal((await post(qr,{Origin:'https://evil.invalid'})).status,403)
  recent=false;assert.equal((await post(qr)).status,401);recent=true
  assert.equal(calls.length,0)
  const response=await post(qr);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store')
  assert.match((await response.json()).data.image,/^data:image\/png/);assert.equal(calls[0][0],'gateway');assert.equal(calls[0][1].actorId,id)
  assert.equal((await post({action:'test',id:randomUUID(),recipient:'arbitrary'})).status,400)
  assert.equal((await post({action:'test',id:randomUUID()})).status,200);assert.equal(calls.at(-1)[2].payload.recipient,'12025550100')
  assert.equal((await fetch(base+'/history?page=0',{headers})).status,400)
  assert.equal((await fetch(base+'/history?page=2',{headers})).status,200);assert.equal(calls.at(-1)[2].payload.page,2)
  let limited=false
  for(let i=0;i<65;i++){const r=await fetch(base+'/status',{headers});if(r.status===429){limited=true;break}}
  assert.equal(limited,true)
})
test('gateway proxy remains default disabled, requires remote HTTPS and never forwards private failures',async()=>{
  let fetches=0
  const env={WHATSAPP_INTEGRATION_ENABLED:'true',NODE_ENV:'production',WHATSAPP_GATEWAY_URL:'http://remote.invalid',WHATSAPP_GATEWAY_SECRET:'s'.repeat(32)}
  const service=new WhatsAppAdminService({env,fetcher:async()=>{fetches++;throw Error('PRIVATE_SECRET')}})
  await assert.rejects(service.gateway(),e=>e.code==='WHATSAPP_UNAVAILABLE'&&!e.message.includes('PRIVATE'));assert.equal(fetches,0)
  const disabled=new WhatsAppAdminService({env:{},fetcher:()=>assert.fail('disabled network')});assert.equal((await disabled.gateway()).state,'disabled')
  env.WHATSAPP_GATEWAY_URL='https://gateway.invalid'
  await assert.rejects(service.gateway(),e=>e.code==='WHATSAPP_UNAVAILABLE'&&!e.message.includes('PRIVATE'));assert.equal(fetches,1)
})

test('production HTTP is restricted to the exact container loopback base and retains bearer auth',async()=>{
  const env={NODE_ENV:'production',WHATSAPP_INTEGRATION_ENABLED:'true',WHATSAPP_GATEWAY_SECRET:'s'.repeat(32)}
  let calls=0
  const service=new WhatsAppAdminService({env,fetcher:async(url,options)=>{
    calls++
    assert.equal(url.href,'http://127.0.0.1:4188/status')
    assert.equal(options.headers.Authorization,'Bearer '+env.WHATSAPP_GATEWAY_SECRET)
    assert.equal(options.redirect,'error')
    return new Response(JSON.stringify({state:'disconnected',number:null,reconnects:0}))
  }})
  for(const base of ['http://127.0.0.1:4188','http://127.0.0.1:4188/']){
    env.WHATSAPP_GATEWAY_URL=base;assert.equal((await service.gateway()).state,'disconnected')
  }
  for(const base of ['http://localhost:4188','http://[::1]:4188','http://127.0.0.1:4189',
    'http://127.0.0.2:4188','http://2130706433:4188','http://127.0.0.1:4188/path',
    'http://127.0.0.1:4188/?x=1','http://user@127.0.0.1:4188','http://remote.invalid']){
    env.WHATSAPP_GATEWAY_URL=base;await assert.rejects(service.gateway())
  }
  assert.equal(calls,2)
})
