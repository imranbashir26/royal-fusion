import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {guestOrderViewClient,peekViewToken,clearViewToken} from '../services/guestOrderViewClient'
import type {GuestViewedOrder} from '../services/guestOrderViewClient'
import {GuestOrderLinkRequestForm} from '../components/account/GuestOrderLinkRequestForm'
import {formatCheckoutCurrency} from '../utils/checkoutMoney'

// Intentionally rendered outside storefront/auth/SEO/analytics providers.
export function GuestOrderViewPage(){
  const [token,setToken]=useState(peekViewToken),[order,setOrder]=useState<GuestViewedOrder|null>(null),[busy,setBusy]=useState(false),[enabled,setEnabled]=useState(false),[error,setError]=useState('')
  useEffect(()=>{
    clearViewToken();let active=true
    document.title='View Your Order | Royal Fusion'
    void guestOrderViewClient.capabilities().then(async c=>{
      if(!active)return;setEnabled(c.enabled)
      if(!c.enabled){setError('Private order viewing is currently unavailable.');return}
      if(!token){try{const saved=await guestOrderViewClient.detail();if(active)setOrder(saved)}catch{if(active)setError('Open your private email link, request a fresh link below, or contact order support.')}}
    }).catch(()=>{if(active)setError('Private order viewing is currently unavailable.')})
    return()=>{active=false}
  },[token])
  async function view(){
    if(busy||!enabled||!token)return;setBusy(true);setError('')
    try{setOrder(await guestOrderViewClient.exchange(token));setToken('')}
    catch{setError('This private link is unavailable. Request a fresh link or contact order support.')}
    finally{setBusy(false)}
  }
  return <main className="container-lux max-w-3xl space-y-6 px-4 py-10">
    <h1 className="font-serif text-3xl text-royal-burgundy">View Your Order</h1>
    <p className="text-sm">Private access to one saved order. This does not create an account or claim ownership.</p>
    {error&&<p role="status">{error}</p>}
    {token&&<button disabled={busy||!enabled} onClick={()=>void view()} className="rounded bg-royal-burgundy px-5 py-3 font-semibold text-white">{busy?'Opening…':'View order'}</button>}
    {order&&<section aria-label="Your saved order" className="space-y-5 rounded-xl border border-champagne/50 p-5">
      <p className="break-all font-sans text-2xl font-semibold">{order.orderNumber}</p><p>{new Date(order.createdAt).toLocaleDateString()}</p>
      <dl className="space-y-2"><div>Order status: <strong>{order.status}</strong></div><div>Payment status: <strong>{order.paymentStatus}</strong></div><div>Payment method: {order.paymentMethod}</div></dl>
      <ul className="space-y-4" aria-label="Purchased items">{order.items.map((item,index)=><li key={index}><p>{item.name}{item.size?' · '+item.size:''} × {item.quantity}</p><p>{formatCheckoutCurrency(item.unitPrice)} each · {formatCheckoutCurrency(item.lineTotal)}</p>
        {item.components.length>0&&<ul>{item.components.map((component,i)=><li key={i}>{component.name}{component.size?' · '+component.size:''} · {component.quantityPerPack} per pack ({component.totalPhysicalQuantity} units)</li>)}</ul>}</li>)}</ul>
      <dl>{([['Subtotal',order.subtotal],['Discount',order.discount],['Shipping',order.shippingFee],['Total',order.total]] as const).map(([label,value])=><div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd>{formatCheckoutCurrency(value)}</dd></div>)}</dl>
      <p>Courier: {order.courier||'Not yet available'}</p><p className="break-all">Tracking number: {order.trackingNumber||'Not yet available'}</p>
      <p className="text-sm">This page shows saved order information, not live courier tracking.</p>
      <button className="underline" disabled={busy} onClick={()=>{setBusy(true);void guestOrderViewClient.detail().then(setOrder).catch(()=>{setOrder(null);setError('Access expired or was revoked. Request a fresh link or contact order support.')}).finally(()=>setBusy(false))}}>Refresh saved status</button>
    </section>}
    {!order&&<GuestOrderLinkRequestForm />}
    <p><Link className="underline" to="/contact?topic=order-tracking">Missing, expired or unavailable link? Contact order support.</Link></p>
    <p><Link className="underline" to="/">Return to Royal Fusion</Link></p>
  </main>
}
