import {createCipheriv,createDecipheriv,createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {z} from 'zod'
import {metadataCanonicalOrigin} from '../../../shared/metadataPolicy.js'

export class ConfirmationError extends Error {
 constructor(code='CONFIRMATION_UNAVAILABLE'){super('Confirmation processing is unavailable.');this.code=code}
}
export const uuid=z.string().uuid()
const hash=z.string().regex(/^[0-9a-f]{64}$/)
const email=z.string().max(254).regex(/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/)
const iso=z.string().refine(s=>Number.isFinite(Date.parse(s)))
const revision=z.string().regex(/^(0|[1-9][0-9]{0,18})$/).refine(s=>BigInt(s)<=9223372036854775807n)
const states=['intent','prepared','registered','sending','retry','review','accepted','expired','suppressed','abandoned']
export const jobSchema=z.object({contractVersion:z.literal(17),id:uuid,orderId:uuid,state:z.enum(states),expiresAt:iso,
 revision,leaseId:uuid.nullable(),leaseUntil:iso.nullable(),leaseGeneration:revision,attemptCount:z.number().int().min(0).max(8),
 attemptId:uuid.nullable(),firstAttemptAt:iso.nullable(),nextAttemptAt:iso,providerKey:z.string().max(256),
 providerMessageId:uuid.nullable(),purgedAt:iso.nullable()}).strict()
const materialSchema=z.object({ciphertext:z.string().max(45000),nonce:z.string().max(24),authTag:z.string().max(32),
 keyId:z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),encryptionVersion:z.literal(1),tokenHash:hash,requestDigest:hash,templateVersion:z.literal(1)}).strict()
export function validateJob(value){const r=jobSchema.safeParse(value);if(!r.success)throw new ConfirmationError('INVALID_RPC_RESPONSE');
 const j=r.data
 if(j.providerKey!==`order-confirmation/${j.id}/v1`||(j.leaseId===null)!==(j.leaseUntil===null)
  ||(j.attemptCount===0&&(j.firstAttemptAt!==null||j.attemptId!==null))
  ||(j.attemptCount>0&&(!j.firstAttemptAt||!j.attemptId))||(j.state==='sending'&&j.attemptCount===0)
  ||(['accepted','expired','suppressed','abandoned'].includes(j.state)&&!j.purgedAt)
  ||(j.state==='accepted'&&!j.providerMessageId))throw new ConfirmationError('INVALID_RPC_RESPONSE');return j}
export const sha256=value=>createHash('sha256').update(value).digest('hex')
export const claimHash=token=>sha256('rf:guest-token:016:'+token)
const same=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
const normalizedDate=value=>new Date(value).toISOString()
const aad=(j,m)=>Buffer.from(JSON.stringify(['rf:guest-confirmation',1,j.id,j.orderId,m.tokenHash,normalizedDate(j.expiresAt),1]))
const address=value=>{if(typeof value!=='string'||/[\r\n\0]/.test(value))return false;const match=value.match(/^(?:Royal Fusion <([^<>]+)>|([^<>]+))$/);return Boolean(match&&email.safeParse(match[1]??match[2]).success)}

export function confirmationConfig(environment={},linkingEnabled=false){
 const workerEnabled=environment.ORDER_CONFIRMATION_WORKER_ENABLED==='true'
 const result={workerEnabled,dispatchEnabled:false,code:workerEnabled?'CONFIRMATION_CONFIG_REQUIRED':'DISPATCH_DISABLED',canonicalOrigin:metadataCanonicalOrigin}
 if(environment.ORDER_CONFIRMATION_WORKER_ENABLED&&!['true','false'].includes(environment.ORDER_CONFIRMATION_WORKER_ENABLED))return Object.freeze({...result,workerEnabled:false,code:'CONFIRMATION_CONFIG_INVALID'})
 if(!workerEnabled)return Object.freeze(result)
 if(!linkingEnabled)return Object.freeze({...result,code:'LINKING_DISABLED'})
 try{
  if(!address(environment.ORDER_CONFIRMATION_FROM)||!email.safeParse(environment.ORDER_CONFIRMATION_REPLY_TO).success
   ||!/^re_[A-Za-z0-9_-]+$/.test(environment.RESEND_API_KEY??''))throw Error()
  const raw=JSON.parse(environment.ORDER_CLAIM_ENCRYPTION_KEYRING_JSON??''),keys=new Map()
  if(!raw||Array.isArray(raw)||typeof raw!=='object'||Object.keys(raw).length<1||Object.keys(raw).length>8)throw Error()
  for(const [id,value] of Object.entries(raw)){
   if(!/^[A-Za-z0-9_-]{1,64}$/.test(id)||typeof value!=='string')throw Error()
   const key=Buffer.from(value,'base64');if(key.length!==32||key.toString('base64')!==value)throw Error();keys.set(id,key)
  }
  if(!keys.has(environment.ORDER_CLAIM_ACTIVE_KEY_ID))throw Error()
  Object.defineProperties(result,{keys:{value:keys},activeKeyId:{value:environment.ORDER_CLAIM_ACTIVE_KEY_ID},
   apiKey:{value:environment.RESEND_API_KEY},from:{value:environment.ORDER_CONFIRMATION_FROM},replyTo:{value:environment.ORDER_CONFIRMATION_REPLY_TO}})
  result.dispatchEnabled=true;result.code='CONFIRMATION_READY'
 }catch{result.code='CONFIRMATION_CONFIG_INVALID'}
 return Object.freeze(result)
}

const snapshotSchema=z.object({orderNumber:z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),total:z.string().regex(/^\d{1,10}\.\d{2}$/),
 currency:z.literal('PKR'),paymentMethod:z.enum(['Cash on Delivery','Bank Transfer']),
 paymentStatus:z.enum(['Pending','Unpaid','Paid','Failed','Refunded'])}).strict()
