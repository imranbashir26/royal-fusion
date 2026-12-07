import {useEffect,useRef,useState} from 'react'
import {customerOrderClaimsClient} from '../../services/customerOrderClaimsClient'
import {isCustomerSessionError} from '../../services/customerOrdersClient'
import {useCustomerAuthStore} from '../../store/customerAuthStore'
import {Button} from '../common/Button'

export function GuestOrderClaimForm({onClaimed}:{onClaimed:()=>void}){
 const customerId=useCustomerAuthStore(s=>s.currentCustomer?.id)
 const [enabled,setEnabled]=useState(false),[token,setToken]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const pending=useRef(false),alive=useRef(true)
 useEffect(()=>{alive.current=true;setToken('');setMessage('');const controller=new AbortController()
  void customerOrderClaimsClient.available(controller.signal).then(value=>{if(!controller.signal.aborted)setEnabled(value)}).catch(()=>{})
  return()=>{alive.current=false;controller.abort()}
 },[customerId])
 if(!enabled||!customerId)return null
 return <section className="rounded-xl border border-champagne/40 bg-marble/40 p-4" aria-labelledby="guest-claim-heading">
  <h4 id="guest-claim-heading" className="font-serif text-lg font-semibold text-burgundy">Add a guest order</h4>
  <p className="mt-1 text-xs leading-relaxed text-brownroyal/80">Use the private code in your order confirmation email. Your verified account must use the original order email. Codes expire seven days after the order was created.</p>
  <form className="mt-3 space-y-3" autoComplete="off" onSubmit={async event=>{
   event.preventDefault();if(pending.current||!customerId)return
   pending.current=true;setBusy(true);setMessage('');const value=token;setToken('')
   try{await customerOrderClaimsClient.claim(value,customerId)
    if(alive.current&&useCustomerAuthStore.getState().currentCustomer?.id===customerId){setMessage('Order added to My Orders.');onClaimed()}
   }catch(error){if(alive.current&&useCustomerAuthStore.getState().currentCustomer?.id===customerId){
    if(isCustomerSessionError(error))useCustomerAuthStore.getState().expireSession(customerId)
    setMessage(error instanceof Error?error.message:'Claiming is temporarily unavailable.')
   }}finally{pending.current=false;if(alive.current)setBusy(false)}
  }}>
   <label className="block text-xs font-semibold text-brownroyal" htmlFor="guest-claim-code">One-time claim code</label>
   <input id="guest-claim-code" type="password" value={token} onChange={event=>setToken(event.target.value.trim())} maxLength={64}
    autoComplete="off" spellCheck={false} autoCapitalize="none" data-1p-ignore data-lpignore="true" disabled={busy}
    className="w-full rounded-lg border border-champagne/50 bg-white px-3 py-2 text-sm text-brownroyal focus:border-burgundy focus:outline-none"
    aria-describedby="guest-claim-note" />
   <p id="guest-claim-note" className="text-xs text-brownroyal/70">Keep this code private. It is cleared after submission; it is never saved in this browser.</p>
   <Button size="sm" type="submit" disabled={busy||!/^[0-9a-f]{64}$/.test(token)}>{busy?'Adding order…':'Add to My Orders'}</Button>
   {message&&<p role="status" className="text-sm text-burgundy">{message}</p>}
  </form>
 </section>
}
