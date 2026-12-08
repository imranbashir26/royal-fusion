import assert from 'node:assert/strict'
import test from 'node:test'
import express from 'express'
import cookieParser from 'cookie-parser'
import {randomBytes} from 'node:crypto'
import {createAuthConfig} from '../auth/config.js'
import {setStateCookie} from '../auth/cookies.js'
import {createAuthRuntime} from '../auth/runtime.js'
import {InMemorySessionRepository} from '../services/sessionRepository.js'
import {createAuthV1Router} from '../routes/authV1.js'
import {claimBodyParser} from '../routes/guestOrderClaimsV1.js'
import {requestContext,createRedactedErrorHandler,createRedactedRequestLogger,authErrorHandler} from '../middleware/authSecurity.js'

async function listen(app,t){
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve))
 t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 return `http://127.0.0.1:${server.address().port}`
}

test('security acceptance: malformed JSON and unhandled HTTP errors cannot reflect credentials or provider diagnostics',async t=>{
 const secret=randomBytes(32).toString('hex'),events=[],logger={info:e=>events.push(e),error:e=>events.push(e)}
 const app=express();app.use(requestContext,createRedactedRequestLogger(logger),express.json({limit:'1kb'}))
 app.post('/fixture',(_req,res)=>res.json({ok:true}))
 app.get('/error/:status',req=>{throw Object.assign(Error('private provider '+secret),{status:Number(req.params.status)})})
 app.use(createRedactedErrorHandler(logger));const base=await listen(app,t)
 const malformed=await fetch(base+'/fixture',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"password":"'+secret+'",broken}'})
 assert.equal(malformed.status,400);assert(!JSON.stringify(await malformed.json()).includes(secret))
 assert.match(malformed.headers.get('cache-control')??'',/no-store/)
 for(const status of [400,403,413,415,500]){
  const response=await fetch(base+'/error/'+status);assert.equal(response.status,status)
  assert(!JSON.stringify(await response.json()).includes(secret));assert.match(response.headers.get('cache-control')??'',/no-store/)
 }
 const invalid=await fetch(base+'/error/302');assert.equal(invalid.status,500)
 assert(!JSON.stringify(events).includes(secret))
})

test('security acceptance: signed authentication callbacks keep all next destinations on the configured frontend origin',async t=>{
 const origin='https://shop.example.invalid',state='fixture-state',verifier='fixture-verifier'
 const config=createAuthConfig({NODE_ENV:'test',CLIENT_ORIGIN:origin,CUSTOMER_AUTH_PROVIDER:'supabase',ADMIN_AUTH_PROVIDER:'supabase',
  ENABLE_ADMIN_MFA:'false',AUTH_CSRF_SECRET:randomBytes(32).toString('hex'),AUTH_CALLBACK_URL:'http://127.0.0.1/api/v1/auth/verify/callback'})
 const identity={id:'00000000-0000-4000-8000-000000000301',email:'customer@example.invalid',emailVerified:true,assuranceLevel:'aal1'}
 const runtime=createAuthRuntime({config,repository:new InMemorySessionRepository(),gateway:{async verifyCode(input){
  assert.equal(input.codeVerifier,verifier);return {identity,accessToken:'fixture-access',refreshToken:'fixture-refresh',accessExpiresAt:'2030-01-01T00:00:00Z'}
 }}})
 const app=express();app.use(requestContext,cookieParser())
 app.get('/fixture-state',(_req,res)=>{setStateCookie(res,config,'verification',{state,codeVerifier:verifier});res.end()})
 app.use('/api/v1/auth',createAuthV1Router(runtime,{rateLimitOverrides:{verificationCallback:{limit:30}}}))
 app.use(authErrorHandler(config),createRedactedErrorHandler({error(){}}));const base=await listen(app,t)
 for(const next of ['/\t/attacker.example.invalid','/\n/attacker.example.invalid','/\r/attacker.example.invalid','//attacker.example.invalid','/\\attacker.example.invalid','https://attacker.example.invalid','/account?tab=orders','/reset-password']){
  const issued=await fetch(base+'/fixture-state'),cookie=issued.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')
  const query=new URLSearchParams({code:'fixture-code',state,next})
  const result=await fetch(base+'/api/v1/auth/verify/callback?'+query,{redirect:'manual',headers:{Cookie:cookie}})
  assert.equal(result.status,303);const destination=new URL(result.headers.get('location'))
  assert.equal(destination.origin,origin,next);assert(!destination.searchParams.has('code'))
  if(next==='/account?tab=orders')assert.equal(destination.pathname+destination.search,next)
 }
})

test('security acceptance: claim parser failures retain privacy headers before authentication middleware runs',async t=>{
 const app=express();app.use(requestContext);app.use('/claims',...claimBodyParser())
 app.post('/claims',(_req,res)=>res.json({ok:true}));const base=await listen(app,t)
 const secret=randomBytes(32).toString('hex')
 for(const [body,status] of [['{"claimToken":"'+secret+'",bad}',400],[JSON.stringify({claimToken:secret,padding:'x'.repeat(1200)}),413]]){
  const response=await fetch(base+'/claims',{method:'POST',headers:{'Content-Type':'application/json'},body})
  assert.equal(response.status,status);assert.match(response.headers.get('cache-control'),/no-store/)
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');assert(!JSON.stringify(await response.json()).includes(secret))
 }
})
