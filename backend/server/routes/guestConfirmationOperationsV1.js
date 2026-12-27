import {Router} from 'express'
import rateLimit from 'express-rate-limit'
import {z} from 'zod'
import {createAdminIdentity,createOriginGuard,requireAuthenticatedCsrf,requireRecentAuthentication,sendCode} from '../middleware/authSecurity.js'
import {AUTH_ERROR_CODES} from '../auth/contracts.js'
import {ConfirmationError} from '../services/guestConfirmationCrypto.js'

export function createGuestConfirmationOperationsV1Router(runtime,service,viewService){
 const router=Router()
 router.use((_req,res,next)=>{res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'});next()})
 router.use(createAdminIdentity(runtime))
 router.use((req,res,next)=>req.administrator.permissions.includes('*')?next():sendCode(res,AUTH_ERROR_CODES.PERMISSION_DENIED,req.requestId))
 router.get('/',(_req,res)=>res.json({data:service.status}))
 const body=z.object({id:z.string().uuid(),revision:z.string().regex(/^(0|[1-9][0-9]{0,18})$/).refine(v=>BigInt(v)<=9223372036854775807n),
  action:z.enum(['inspect','resume','confirm_accepted','abandon']),providerId:z.string().uuid().nullable().optional()}).strict()
 router.post('/recovery',createOriginGuard(runtime.config),requireAuthenticatedCsrf(runtime.config),requireRecentAuthentication(runtime.config),
  rateLimit({windowMs:60000,limit:10,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
   const r=body.safeParse(req.body)
   if(!r.success||Object.keys(req.query).length||(r.data.action==='confirm_accepted')!==Boolean(r.data.providerId))return res.status(400).json({error:{code:'CONFIRMATION_INVALID_REQUEST',message:'Check the recovery request.',requestId:req.requestId}})
   try{const data=await service.recover(r.data,{actorId:req.administrator.userId,requestId:req.requestId});res.json({data})}
   catch(error){const code=error instanceof ConfirmationError?error.code:'CONFIRMATION_UNAVAILABLE'
    res.status(code==='OUTBOX_PERMISSION_DENIED'?403:['OUTBOX_STALE','OUTBOX_STALE_LEASE','OUTBOX_LEASE_ACTIVE','OUTBOX_RECOVERY_NOT_ALLOWED'].includes(code)?409:503)
     .json({error:{code,message:'Recovery could not be completed. Reconcile the saved state before retrying.',requestId:req.requestId}})}
  })
 if(viewService)router.post('/view-access/revoke',createOriginGuard(runtime.config),requireAuthenticatedCsrf(runtime.config),requireRecentAuthentication(runtime.config),
  rateLimit({windowMs:60000,limit:10,standardHeaders:true,legacyHeaders:false}),async(req,res)=>{
   const input=z.object({orderId:z.string().uuid()}).strict().safeParse(req.body)
   if(!input.success||Object.keys(req.query).length)return res.status(400).json({error:{code:'VIEW_INVALID_REQUEST',message:'Please check your request.'}})
   try{await viewService.revoke(input.data.orderId,req.administrator.userId,req.requestId);res.json({data:{revoked:true}})}
   catch{res.status(503).json({error:{code:'VIEW_UNAVAILABLE',message:'Revocation could not be confirmed. Reconcile before retrying.'}})}
  })
 return router
}
