import {Router,json} from 'express'
import rateLimit,{ipKeyGenerator} from 'express-rate-limit'
import {createHash} from 'node:crypto'
import {z} from 'zod'
import {requireAuthenticatedCsrf,sendCode} from '../middleware/authSecurity.js'
import {AUTH_ERROR_CODES} from '../auth/contracts.js'
import {GuestOrderClaimService,GuestClaimError} from '../services/guestOrderClaimService.js'

// Mounted inside the existing Origin/authenticated verified-customer boundary.
export const claimBodyParser=()=>[(_req,res,next)=>{
 res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});next()
},json({limit:'1kb'}),(error,req,res,next)=>{
 if(error?.type==='entity.parse.failed'||error?.type==='entity.too.large')return res.status(error.status??400).json({error:{code:'CLAIM_INVALID',message:'The order claim is invalid or unavailable.',requestId:req.requestId}})
 next(error)
}]
export function createGuestOrderClaimsV1Router(runtime,{client=runtime.repository.client,service,accountLimit=10,signalLimit=5,ipLimit=30}={}){
 const router=Router(),claims=service??new GuestOrderClaimService(client,{enabled:runtime.config.guestOrderLinkingEnabled})
 const fail=(req,res)=>sendCode(res,AUTH_ERROR_CODES.RATE_LIMITED,req.requestId)
 router.use((_req,res,next)=>{res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});next()})
 router.get('/',(_req,res)=>res.json({data:{enabled:claims.enabled===true}}))
 const ip=rateLimit({windowMs:3600000,limit:ipLimit,standardHeaders:true,legacyHeaders:false,handler:fail})
 const account=rateLimit({windowMs:3600000,limit:accountLimit,standardHeaders:true,legacyHeaders:false,keyGenerator:req=>req.auth.identity.id+':'+ipKeyGenerator(req.ip),handler:fail})
 const signal=rateLimit({windowMs:86400000,limit:signalLimit,standardHeaders:true,legacyHeaders:false,
  keyGenerator:req=>createHash('sha256').update('rf:claim-signal:'+req.body.claimToken).digest('hex'),handler:fail})
 const schema=z.object({claimToken:z.string().regex(/^[0-9a-f]{64}$/)}).strict()
 router.post('/',requireAuthenticatedCsrf(runtime.config),ip,account,(req,res,next)=>{
  if(!req.is('application/json')||Object.keys(req.query).length||!schema.safeParse(req.body).success){return res.status(400).json({error:{code:'CLAIM_INVALID',message:'The order claim is invalid or unavailable.',requestId:req.requestId}})}
  next()
 },signal,async(req,res,next)=>{
  try{const data=await claims.claim(req.body.claimToken,req.auth.identity,req.requestId);res.json({data,meta:{requestId:req.requestId}})}
  catch(error){if(error instanceof GuestClaimError)return res.status(error.status).json({error:{code:error.code,message:error.message,requestId:req.requestId}});next(error)}
  finally{if(req.body)delete req.body.claimToken}
 })
 return router
}
