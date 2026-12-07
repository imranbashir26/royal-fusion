import {z} from 'zod'
import {claimHash} from './guestConfirmationCrypto.js'
import {CustomerOrdersService} from './customerOrdersService.js'

const codes={CLAIM_INVALID:[400,'The order claim is invalid or unavailable.'],CLAIM_EXPIRED:[410,'This claim code has expired.'],
 CLAIM_ALREADY_USED:[409,'This claim code has already been used.'],CLAIM_DISABLED:[503,'Guest-order claiming is currently unavailable.'],
 CLAIM_OUTCOME_UNCERTAIN:[503,'The result could not be confirmed. Check My Orders before trying again.'],
 CLAIM_UNAVAILABLE:[503,'Guest-order claiming is temporarily unavailable.']}
export class GuestClaimError extends Error {constructor(code){super(codes[code][1]);this.code=code;this.status=codes[code][0]}}
const resultSchema=z.object({contractVersion:z.literal(16),claimed:z.literal(true),orderId:z.string().uuid(),orderNumber:z.string().min(1).max(80),
 status:z.string().min(1).max(40),paymentStatus:z.string().min(1).max(40),revision:z.string().regex(/^[1-9][0-9]{0,18}$/)}).strict()
export class GuestOrderClaimService {
 constructor(client,{enabled=false,orders=new CustomerOrdersService(client,{logger:{warn(){}}})}={}){this.client=client;this.enabled=enabled;this.orders=orders}
 async claim(token,identity,requestId){
  if(!this.enabled)throw new GuestClaimError('CLAIM_DISABLED')
  if(!identity?.emailVerified||!z.string().uuid().safeParse(identity.id).success||typeof token!=='string'||!/^[0-9a-f]{64}$/.test(token))throw new GuestClaimError('CLAIM_INVALID')
  let response
  try{response=await this.client.rpc('claim_guest_order_016',{p_token_hash:claimHash(token),p_customer_id:identity.id,p_request_id:requestId})}
  catch{throw new GuestClaimError('CLAIM_OUTCOME_UNCERTAIN')}
  if(response?.error){
   if(['CLAIM_INVALID','CLAIM_EXPIRED','CLAIM_ALREADY_USED'].includes(response.error.message))throw new GuestClaimError(response.error.message)
   if(['40001','40P01','55P03','PGRST202','42883','42501'].includes(response.error.code))throw new GuestClaimError('CLAIM_UNAVAILABLE')
   throw new GuestClaimError('CLAIM_OUTCOME_UNCERTAIN')
  }
  const result=resultSchema.safeParse(response?.data)
  if(!result.success)throw new GuestClaimError('CLAIM_OUTCOME_UNCERTAIN')
  // Read only by the newly bound UUID. A failed read never retries a consumed claim.
  try{
   const detail=await this.orders.detail(result.data.orderId,identity.id,requestId)
   if(detail.id!==result.data.orderId||detail.orderNumber!==result.data.orderNumber)throw Error()
   return {claimed:true,order:{id:detail.id,orderNumber:detail.orderNumber,createdAt:detail.createdAt,status:detail.status,
    paymentStatus:detail.paymentStatus,paymentMethod:detail.paymentMethod,total:detail.total,currency:detail.currency,
    itemCount:detail.items.reduce((n,line)=>n+line.quantity,0),courier:detail.courier,trackingNumber:detail.trackingNumber}}
  }catch{throw new GuestClaimError('CLAIM_OUTCOME_UNCERTAIN')}
 }
}
