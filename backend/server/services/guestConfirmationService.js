import {randomUUID} from 'node:crypto'
import {z} from 'zod'
import {ConfirmationError,confirmationConfig,jobSchema,validateJob,sealConfirmation,openConfirmation} from './guestConfirmationCrypto.js'

const terminal=new Set(['accepted','expired','suppressed','abandoned','review'])
const safeRpcCodes=new Set(['OUTBOX_STALE','OUTBOX_STALE_LEASE','OUTBOX_LEASE_BUSY','OUTBOX_RETRY_NOT_DUE','OUTBOX_RECOVERY_NOT_ALLOWED','OUTBOX_LEASE_ACTIVE','OUTBOX_UNAVAILABLE','OUTBOX_PERMISSION_DENIED'])
const safeJob=(j,validate=validateJob)=>{const value=validate(j);return {id:value.id,orderId:value.orderId,state:value.state,revision:value.revision,
 attemptCount:value.attemptCount,expiresAt:value.expiresAt,firstAttemptAt:value.firstAttemptAt,nextAttemptAt:value.nextAttemptAt,
 providerMessageId:value.providerMessageId,purgedAt:value.purgedAt}}
const orderColumns='id,customer_id,customer_email,order_number,total,currency,payment_method,payment_status,created_at,checkout_version'
async function providerJson(response){
 const reader=response.body?.getReader();if(!reader)return null
 const chunks=[];let size=0,bytes
 try{
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength
   if(size>4096){await reader.cancel();return null}chunks.push(value)}
  bytes=Buffer.concat(chunks);return JSON.parse(bytes.toString('utf8'))
 }catch{return null}finally{bytes?.fill(0);reader.releaseLock()}
}
const legacyProtocol=Object.freeze({version:17,rpcName:name=>'guest_confirmation_'+name+'_017',config:confirmationConfig,schema:jobSchema,validate:validateJob,seal:sealConfirmation,open:openConfirmation})
export class GuestConfirmationService {
 #client;#config;#protocol;#fetch;#clock;#logger;#permits=new Map();#running=false;#timer;#stopped=false;#recent=new Map();#last=null;#blocked=false
 constructor({client,environment=process.env,linkingEnabled=false,fetcher=fetch,clock=Date.now,logger=console,deliveryProtocol=legacyProtocol}={}){
  this.#client=client;this.#protocol=deliveryProtocol;this.#config=deliveryProtocol.config(environment,linkingEnabled);this.#fetch=fetcher;this.#clock=clock;this.#logger=logger
 }
 get status(){return {dispatchEnabled:this.#config.dispatchEnabled&&!this.#blocked,workerEnabled:this.#config.workerEnabled,
  code:this.#blocked?'CONFIRMATION_REVIEW_REQUIRED':this.#config.code,running:this.#running,lastCycle:this.#last,
  scope:'This process only; not an authoritative database backlog count.',recentJobs:[...this.#recent.values()]}}
 #observe(job){const value=safeJob(job,this.#protocol.validate);this.#recent.delete(value.id);this.#recent.set(value.id,value);while(this.#recent.size>10)this.#recent.delete(this.#recent.keys().next().value)}
 #report(error,requestId,id){const code=error instanceof ConfirmationError?error.code:'CONFIRMATION_UNAVAILABLE';
  this.#logger.warn?.({event:'guest_confirmation.processing_failed',requestId,code,...(id?{eventId:id}:{})})
  if(['CREDENTIAL_AUTHENTICATION_FAILED','ORDER_BINDING_INVALID','INVALID_RPC_RESPONSE'].includes(code))this.#blocked=true
  return code
 }
 async #rpc(name,args){
  if(!this.#client)throw new ConfirmationError()
  let r
  try{const query=this.#client.rpc(this.#protocol.rpcName(name),args),controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),10000)
   try{r=await (typeof query.abortSignal==='function'?query.abortSignal(controller.signal):query)}finally{clearTimeout(timer)}
  }catch{throw new ConfirmationError('RPC_OUTCOME_UNCERTAIN')}
  if(r?.error){const message=r.error.message
   if(safeRpcCodes.has(message))throw new ConfirmationError(message)
   if(['PGRST202','42883'].includes(r.error.code))throw new ConfirmationError('RELEASE_017_UNAVAILABLE')
   throw new ConfirmationError('RPC_REJECTED')
  }
  if(!r||!Object.hasOwn(r,'data'))throw new ConfirmationError('INVALID_RPC_RESPONSE')
  return r.data
 }
 #args(job,requestId){return {p_id:job.id,p_lease:job.leaseId,p_generation:job.leaseGeneration,p_request_id:requestId}}
 #bound(value,job,released=false){const parsed=this.#protocol.validate(value)
  if(parsed.id!==job.id||parsed.orderId!==job.orderId||parsed.providerKey!==job.providerKey||Date.parse(parsed.expiresAt)!==Date.parse(job.expiresAt)
   ||BigInt(parsed.revision)<BigInt(job.revision)||parsed.attemptCount<job.attemptCount
   ||(job.firstAttemptAt&&parsed.firstAttemptAt!==job.firstAttemptAt)
   ||(!terminal.has(parsed.state)&&!(released&&parsed.state==='retry'&&parsed.leaseId===null)
    &&(parsed.leaseId!==job.leaseId||parsed.leaseGeneration!==job.leaseGeneration)))throw new ConfirmationError('INVALID_RPC_RESPONSE')
  this.#observe(parsed);return parsed
 }
 async #snapshot(job,attempt,requestId){
  const raw=await this.#rpc('snapshot',{...this.#args(job,requestId),p_attempt:attempt})
  const parsed=z.object({...this.#protocol.schema.shape,purpose:z.enum(['recovery','dispatch']).optional(),material:z.unknown().optional()}).strict().safeParse(raw)
  if(!parsed.success)throw new ConfirmationError('INVALID_RPC_RESPONSE')
  const {purpose,material,...dto}=parsed.data,j=this.#bound(dto,job)
  if(terminal.has(j.state)||j.state==='intent'){if(purpose||material)throw new ConfirmationError('INVALID_RPC_RESPONSE');return {job:j}}
  if(purpose!==(attempt?'dispatch':'recovery')||!material||(attempt&&(j.state!=='sending'||j.attemptId!==attempt)))throw new ConfirmationError('INVALID_RPC_RESPONSE')
  return {job:j,material}
 }
 async #order(job,requestId){
  if(this.#protocol.loadOrder)return this.#protocol.loadOrder(this.#client,job,requestId)
  let r;try{r=await this.#client.from('orders').select(orderColumns).eq('id',job.orderId).maybeSingle()}catch{throw new ConfirmationError('ORDER_READ_UNAVAILABLE')}
  if(r?.error||!r?.data)throw new ConfirmationError('ORDER_READ_UNAVAILABLE');return r.data
 }
 #deadline(job){return Math.min(Date.parse(job.expiresAt),Date.parse(job.leaseUntil??''),Date.parse(job.firstAttemptAt??'')+23*3600000)}
 async #process(initial,requestId){
  let {job,material}=await this.#snapshot(initial,null,requestId)
  if(terminal.has(job.state))return
  const order=await this.#order(job,requestId)
  if(job.state==='intent'){
   const payload=this.#protocol.seal(this.#config,job,order)
   const value=await this.#rpc('prepare',{...this.#args(job,requestId),p_payload:payload})
   job=this.#bound(value,job)
   if(terminal.has(job.state))return
   const restored=await this.#snapshot(job,null,requestId);job=restored.job;material=restored.material
  }
  if(terminal.has(job.state))return
  // Authenticate the saved bytes, original recipient and immutable request BEFORE registration.
  let body=this.#protocol.open(this.#config,job,material,order)
  if(job.state==='prepared'){
   job=this.#bound(await this.#rpc('register',this.#args(job,requestId)),job)
   if(terminal.has(job.state))return
  }
  if(!['registered','retry','sending'].includes(job.state))throw new ConfirmationError('INVALID_RPC_RESPONSE')
  // Never replay a previous authorization. A recovered sending job obtains a new
  // generation and a fresh durable attempt; the original slot remains spent.
  for(const [key,until] of this.#permits)if(until<=this.#clock())this.#permits.delete(key)
  if(this.#permits.size>=10000)throw new ConfirmationError('ATTEMPT_CAPACITY_REACHED')
  const attemptId=randomUUID(),raw=await this.#rpc('attempt',{...this.#args(job,requestId),p_attempt:attemptId})
  const parsed=z.object({...this.#protocol.schema.shape,created:z.boolean().optional()}).strict().safeParse(raw)
  if(!parsed.success)throw new ConfirmationError('INVALID_RPC_RESPONSE')
  const {created,...dto}=parsed.data;job=this.#bound(dto,job)
  if(terminal.has(job.state))return
  if(created!==true||job.attemptId!==attemptId||job.state!=='sending')return
  const ready=await this.#snapshot(job,attemptId,requestId);job=ready.job
  if(terminal.has(job.state))return
  const verified=this.#protocol.open(this.#config,job,ready.material,order)
  if(body!==verified)throw new ConfirmationError('CREDENTIAL_AUTHENTICATION_FAILED')
  body=verified
  const key=job.id+':'+attemptId,deadline=this.#deadline(job)
  // No await between the final fence/time check, consuming the local permit and fetch.
  if(this.#stopped||!Number.isFinite(deadline)||deadline-this.#clock()<=10000||this.#permits.has(key))throw new ConfirmationError('DISPATCH_DEADLINE')
  this.#permits.set(key,deadline)
  let outcome='uncertain',providerId=null,retryAfter=0
  try{
   const response=await this.#fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',cache:'no-store',
    headers:{Authorization:'Bearer '+this.#config.apiKey,'Content-Type':'application/json','Idempotency-Key':job.providerKey},
    body,signal:AbortSignal.timeout(10000)})
   if(response.ok){
    const value=await providerJson(response)
    // Do not trust an unacknowledged/malformed 2xx as delivery acceptance.
    if(z.object({id:z.string().uuid()}).strict().safeParse(value).success){outcome='accepted';providerId=value.id}
   }else{
    if(response.status!==429&&response.status!==409&&response.status<500)outcome='permanent'
    if(response.status===409){const error=await providerJson(response)
     if(error?.name==='invalid_idempotent_request')outcome='permanent'}
    const header=response.headers.get('Retry-After')
    if(header){const seconds=/^\d+$/.test(header)?Number(header):Math.ceil((Date.parse(header)-this.#clock())/1000)
     if(Number.isFinite(seconds)&&seconds>0)retryAfter=Math.min(82800,seconds)}
    // Only the bounded 409 error NAME is inspected. No provider message/body is
    // persisted, returned, attached to exceptions or logged.
    if(response.status!==409)await response.body?.cancel().catch(()=>{})
   }
  }catch{/* Ambiguous provider acceptance: a later NEW attempt uses the same frozen request/key. */}
  const finished=await this.#rpc('result',{...this.#args(job,requestId),p_attempt:attemptId,p_result:outcome,
   p_provider_id:providerId,p_retry_after:retryAfter})
  this.#bound(finished,job,true)
 }
 async runCycle(){
  if(this.#running||this.#stopped||!this.#config.workerEnabled)return {skipped:true}
  this.#running=true;const requestId='confirm_'+randomUUID();let processed=0,code='OK'
  try{
   // Maintenance continues when an enabled worker is unable/unauthorized to send.
   const purge=await this.#rpc('purge',{p_limit:50,p_request_id:requestId})
   if(!purge||purge.contractVersion!==this.#protocol.version||!Array.isArray(purge.processed)||purge.processed.length>50)throw new ConfirmationError('INVALID_RPC_RESPONSE')
   for(const item of purge.processed)this.#observe(item)
   if(this.#config.dispatchEnabled&&!this.#blocked){
    await this.#protocol.maintenance?.(this.#client,this.#config,requestId)
    const acquisition=randomUUID(),result=await this.#rpc('lease',{p_lease:acquisition,p_limit:10,p_request_id:requestId})
    if(!result||result.contractVersion!==this.#protocol.version||!Array.isArray(result.jobs)||result.jobs.length>10)throw new ConfirmationError('INVALID_RPC_RESPONSE')
    const jobs=result.jobs.map(this.#protocol.validate)
    if(new Set(jobs.map(j=>j.id)).size!==jobs.length||jobs.some(j=>j.leaseId!==acquisition||BigInt(j.leaseGeneration)<1n||!j.leaseUntil))throw new ConfirmationError('INVALID_RPC_RESPONSE')
    for(const job of jobs){
     this.#observe(job)
     try{await this.#process(job,requestId);processed++}catch(error){code=this.#report(error,requestId,job.id);if(this.#blocked)break}
     if(this.#stopped)break
    }
   }
  }catch(error){code=this.#report(error,requestId)}
  finally{this.#running=false;this.#last={at:new Date(this.#clock()).toISOString(),processed,code}}
  return this.#last
 }
 start(){if(!this.#config.workerEnabled||this.#timer)return;this.#stopped=false;
  this.#timer=setInterval(()=>void this.runCycle(),15000);this.#timer.unref();return this}
 stop(){this.#stopped=true;clearInterval(this.#timer);this.#timer=undefined}
 async recover({id,revision,action,providerId=null},{actorId,requestId}){
  const value=await this.#rpc('recover',{p_id:id,p_actor:actorId,p_revision:revision,p_action:action,p_provider_id:providerId,p_request_id:requestId})
  this.#observe(value);return safeJob(value,this.#protocol.validate)
 }
}
