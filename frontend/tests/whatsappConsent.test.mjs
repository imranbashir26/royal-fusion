import assert from 'node:assert/strict'
import test from 'node:test'
import { createCheckoutIntentStore } from '../src/store/checkoutIntentStore.ts'
import { validIntent } from '../src/store/checkoutAttempt.ts'
import { createCheckoutClient } from '../src/services/checkoutClient.ts'
const variantId='b35b3be7-a7dd-4c70-9c14-d1a9394d4711',productId='45852db8-8b83-425e-8d1f-4112958ed505',id='70000000-0000-4000-8000-000000000001'
const request={items:[{variantId,quantity:1}],contact:{name:'Fixture',email:'fixture@example.invalid',phone:'00000000000'},shipping:{address:'Fictional address',city:'Karachi',province:'Sindh',notes:''},paymentMethod:'Cash on Delivery',couponCode:'',quoteFingerprint:'a'.repeat(64)}
const lines=[{lineId:JSON.stringify([productId,variantId]),entryId:'71000000-0000-4000-8000-000000000001',variantId,quantity:1}]
for(const consent of [true,false])test(`consent=${consent} survives immutable saved intent, refresh and changed retries`,()=>{
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
  const store=createCheckoutIntentStore(storage,()=>id),frozen=store.getState().freeze({...request,whatsappConsent:consent},lines)
  assert.equal(frozen.request.whatsappConsent,consent);assert.throws(()=>{frozen.request.whatsappConsent=!consent},TypeError)
  const restored=createCheckoutIntentStore(storage)
  assert.equal(restored.getState().intent.request.whatsappConsent,consent)
  assert.equal(restored.getState().freeze({...request,whatsappConsent:!consent},lines).request.whatsappConsent,consent)
  const legacy=structuredClone(frozen);delete legacy.request.whatsappConsent;assert.equal(validIntent(legacy),true)
  for(const invalid of [null,undefined,0,'true',{}])assert.equal(validIntent({...frozen,request:{...frozen.request,whatsappConsent:invalid}}),false)
})
test('V1/V2 clients send explicit consent and preserve omission for historical frozen attempts',async()=>{
  for(const version of ['v1','v2'])for(const consent of [undefined,false,true]){
    let sent
    const receipt={id,idempotencyKey:id,orderNumber:'RF-20261219-1234ABCD',status:'Pending',paymentStatus:'Unpaid',paymentMethod:'Cash on Delivery',subtotal:100,discount:0,shippingFee:20,total:120,currency:'PKR',idempotent:false}
    const fetcher=async(url,options)=>{
      if(url.endsWith('/session'))return new Response(JSON.stringify({data:{authenticated:false,csrfToken:'fixture'}}))
      sent=JSON.parse(options.body);return new Response(JSON.stringify({data:receipt}))
    }
    const body={...request,idempotencyKey:id,...(consent===undefined?{}:{whatsappConsent:consent})}
    await createCheckoutClient(fetcher,'/api',version).createOrder(body)
    assert.equal(Object.hasOwn(sent,'whatsappConsent'),consent!==undefined);assert.equal(sent.whatsappConsent,consent)
    assert.equal('total' in sent,false)
  }
})
