import { useEffect, useState } from 'react'
import { adminProductsApi, productErrorMessage } from '../services/adminProductsApi'
import type { AdminProduct } from '../services/adminProductsApi'
import { fragranceSourceLabel } from '../services/fragranceCopyContract'

export function AdminSourceFragranceSelector({ value, currentProductId, onChange }: {
  value:string; currentProductId?:string; onChange:(value:string|null)=>void
}) {
  const [search,setSearch]=useState(''),[page,setPage]=useState(1),[pages,setPages]=useState(0)
  const [items,setItems]=useState<AdminProduct[]>([]),[selected,setSelected]=useState<AdminProduct|null>(null)
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0)
  useEffect(()=>{
    if(!value){setSelected(null);return}
    const controller=new AbortController()
    adminProductsApi.get(value,{signal:controller.signal}).then(product=>{if(!controller.signal.aborted)setSelected(product)}).catch(()=>{/* Preserve an existing optional relationship even when its label cannot be loaded. */})
    return()=>controller.abort()
  },[value])
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setError('')
    const timer=window.setTimeout(()=>{
      adminProductsApi.list({page,pageSize:25,search,status:'All',productType:'fragrance'},{signal:controller.signal}).then(result=>{
        if(controller.signal.aborted)return;setItems(result.items.filter(item=>item.id!==currentProductId));setPages(result.totalPages)
      }).catch(cause=>{if(!controller.signal.aborted)setError(productErrorMessage(cause))}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    },300)
    return()=>{window.clearTimeout(timer);controller.abort()}
  },[search,page,currentProductId,retry])
  const candidates=selected&&!items.some(item=>item.id===selected.id)?[selected,...items]:items
  return <div className="admin-product-source md:col-span-2"><p className="font-semibold text-burgundy">Source fragrance <span className="text-xs font-normal">(optional)</span></p>
    <p className="text-xs text-brownroyal/70">Search an existing perfume or Attar. This relationship changes only when you select or clear a source.</p>
    <div className="grid gap-3 sm:grid-cols-2"><label className="admin-field">Search name or SKU<input type="search" value={search} maxLength={120} onChange={event=>{setSearch(event.target.value);setPage(1)}} onKeyDown={event=>{if(event.key==='Enter')event.preventDefault()}}/></label>
      <label className="admin-field">Source fragrance<select value={value} disabled={loading||Boolean(error)} onChange={event=>{setSelected(candidates.find(item=>item.id===event.target.value)??null);onChange(event.target.value||null)}}><option value="">No source assignment</option>{value&&!candidates.some(item=>item.id===value)&&<option value={value}>Current saved source</option>}{candidates.map(item=><option value={item.id} key={item.id}>{fragranceSourceLabel(item)}</option>)}</select></label></div>
    <div className="flex flex-wrap items-center gap-3 text-xs" aria-live="polite">{loading?'Loading fragrances…':error?<span role="alert">{error} <button className="underline" type="button" onClick={()=>setRetry(value=>value+1)}>Retry</button></span>:`${items.length} results on this page`}
      <button type="button" className="admin-button-secondary" disabled={loading||page<=1} onClick={()=>setPage(value=>value-1)}>Previous</button><span>Page {page} of {Math.max(1,pages)}</span><button type="button" className="admin-button-secondary" disabled={loading||page>=pages} onClick={()=>setPage(value=>value+1)}>Next</button>
    </div>
  </div>
}