export function validateOrder(order,j){
 if(!order||order.id!==j.orderId||!email.safeParse(order.customer_email?.trim().toLowerCase()).success
  ||![1,2].includes(order.checkout_version)||!Number.isFinite(Date.parse(order.created_at))
  ||new Date(j.expiresAt).getTime()!==new Date(order.created_at).getTime()+7*86400000)throw new ConfirmationError('ORDER_BINDING_INVALID')
 const total=typeof order.total==='number'?order.total.toFixed(2):String(order.total)
 const snapshot=snapshotSchema.safeParse({orderNumber:order.order_number,total,currency:order.currency,paymentMethod:order.payment_method,paymentStatus:order.payment_status})
 if(!snapshot.success)throw new ConfirmationError('ORDER_BINDING_INVALID')
 return {recipient:order.customer_email.trim().toLowerCase(),snapshot:snapshot.data}
}
const render=(s,token,expiry,origin)=>[
 'Royal Fusion — Order confirmation',`Order: ${s.orderNumber}`,`Total: PKR ${s.total}`,
 `Payment method: ${s.paymentMethod}`,`Payment status when this confirmation was prepared: ${s.paymentStatus}`,
 '', 'To add this guest order to My Orders, create or sign in to a verified account using the original order email.',
 `Open ${origin}/ and choose My Orders. Paste the following one-time claim code there:`,token,
 `Expires: ${expiry} (UTC). This is seven days from order creation, not delivery.`,
 'Keep this code private. Never send it to support or place it in a link.',
 'If delivery or claiming needs assistance, contact Royal Fusion through its authorized support channels.',
].join('\n')
function makeRequest(config,snapshot,recipient,token,expiry){return {from:config.from,to:[recipient],reply_to:config.replyTo,
 subject:'Royal Fusion order confirmation',text:render(snapshot,token,expiry,config.canonicalOrigin)}}
const envelopeSchema=z.object({version:z.literal(1),orderId:uuid,recipient:email,token:hash,expiresAt:iso,
 origin:z.literal(metadataCanonicalOrigin),snapshot:snapshotSchema,
 request:z.object({from:z.string().max(320),to:z.array(email).length(1),reply_to:email,subject:z.literal('Royal Fusion order confirmation'),text:z.string().max(16000)}).strict()}).strict()

export function sealConfirmation(config,j,order){
 if(!config.dispatchEnabled)throw new ConfirmationError('DISPATCH_DISABLED')
 const bound=validateOrder(order,j),bytes=randomBytes(32),token=bytes.toString('hex');bytes.fill(0)
 const expiry=normalizedDate(j.expiresAt),request=makeRequest(config,bound.snapshot,bound.recipient,token,expiry)
 const plain=Buffer.from(JSON.stringify({version:1,orderId:j.orderId,recipient:bound.recipient,token,expiresAt:expiry,
  origin:config.canonicalOrigin,snapshot:bound.snapshot,request}))
 const nonce=randomBytes(12),tokenHash=claimHash(token),requestDigest=sha256(JSON.stringify(request))
 try{
  const cipher=createCipheriv('aes-256-gcm',config.keys.get(config.activeKeyId),nonce)
  cipher.setAAD(aad(j,{tokenHash}));const ciphertext=Buffer.concat([cipher.update(plain),cipher.final()])
  if(ciphertext.length>32768)throw new ConfirmationError('ENVELOPE_INVALID')
  return {ciphertext:ciphertext.toString('base64'),nonce:nonce.toString('base64'),authTag:cipher.getAuthTag().toString('base64'),
   keyId:config.activeKeyId,encryptionVersion:1,tokenHash,requestDigest}
 }finally{plain.fill(0)}
}
export function openConfirmation(config,j,material,order){
 let plain
 try{
  const m=materialSchema.parse(material),key=config.keys?.get(m.keyId)
  if(!key)throw Error()
  const decode=(value,size)=>{const b=Buffer.from(value,'base64');if(b.toString('base64')!==value||(size&&b.length!==size))throw Error();return b}
  const nonce=decode(m.nonce,12),tag=decode(m.authTag,16),ciphertext=decode(m.ciphertext)
  if(ciphertext.length<32||ciphertext.length>32768)throw Error()
  const cipher=createDecipheriv('aes-256-gcm',key,nonce);cipher.setAAD(aad(j,m));cipher.setAuthTag(tag)
  plain=Buffer.concat([cipher.update(ciphertext),cipher.final()])
  const envelope=envelopeSchema.parse(JSON.parse(plain.toString('utf8'))),bound=validateOrder(order,j)
  const s=envelope.snapshot
  if(envelope.orderId!==j.orderId||envelope.recipient!==bound.recipient||envelope.request.to[0]!==bound.recipient
   ||normalizedDate(envelope.expiresAt)!==normalizedDate(j.expiresAt)||!same(claimHash(envelope.token),m.tokenHash)
   ||!same(sha256(JSON.stringify(envelope.request)),m.requestDigest)||!address(envelope.request.from)
   ||s.orderNumber!==bound.snapshot.orderNumber||s.total!==bound.snapshot.total||s.currency!==bound.snapshot.currency||s.paymentMethod!==bound.snapshot.paymentMethod
   ||envelope.request.text!==render(s,envelope.token,normalizedDate(j.expiresAt),envelope.origin))throw Error()
  // Return only the immutable provider request, never a raw credential DTO.
  return JSON.stringify(envelope.request)
 }catch{throw new ConfirmationError('CREDENTIAL_AUTHENTICATION_FAILED')}
 finally{plain?.fill(0)}
}
