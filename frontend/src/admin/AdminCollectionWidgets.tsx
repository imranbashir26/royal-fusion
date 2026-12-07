import { Check, Image, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { adminProductsApi, productErrorMessage } from '../services/adminProductsApi'
import type { AdminProduct, ProductListOptions } from '../services/adminProductsApi'
import { adminCategoriesApi, categoryErrorMessage } from '../services/adminCategoriesApi'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminErrorState, AdminPagination, AdminStatusBadge } from './AdminUi'

export interface CollectionMember {
  id:string;name:string;slug:string;status:string;active:boolean;sku?:string;bottleSize?:string;mainImageUrl?:string
}

export function CollectionThumbnail({url,alt=''}:{url?:string;alt?:string}) {
  const [broken,setBroken]=useState(false)
  useEffect(()=>setBroken(false),[url])
  return <span className="collection-thumbnail">{url&&!broken?<img src={url} alt={alt} loading="lazy" onError={()=>setBroken(true)}/>:<Image size={22} aria-label="No image available"/>}</span>
}

export function CollectionProductIdentity({product}:{product:{name:string;sku?:string;slug?:string;mainImageUrl?:string}}) {
  return <div className="collection-product-identity"><CollectionThumbnail url={product.mainImageUrl}/><div><strong>{product.name}</strong><small>{product.sku||product.slug||'SKU unavailable'}</small></div></div>
}

export function CollectionCatalogueSearch({mode,disabled,members=[],onAdd,onBrowse}:{
  mode:'membership'|'banner';disabled:boolean;members?:CollectionMember[];onAdd?:(product:AdminProduct)=>void;onBrowse?:(product:AdminProduct)=>void
}) {
  const {can,refreshSession}=useAdminAuth()
  const allowed=can('products:read')
  const [query,setQuery]=useState(''),[page,setPage]=useState(1),[categoryId,setCategoryId]=useState('')
  const [productType,setProductType]=useState<''|NonNullable<ProductListOptions['productType']>>('')
  const [products,setProducts]=useState<AdminProduct[]>([]),[pages,setPages]=useState(0),[total,setTotal]=useState(0)
  const [categories,setCategories]=useState<{id:string;name:string}[]>([]),[categoryError,setCategoryError]=useState('')
  const [loading,setLoading]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0)
  useEffect(()=>{
    if(!allowed)return
    let live=true
    adminCategoriesApi.list({status:'All'}).then(rows=>{if(live)setCategories(rows.map(({id,name})=>({id,name})))}).catch(cause=>{if(live)setCategoryError(categoryErrorMessage(cause))})
    return()=>{live=false}
  },[allowed])
  useEffect(()=>{
    if(!allowed)return
    const controller=new AbortController();setLoading(true);setError('')
    const timer=window.setTimeout(()=>{
      adminProductsApi.list({page,pageSize:25,search:query,status:mode==='banner'?'Published':'All',categoryId:categoryId||undefined,productType:productType||undefined},{signal:controller.signal}).then(result=>{
        if(controller.signal.aborted)return
        if(page>1&&page>result.totalPages){setPage(Math.max(1,result.totalPages));return}
        setProducts(result.items);setPages(result.totalPages);setTotal(result.total)
      }).catch(cause=>{
        if(controller.signal.aborted)return
        if(cause instanceof Error&&'status'in cause&&cause.status===401)void refreshSession().catch(()=>{})
        setProducts([]);setError(productErrorMessage(cause))
      }).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    },250)
    return()=>{controller.abort();window.clearTimeout(timer)}
  },[allowed,mode,page,query,categoryId,productType,reload,refreshSession])
  if(!allowed)return <p className="collection-help">Product-read permission is required to search catalogue products.</p>
  return <fieldset disabled={disabled} className="collection-catalogue-search"><legend>{mode==='banner'?'Find published product photography':'Find products to assign'}</legend>
    <div className="collection-search-controls"><label className="admin-field">Product name or SKU<input type="search" maxLength={120} value={query} onChange={event=>{setQuery(event.target.value);setPage(1)}} onKeyDown={event=>{if(event.key==='Enter')event.preventDefault()}} placeholder="Search the catalogue"/></label>
      <label className="admin-field">Category<select value={categoryId} onChange={event=>{setCategoryId(event.target.value);setPage(1)}}><option value="">All categories</option>{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label className="admin-field">Product type<select value={productType} onChange={event=>{setProductType(event.target.value as typeof productType);setPage(1)}}><option value="">All individual products</option><option value="perfume">Perfumes</option><option value="attar">Attars</option><option value="tester">Individual testers</option></select></label>
    </div>
    {categoryError&&<p className="collection-help" role="alert">Category filters unavailable: {categoryError}</p>}
    {error&&<AdminErrorState message={error} retry={()=>setReload(value=>value+1)}/>}
    {loading?<p role="status" className="collection-empty">Searching catalogue…</p>:!products.length&&!error?<p className="collection-empty">No matching products.</p>:<ul className="collection-product-results">{products.map(product=>{
      const assigned=members.some(member=>member.id===product.id)
      return <li key={product.id}><CollectionProductIdentity product={{name:product.name,sku:String(product.sku??''),slug:String(product.slug??''),mainImageUrl:product.image}}/>
        <div className="collection-result-meta"><span>{String(product.bottleSize||'Size unavailable')}</span><AdminStatusBadge value={product.status}/>{product.active===false&&<small>Inactive</small>}</div>
        {mode==='membership'?<button type="button" className="admin-button-secondary collection-button" disabled={assigned||members.length>=100} onClick={()=>onAdd?.(product)}>{assigned?<Check size={15} aria-hidden="true"/>:<Plus size={15} aria-hidden="true"/>}{assigned?'Assigned':'Add Product'}</button>
          :<button type="button" className="admin-button-secondary collection-button" disabled={product.status!=='Published'||product.active!==true} onClick={()=>onBrowse?.(product)}><Image size={15} aria-hidden="true"/>View Images</button>}
      </li>
    })}</ul>}
    <AdminPagination page={page} pages={pages} total={total} noun="products" disabled={disabled||loading} previous={()=>setPage(value=>Math.max(1,value-1))} next={()=>setPage(value=>value+1)}/>
  </fieldset>
}
