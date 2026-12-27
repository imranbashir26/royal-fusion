import {createCipheriv,createDecipheriv,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {z} from 'zod'
import {confirmationConfig,ConfirmationError,jobSchema as legacyJobSchema,sha256} from './guestConfirmationCrypto.js'
import {metadataCanonicalOrigin} from '../../../shared/metadataPolicy.js'

const uuid=z.string().uuid(),hash=z.string().regex(/^[0-9a-f]{64}$/)
const date=z.string().refine(value=>Number.isFinite(Date.parse(value)))
const amount=z.number().finite().nonnegative().max(999999999999)
const component=z.object({name:z.string().max(500),size:z.string().nullable(),quantityPerPack:z.number().int().positive(),totalPhysicalQuantity:z.number().int().positive()}).strict()
const item=z.object({name:z.string().max(500),size:z.string().nullable(),quantity:z.number().int().positive(),unitPrice:amount,lineTotal:amount,components:z.array(component).max(10000)}).strict()
export const viewOrderSchema=z.object({orderNumber:z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),createdAt:date,
 status:z.enum(['Pending','Confirmed','Processing','Shipped','Delivered','Cancelled','Returned','Refunded']),
 paymentStatus:z.enum(['Unpaid','Pending','Paid','Failed','Refunded']),paymentMethod:z.enum(['Cash on Delivery','Bank Transfer']),
 subtotal:amount,discount:amount,shippingFee:amount,total:amount,currency:z.literal('PKR'),courier:z.string().max(200).nullable(),trackingNumber:z.string().max(200).nullable(),items:z.array(item).max(100)}).strict()
