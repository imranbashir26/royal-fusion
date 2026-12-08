import {randomUUID} from 'node:crypto'
export function confirmationFixture(){
 const id=randomUUID(),orderId=randomUUID();let now=Date.parse('2026-12-07T00:00:00Z')
 const order={id:orderId,customer_id:null,customer_email:'guest@example.invalid',order_number:'RF-FIXTURE-APP',total:'3100.00',currency:'PKR',
  payment_method:'Cash on Delivery',payment_status:'Unpaid',created_at:new Date(now).toISOString(),checkout_version:2}
 const j={contractVersion:17,id,orderId,state:'intent',expiresAt:new Date(now+7*86400000).toISOString(),revision:'0',leaseId:null,
  leaseUntil:null,leaseGeneration:'0',attemptCount:0,attemptId:null,firstAttemptAt:null,nextAttemptAt:new Date(now).toISOString(),
  providerKey:'order-confirmation/'+id+'/v1',providerMessageId:null,purgedAt:null}
 let material=null;const calls=[],failures={},logs=[]
 const copy=value=>JSON.parse(JSON.stringify(value)),bump=()=>{j.revision=String(BigInt(j.revision)+1n)},error=message=>({data:null,error:{code:'P0001',message}})
 const client={from(table){if(table!=='orders')throw Error('Unexpected table access');return {select(){return this},eq(_key,value){if(value!==orderId)throw Error();return this},async maybeSingle(){return {data:copy(order),error:null}}}},
  async rpc(name,args){calls.push({name,args:copy(args)});const op=name.replace(/^guest_confirmation_/,'').replace(/_017$/,'')
   const before=failures['before_'+op];if(before){delete failures['before_'+op];throw before}
   if(op==='purge'){
    if(Date.parse(j.expiresAt)<=now&&!['accepted','expired'].includes(j.state)){j.state='expired';j.purgedAt=new Date(now).toISOString();j.leaseId=null;j.leaseUntil=null;material=null;bump()}
    return {data:{contractVersion:17,processed:j.state==='expired'?[copy(j)]:[]}}
   }
   if(op==='lease'){
    if(!['intent','prepared','registered','retry','sending'].includes(j.state)||Date.parse(j.nextAttemptAt)>now||(j.leaseUntil&&Date.parse(j.leaseUntil)>now)||j.attemptCount>=8||(j.firstAttemptAt&&now>=Date.parse(j.firstAttemptAt)+23*3600000))return {data:{contractVersion:17,jobs:[]}}
    j.leaseId=args.p_lease;j.leaseUntil=new Date(now+120000).toISOString();j.leaseGeneration=String(BigInt(j.leaseGeneration)+1n);bump()
    return {data:{contractVersion:17,jobs:[copy(j)]}}
   }
   if(args.p_lease!==j.leaseId||args.p_generation!==j.leaseGeneration||Date.parse(j.leaseUntil)<=now)return error('OUTBOX_STALE_LEASE')
   if(op==='prepare'){if(j.state!=='intent')return error('OUTBOX_PROOF_IMMUTABLE');material={...args.p_payload,templateVersion:1};j.state='prepared';bump()}
   if(op==='register'){if(j.state!=='prepared')return error('OUTBOX_NOT_PREPARED');j.state='registered';bump()}
   if(op==='attempt'){
    if(j.attemptCount>=8||Date.parse(j.nextAttemptAt)>now)return error('OUTBOX_RETRY_NOT_DUE')
    j.attemptCount++;j.attemptId=args.p_attempt;j.firstAttemptAt??=new Date(now).toISOString();j.state='sending'
    j.nextAttemptAt=new Date(Date.parse(j.firstAttemptAt)+[60,300,1800,7200,21600,43200,79200,82800][j.attemptCount-1]*1000).toISOString();bump()
   }
   if(op==='result'){
    if(args.p_attempt!==j.attemptId)return error('OUTBOX_STALE_LEASE')
    if(args.p_result==='accepted'){j.state='accepted';j.providerMessageId=args.p_provider_id;j.purgedAt=new Date(now).toISOString();material=null}
    else{j.state=args.p_result==='permanent'||j.attemptCount===8?'review':'retry';j.nextAttemptAt=new Date(Math.max(Date.parse(j.nextAttemptAt),now+args.p_retry_after*1000)).toISOString()}
    j.leaseId=null;j.leaseUntil=null;bump()
   }
   const after=failures['after_'+op];if(after){delete failures['after_'+op];throw after}
   if(op==='snapshot')return {data:{...copy(j),...(material?{purpose:args.p_attempt?'dispatch':'recovery',material:copy(material)}:{})}}
   return {data:{...copy(j),...(op==='attempt'?{created:true}:{})}}
  }}
 const environment={ORDER_CONFIRMATION_WORKER_ENABLED:'true',RESEND_API_KEY:'re_fixture_only',ORDER_CONFIRMATION_FROM:'Royal Fusion <orders@example.invalid>',
  ORDER_CONFIRMATION_REPLY_TO:'support@example.invalid',ORDER_CLAIM_ACTIVE_KEY_ID:'test',ORDER_CLAIM_ENCRYPTION_KEYRING_JSON:JSON.stringify({test:Buffer.alloc(32,3).toString('base64')})}
 return {client,environment,j,order,calls,failures,logs,logger:{warn:event=>logs.push(event)},clock:()=>now,advance:ms=>{now+=ms},material:()=>material}
}
