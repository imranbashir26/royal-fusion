import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {GuestConfirmationService} from './guestConfirmationService.js'
import {ConfirmationError,sha256} from './guestConfirmationCrypto.js'
import {viewConfig,viewHash,viewOrderSchema,viewJobSchema,validateViewJob,sealViewConfirmation,openViewConfirmation,
 recoverySchema,recoverySignal,sealRecovery,openRecovery,createViewSession,readViewSession} from './guestOrderViewCrypto.js'

async function rpc(client,operation,args){
 try{
  const query=client?.rpc('guest_view_'+operation+'_020',args),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000)
  let result
  try{result=await (typeof query?.abortSignal==='function'?query.abortSignal(controller.signal):query)}finally{clearTimeout(timer)}
  if(!result||result.error||!Object.hasOwn(result,'data'))throw Error()
  return result.data
 }catch{throw new ConfirmationError('VIEW_UNAVAILABLE')}
}
const args=(job,requestId)=>({p_id:job.id,p_lease:job.leaseId,p_generation:job.leaseGeneration,p_request_id:requestId})
// Only this module constructs the new internal profile. Existing callers retain
// the unchanged 017 protocol; no request can select a protocol or RPC name.
const deliveryProtocol=Object.freeze({version:20,rpcName:name=>'guest_view_'+name+'_020',config:viewConfig,schema:viewJobSchema,validate:validateViewJob,
 seal:sealViewConfirmation,open:openViewConfirmation,
 loadOrder:(client,job,requestId)=>rpc(client,'email_order',args(job,requestId)),
 async maintenance(client,config,requestId){
  const rows=await rpc(client,'intakes',{p_lease:randomUUID(),p_request_id:requestId})
  if(!Array.isArray(rows)||rows.length>10)throw new ConfirmationError('INVALID_RPC_RESPONSE')
  for(const row of rows){
   const input=openRecovery(config,row)
   await rpc(client,'resolve',{p_id:row.id,p_lease:row.lease,p_generation:row.generation,p_order_number:input.orderNumber,p_email:input.email,p_request_id:requestId})
  }
 }})
export class GuestOrderViewService {
 constructor({client,environment=process.env,fetcher=fetch,clock=Date.now,logger=console}={}){
  this.client=client;this.config=viewConfig(environment);this.clock=clock
  this.worker=new GuestConfirmationService({client,environment,fetcher,clock,logger,deliveryProtocol})
 }
 get capabilities(){return {enabled:this.config.enabled,recoveryEnabled:this.config.recoveryEnabled}}
 async requestLink(raw,ip,requestId){
  // Uniform admission. An order lookup and email send never happen in this HTTP request.
  if(!this.config.recoveryEnabled)return
  const parsed=recoverySchema.safeParse(raw)
  if(!parsed.success)return
  const input=parsed.data,inputDigest=sha256(JSON.stringify(input))
  await rpc(this.client,'request',{p_id:input.id,p_ip:recoverySignal(this.config,'ip',ip),p_signal:recoverySignal(this.config,'pair',input.orderNumber+'\n'+input.email),
   p_digest:inputDigest,p_payload:sealRecovery(this.config,input),p_request_id:requestId})
 }
 async exchange(token,requestId){
  if(!this.config.enabled||typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))throw new ConfirmationError('VIEW_UNAVAILABLE')
  const value=await rpc(this.client,'access',{p_hash:viewHash(token),p_grant:null,p_request_id:requestId})
  const data=z.object({grantId:z.string().uuid(),expiresAt:z.string(),order:viewOrderSchema}).strict().parse(value)
  const cookie=createViewSession(this.config,data.grantId,data.expiresAt,this.clock())
  return {cookie,order:data.order}
 }
 async detail(cookie,requestId){
  if(!this.config.enabled)throw new ConfirmationError('VIEW_UNAVAILABLE')
  const grant=readViewSession(this.config,cookie,this.clock()),value=await rpc(this.client,'access',{p_hash:null,p_grant:grant,p_request_id:requestId})
  return viewOrderSchema.parse(value?.order)
 }
 async revoke(orderId,actorId,requestId){
  z.string().uuid().parse(orderId);z.string().uuid().parse(actorId)
  await rpc(this.client,'revoke',{p_order:orderId,p_actor:actorId,p_request_id:requestId})
 }
}