export const viewJobSchema=legacyJobSchema.extend({contractVersion:z.literal(20)}).strict()
export function validateViewJob(value){
 const j=viewJobSchema.parse(value)
 if(j.providerKey!==`order-view/${j.id}/v2`||(j.leaseId===null)!==(j.leaseUntil===null)
 ||(j.attemptCount===0&&(j.firstAttemptAt!==null||j.attemptId!==null))||(j.attemptCount>0&&(!j.firstAttemptAt||!j.attemptId))
 ||(j.state==='sending'&&j.attemptCount===0)||(['accepted','expired','suppressed','abandoned'].includes(j.state)&&!j.purgedAt)
 ||(j.state==='accepted'&&!j.providerMessageId))throw new ConfirmationError('INVALID_RPC_RESPONSE')
 return j
}
export const viewHash=token=>sha256('rf:guest-view:020:'+token)
const equal=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
const key=value=>{const bytes=Buffer.from(value??'','base64');if(bytes.length!==32||bytes.toString('base64')!==value)throw Error();return bytes}
export function viewConfig(env={}){
 const names=['GUEST_ORDER_VIEW_ENABLED','GUEST_ORDER_VIEW_RECOVERY_ENABLED','GUEST_ORDER_VIEW_EMAIL_WORKER_ENABLED']
 const disabled={enabled:false,recoveryEnabled:false,workerEnabled:false,dispatchEnabled:false,code:'VIEW_DISABLED'}
 if(names.some(name=>env[name]!==undefined&&!['false','true'].includes(env[name])))return Object.freeze({...disabled,code:'VIEW_CONFIG_INVALID'})
 const [enabled,recoveryEnabled,workerEnabled]=names.map(name=>env[name]==='true')
 if(!enabled&&!recoveryEnabled&&!workerEnabled)return Object.freeze(disabled)
 try{
  // Reuse the installed sender/key validation, with independent viewing keys and
  // without enabling or depending on historical account claiming.
  const base=confirmationConfig({...env,ORDER_CONFIRMATION_WORKER_ENABLED:'true',ORDER_CLAIM_ENCRYPTION_KEYRING_JSON:env.GUEST_ORDER_VIEW_KEYRING_JSON,ORDER_CLAIM_ACTIVE_KEY_ID:env.GUEST_ORDER_VIEW_ACTIVE_KEY_ID},true)
  if(!base.dispatchEnabled)throw Error()
  const result={enabled,recoveryEnabled:enabled&&recoveryEnabled,workerEnabled,dispatchEnabled:enabled&&workerEnabled,code:'VIEW_READY',canonicalOrigin:metadataCanonicalOrigin}
  Object.defineProperties(result,{keys:{value:base.keys},activeKeyId:{value:base.activeKeyId},apiKey:{value:base.apiKey},from:{value:base.from},replyTo:{value:base.replyTo},
   sessionKey:{value:key(env.GUEST_ORDER_VIEW_SESSION_SECRET)},rateKey:{value:key(env.GUEST_ORDER_VIEW_RATE_SECRET)}})
  return Object.freeze(result)
 }catch{return Object.freeze({...disabled,code:'VIEW_CONFIG_INVALID'})}
}
function seal(config,plain,aad){
 const bytes=Buffer.from(JSON.stringify(plain)),nonce=randomBytes(12)
 try{
  if(bytes.length>32768)throw new ConfirmationError('EMAIL_PAYLOAD_TOO_LARGE')
  const cipher=createCipheriv('aes-256-gcm',config.keys.get(config.activeKeyId),nonce);cipher.setAAD(Buffer.from(aad))
  const ciphertext=Buffer.concat([cipher.update(bytes),cipher.final()])
  if(ciphertext.length>32768)throw Error()
  return {ciphertext:ciphertext.toString('base64'),nonce:nonce.toString('base64'),authTag:cipher.getAuthTag().toString('base64'),keyId:config.activeKeyId,encryptionVersion:1}
 }finally{bytes.fill(0)}
}
function open(config,material,aad){
 let plain
 try{
  const decode=(value,size)=>{if(typeof value!=='string'||value.length>45000)throw Error();const b=Buffer.from(value,'base64');if(b.toString('base64')!==value||(size&&b.length!==size))throw Error();return b}
  if(material.encryptionVersion!==1)throw Error()
  const cipher=createDecipheriv('aes-256-gcm',config.keys.get(material.keyId),decode(material.nonce,12));cipher.setAAD(Buffer.from(aad));cipher.setAuthTag(decode(material.authTag,16))
  plain=Buffer.concat([cipher.update(decode(material.ciphertext)),cipher.final()]);return JSON.parse(plain.toString('utf8'))
 }catch{throw new ConfirmationError('CREDENTIAL_AUTHENTICATION_FAILED')}finally{plain?.fill(0)}
}
const email=z.string().email().max(254)
export const recoverySchema=z.object({id:uuid,orderNumber:z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),email}).strict()
export const recoverySignal=(config,kind,value)=>createHmac('sha256',config.rateKey).update('rf:view020:'+kind+':'+value).digest('hex')
export function sealRecovery(config,input){return seal(config,input,'rf:view020:recovery:'+input.id)}
export function openRecovery(config,row){
 const input=recoverySchema.parse(open(config,row.payload,'rf:view020:recovery:'+row.id))
 if(input.id!==row.id||!equal(sha256(JSON.stringify(input)),row.digest))throw new ConfirmationError('CREDENTIAL_AUTHENTICATION_FAILED')
 return input
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function summary(order){
 const view=viewOrderSchema.parse(order.view)
 const clip=(value,max)=>Array.from(value).slice(0,max).join('')
 return {...view,createdAt:new Date(view.createdAt).toISOString(),courier:null,trackingNumber:null,items:view.items.slice(0,12).map(i=>({...i,name:clip(i.name,120),size:i.size===null?null:clip(i.size,60),
  components:i.components.slice(0,3).map(c=>({...c,name:clip(c.name,100),size:c.size===null?null:clip(c.size,60)}))})),itemCount:view.items.length,summaryVersion:1}
}
function requestFor(snapshot,token,expiry,from,replyTo){
 const link=metadataCanonicalOrigin+'/orders/view#token='+token
 const rows=snapshot.items.map(i=>`${i.name}${i.size?' ('+i.size+')':''} × ${i.quantity} — PKR ${i.lineTotal.toFixed(2)}${i.components.length?' ['+i.components.map(c=>c.name+' × '+c.quantityPerPack).join(', ')+']':''}`)
 const totals=`Subtotal: PKR ${snapshot.subtotal.toFixed(2)}\nDiscount: PKR ${snapshot.discount.toFixed(2)}\nShipping: PKR ${snapshot.shippingFee.toFixed(2)}\nTotal: PKR ${snapshot.total.toFixed(2)}`
 // Preserve the original renderer byte-for-byte for already prepared envelopes.
 const omission=snapshot.summaryVersion===1
  ? `${snapshot.itemCount-snapshot.items.length} item lines omitted from this email summary. View Your Order for full purchased item and pack details.`
  : snapshot.itemCount>12?'More items are listed on your private order page.':''
 const note='Transactional order information only; this is not a marketing subscription. Payment status shown in this email is its saved status when prepared. The private page shows current saved status.'
 const text=['Royal Fusion — Order confirmation',`Order: ${snapshot.orderNumber}`,...rows,...(omission?[omission]:[]),totals,
  `Payment method: ${snapshot.paymentMethod}`,`Payment status when prepared: ${snapshot.paymentStatus}`,'View Your Order: '+link,'Private link expires: '+expiry,note].join('\n')
 const html=`<!doctype html><html><body><h1>Order confirmation</h1><p>Order: ${esc(snapshot.orderNumber)}</p><ul>${rows.map(row=>'<li>'+esc(row)+'</li>').join('')}</ul>${omission?'<p>'+esc(omission)+'</p>':''}<p>${esc(totals).replaceAll('\n','<br>')}</p><p>${esc(snapshot.paymentMethod)} · ${esc(snapshot.paymentStatus)} when prepared</p><p><a href="${esc(link)}">View Your Order</a></p><p>Private link expires: ${esc(expiry)}</p><p>${esc(note)}</p></body></html>`
 return {from,to:[email.parse(snapshot.recipient)],reply_to:replyTo,subject:'Royal Fusion order confirmation',text,html}
}
const binding=(job,hash)=>JSON.stringify(['rf:guest-view:020',2,job.id,job.orderId,hash,new Date(job.expiresAt).toISOString()])
export function sealViewConfirmation(config,job,order){
 if(!config.dispatchEnabled||order?.id!==job.orderId)throw new ConfirmationError('ORDER_BINDING_INVALID')
 const snapshot={...summary(order),recipient:email.parse(order.customer_email.trim().toLowerCase())},token=randomBytes(32).toString('hex'),tokenHash=viewHash(token)
 // Budget the COMPLETE UTF-8 envelope, after HTML escaping and JSON serialization.
 // Remove only a deterministic suffix of email item lines. The database order,
 // saved totals, proof, expiry and full-order link are never changed.
 let envelope
 do{
  const request=requestFor(snapshot,token,new Date(job.expiresAt).toISOString(),config.from,config.replyTo)
  envelope={version:2,orderId:job.orderId,token,expiresAt:new Date(job.expiresAt).toISOString(),snapshot,request}
  if(Buffer.byteLength(JSON.stringify(envelope),'utf8')<=32768)break
  if(!snapshot.items.length)throw new ConfirmationError('EMAIL_PAYLOAD_TOO_LARGE')
  snapshot.items.pop()
 }while(true)
 return {...seal(config,envelope,binding(job,tokenHash)),tokenHash,requestDigest:sha256(JSON.stringify(envelope.request))}
}
export function openViewConfirmation(config,job,material,order){
 try{
  if(material.templateVersion!==2||!hash.safeParse(material.tokenHash).success)throw Error()
  const saved=open(config,material,binding(job,material.tokenHash))
  if(saved.version!==2||saved.orderId!==job.orderId||order?.id!==job.orderId||saved.expiresAt!==new Date(job.expiresAt).toISOString()||!hash.safeParse(saved.token).success
   ||!equal(viewHash(saved.token),material.tokenHash)||!equal(sha256(JSON.stringify(saved.request)),material.requestDigest)
   ||saved.snapshot.recipient!==order.customer_email.trim().toLowerCase()||saved.snapshot.orderNumber!==order.view.orderNumber
   ||saved.snapshot.total!==Number(order.view.total)||saved.snapshot.currency!==order.view.currency||saved.snapshot.paymentMethod!==order.view.paymentMethod)throw Error()
  const request=saved.request
  if(typeof request.from!=='string'||/[\r\n\0]/.test(request.from)||!email.safeParse(request.reply_to).success
   ||JSON.stringify(request)!==JSON.stringify(requestFor(saved.snapshot,saved.token,new Date(job.expiresAt).toISOString(),request.from,request.reply_to)))throw Error()
  return JSON.stringify(request)
 }catch{throw new ConfirmationError('CREDENTIAL_AUTHENTICATION_FAILED')}
}
export function createViewSession(config,grantId,expiresAt,now=Date.now()){
 uuid.parse(grantId);const expires=Math.min(Date.parse(expiresAt),now+30*60000)
 if(!Number.isFinite(expires)||expires<=now)throw new ConfirmationError('VIEW_UNAVAILABLE')
 const data=Buffer.from(JSON.stringify({v:20,g:grantId,e:expires,n:randomBytes(16).toString('hex')})).toString('base64url')
 return {value:data+'.'+createHmac('sha256',config.sessionKey).update('rf:view020:session:'+data).digest('base64url'),expires}
}
export function readViewSession(config,value,now=Date.now()){
 try{
  if(typeof value!=='string'||value.length>512)throw Error()
  const [data,mac,...rest]=value.split('.'),expected=createHmac('sha256',config.sessionKey).update('rf:view020:session:'+data).digest('base64url')
  if(rest.length||!mac||!equal(mac,expected))throw Error()
  const parsed=z.object({v:z.literal(20),g:uuid,e:z.number().int(),n:z.string().regex(/^[0-9a-f]{32}$/)}).strict().parse(JSON.parse(Buffer.from(data,'base64url').toString()))
  if(parsed.e<=now||parsed.e>now+30*60000)throw Error();return parsed.g
 }catch{throw new ConfirmationError('VIEW_UNAVAILABLE')}
}
