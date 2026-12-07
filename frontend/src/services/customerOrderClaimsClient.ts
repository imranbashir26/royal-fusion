import {CustomerOrderApiError,type CustomerOrderSummary} from './customerOrdersClient.ts'

const messages:Record<string,string>={CLAIM_INVALID:'The claim code is invalid or unavailable.',CLAIM_EXPIRED:'This claim code has expired.',
 CLAIM_ALREADY_USED:'This code has already been used. Check My Orders.',CLAIM_DISABLED:'Guest-order claiming is currently unavailable.',
 CLAIM_OUTCOME_UNCERTAIN:'The result could not be confirmed. Check My Orders before trying again.',CLAIM_UNAVAILABLE:'Claiming is temporarily unavailable.',
 RATE_LIMITED:'Too many attempts. Please wait before trying again.',AUTH_REQUIRED:'Please sign in again.',EMAIL_VERIFICATION_REQUIRED:'Verify your email before claiming.',
 CSRF_INVALID:'Your session could not be verified. Refresh your account session before trying again.',PERMISSION_DENIED:'This account cannot claim the order.'}
const isId=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
export function createCustomerOrderClaimsClient(fetcher:typeof fetch=fetch,base=import.meta.env?.VITE_API_URL||'/api'){
 async function json(response:Response){const result=await response.json().catch(()=>null);if(!response.ok){const candidate=String(result?.error?.code??'CLAIM_UNAVAILABLE'),code=Object.hasOwn(messages,candidate)?candidate:'CLAIM_UNAVAILABLE';throw new CustomerOrderApiError(code,messages[code],response.status)}return result?.data}
 return {
  async available(signal?:AbortSignal){try{const data=await json(await fetcher(base+'/v1/customer/order-claims',{credentials:'include',cache:'no-store',signal}));return data?.enabled===true}catch(error){if(signal?.aborted)throw error;return false}},
  async claim(token:string,customerId:string):Promise<CustomerOrderSummary>{
   if(!/^[0-9a-f]{64}$/.test(token))throw new CustomerOrderApiError('CLAIM_INVALID',messages.CLAIM_INVALID)
   let session:Record<string,unknown>
   try{session=await json(await fetcher(base+'/v1/auth/session',{credentials:'include',cache:'no-store'}))}catch{throw new CustomerOrderApiError('AUTH_REQUIRED',messages.AUTH_REQUIRED,401)}
   const identity=session?.identity as {id?:unknown;emailVerified?:unknown}|undefined
   if(!session||session.authenticated!==true||session.administrator||identity?.id!==customerId||identity?.emailVerified!==true||typeof session.csrfToken!=='string')throw new CustomerOrderApiError('AUTH_REQUIRED',messages.AUTH_REQUIRED,401)
   let response:Response
   try{response=await fetcher(base+'/v1/customer/order-claims',{method:'POST',credentials:'include',cache:'no-store',redirect:'error',
    headers:{'Content-Type':'application/json','X-RF-CSRF':session.csrfToken},body:JSON.stringify({claimToken:token})})}
   catch{throw new CustomerOrderApiError('CLAIM_OUTCOME_UNCERTAIN',messages.CLAIM_OUTCOME_UNCERTAIN,0)}
   const result=await json(response),order=result?.order
   const keys=['id','orderNumber','createdAt','status','paymentStatus','paymentMethod','total','currency','itemCount','courier','trackingNumber']
   if(result?.claimed!==true||Object.keys(result).some(key=>!['claimed','order'].includes(key))||!order||Object.keys(order).length!==keys.length
    ||Object.keys(order).some(key=>!keys.includes(key))||!isId(order.id)||!['orderNumber','createdAt','status','paymentStatus','paymentMethod'].every(key=>typeof order[key]==='string')
    ||typeof order.total!=='number'||!Number.isFinite(order.total)||order.total<0||order.currency!=='PKR'
    ||!Number.isSafeInteger(order.itemCount)||order.itemCount<1||!Number.isFinite(Date.parse(order.createdAt))
    ||![order.courier,order.trackingNumber].every(value=>value===null||typeof value==='string'))
    throw new CustomerOrderApiError('CLAIM_OUTCOME_UNCERTAIN',messages.CLAIM_OUTCOME_UNCERTAIN,0)
   return order
  },
 }
}
export const customerOrderClaimsClient=createCustomerOrderClaimsClient()
