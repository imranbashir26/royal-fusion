import {useEffect,useRef,useState} from 'react'
import type {FormEvent} from 'react'
import {guestOrderViewClient} from '../../services/guestOrderViewClient'

export function GuestOrderLinkRequestForm() {
  const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
  const requestId=useRef<string|null>(null)
  useEffect(()=>{let active=true;void guestOrderViewClient.capabilities().then(c=>{if(active)setEnabled(c.recoveryEnabled)}).catch(()=>{});return()=>{active=false}},[])
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy)return
    const data=new FormData(event.currentTarget),form=event.currentTarget
    requestId.current??=crypto.randomUUID();setBusy(true);setMessage('')
    try{
      await guestOrderViewClient.recover({id:requestId.current,orderNumber:String(data.get('orderNumber')??'').trim(),email:String(data.get('email')??'').trim().toLowerCase()})
      setMessage('If those details are eligible, a private link will be emailed. Please check your inbox or contact order support.')
      form.reset();requestId.current=null
    }catch{setMessage('The request could not be confirmed. Try again or contact order support.')}
    finally{setBusy(false)}
  }
  if(!enabled)return null
  return <form onSubmit={event=>void submit(event)} className="space-y-3 rounded-xl border border-champagne/40 p-4" aria-label="Request a private order link">
    <h2 className="font-semibold">Guest order? Request a private link</h2>
    <p className="text-sm">Enter your order number and original checkout email. Access is provided through the private email link; these details alone do not open an order.</p>
    <label className="block text-sm">Order number<input name="orderNumber" required maxLength={80} pattern="[A-Za-z0-9_-]+" autoComplete="off" className="mt-1 block w-full rounded border p-2" onChange={()=>{requestId.current=null}} /></label>
    <label className="block text-sm">Original checkout email<input name="email" required type="email" maxLength={254} autoComplete="email" className="mt-1 block w-full rounded border p-2" onChange={()=>{requestId.current=null}} /></label>
    <button type="submit" disabled={busy} className="rounded border border-royal-burgundy px-4 py-2 font-semibold">{busy?'Requesting…':'Email a private link'}</button>
    {message&&<p role="status" className="text-sm">{message}</p>}
  </form>
}
