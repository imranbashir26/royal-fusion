import {Router,json} from 'express'
import rateLimit from 'express-rate-limit'
import {createOriginGuard} from '../middleware/authSecurity.js'

const base='/api/v1/public/order-view'
export const viewCookieName='__Secure-rf-guest-view'
export const viewHeaders=(_req,res,next)=>{res.set({'Cache-Control':'private, no-store','CDN-Cache-Control':'no-store','Vercel-CDN-Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'});next()}
export function createGuestOrderViewsV1Router(runtime,service){
 const router=Router(),unavailable=res=>res.status(404).json({error:{code:'VIEW_UNAVAILABLE',message:'This private link is unavailable. Request a fresh link or contact order support.'}})
 router.use(viewHeaders)
 router.use(rateLimit({windowMs:3600000,limit:120,standardHeaders:true,legacyHeaders:false,handler:(_req,res)=>res.status(429).json({error:{code:'VIEW_RATE_LIMITED',message:'Please try again later.'}})}))
 router.get('/capabilities',(_req,res)=>res.json({data:service.capabilities}))
 // Never pass private bodies to the global parser/logger error path.
 router.use(json({limit:'4kb'}),(error,_req,res,_next)=>res.status(error?.status===413?413:400).json({error:{code:'VIEW_INVALID_REQUEST',message:'Please check your request.'}}))
 router.post('/link-requests',createOriginGuard(runtime.config),async(req,res)=>{
  const body=req.body
  try{
   if(req.is('application/json')&&!Object.keys(req.query).length&&body&&Object.keys(body).length===3){
    // Transport/configuration failure is deliberately indistinguishable from no match.
    await service.requestLink({id:body.id,orderNumber:typeof body.orderNumber==='string'?body.orderNumber.trim():body.orderNumber,email:typeof body.email==='string'?body.email.trim().toLowerCase():body.email},req.ip,req.requestId).catch(()=>{})
   }
   res.status(202).json({message:'If those details are eligible, a private link will be emailed. Please check your inbox or contact order support.'})
  }finally{req.body=undefined}
 })
 router.post('/session',createOriginGuard(runtime.config),async(req,res)=>{
  try{
   if(!req.is('application/json')||Object.keys(req.query).length||!req.body||Object.keys(req.body).length!==1)return unavailable(res)
   const result=await service.exchange(req.body.token,req.requestId)
   res.cookie(viewCookieName,result.cookie.value,{httpOnly:true,secure:true,sameSite:'strict',path:base,maxAge:Math.max(0,result.cookie.expires-Date.now())})
   res.json({data:{order:result.order,expiresAt:new Date(result.cookie.expires).toISOString()}})
  }catch{return unavailable(res)}finally{req.body=undefined}
 })
 router.get('/order',async(req,res)=>{
  try{if(Object.keys(req.query).length)return unavailable(res);res.json({data:await service.detail(req.cookies?.[viewCookieName],req.requestId)})}
  catch{return unavailable(res)}
 })
 return router
}
