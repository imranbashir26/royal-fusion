import { Edit, Image, LockKeyhole, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { adminCategoriesApi, categoryErrorMessage } from '../services/adminCategoriesApi'
import type { AdminCategoryListResponse } from '../services/adminCategoriesApi'
import { adminProductsApi, productErrorMessage } from '../services/adminProductsApi'
import type { AdminProduct } from '../services/adminProductsApi'
import type { CollectionBannerOption } from '../services/adminCollectionsApi'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminStatusBadge } from './AdminUi'
import './AdminCategories.css'

type CategoryRecord = Record<string,unknown> & {id?:string}
const coreNames=new Set(['perfumes','attars','gift-sets','testers'])
const normalize=(value:unknown)=>String(value??'').trim().toLowerCase().replace(/[\s_]+/g,'-')
export const coreCategory=(category:CategoryRecord)=>category.isCore===true||coreNames.has(normalize(category.slug))||coreNames.has(normalize(category.name))
const count=(value:unknown)=>typeof value==='number'?value.toLocaleString('en-PK'):'—'

export function AdminCategorySummary({summary}:{summary?:AdminCategoryListResponse['summary']}) {
  return <section className="admin-category-summary" aria-label="Complete category counts">
    {(['totalCategories','publishedCategories','assignedProducts'] as const).map((key,index)=><div className="admin-panel" key={key}><p>{['Total Categories','Published Categories','Assigned Products'][index]}</p><strong>{count(summary?.[key])}</strong><small>{key==='assignedProducts'?'Distinct products across primary and additional memberships':key==='publishedCategories'?'Published status · active setting remains independent':'All categories · independent of current filters'}</small></div>)}
  </section>
}

function CategoryThumbnail({category}:{category:CategoryRecord}) {
  const url=String(category.imageUrl||category.image||'')
  const [broken,setBroken]=useState(false)
  useEffect(()=>setBroken(false),[url])
  return <span className="admin-category-thumbnail">{url&&!broken?<img src={url} alt="" loading="lazy" onError={()=>setBroken(true)}/>:<Image size={22} aria-label="No category image"/>}</span>
}

export function AdminCategoryTable({items,canEdit,canBrowseProducts,onEdit,onDelete}:{
  items:CategoryRecord[];canEdit:boolean;canBrowseProducts:boolean;onEdit:(category:CategoryRecord)=>void;onDelete:(category:CategoryRecord)=>void
}) {
  return <><div className="admin-category-table-scroll" role="region" aria-label="Fragrance categories" tabIndex={0}><table className="admin-category-table"><thead><tr>{['Category','Assigned products','Order','Homepage','Active','Publication','Actions'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{items.map(category=><tr key={category.id}>
      <td><div className="admin-category-identity"><CategoryThumbnail category={category}/><div><strong>{String(category.name)}</strong><small>/{String(category.slug)}</small>{coreCategory(category)&&<span className="admin-category-core"><LockKeyhole size={11} aria-hidden="true"/>Core category</span>}</div></div></td>
      <td className="admin-category-count"><strong>{count(category.productCount)}</strong>{canBrowseProducts&&Number(category.primaryProductCount)>0&&<Link to={`/admin/products?${new URLSearchParams({categoryId:String(category.id)})}`}>View primary products ({count(category.primaryProductCount)})</Link>}{canBrowseProducts&&Number(category.packProductCount)>0&&<Link to="/admin/tester-packs">Discovery Packs ({count(category.packProductCount)})</Link>}</td>
      <td className="tabular-nums">{String(category.displayOrder??0)}</td><td><span className="admin-category-indicator">{category.showOnHomepage?'Enabled':'Disabled'}</span></td>
      <td><AdminStatusBadge value={category.active?'Active':'Inactive'}/></td><td><AdminStatusBadge value={String(category.status)}/></td>
      <td><div className="admin-category-actions">{canEdit&&<><button type="button" className="admin-button-secondary admin-category-button" onClick={()=>onEdit(category)}><Edit size={15} aria-hidden="true"/>Edit</button><button type="button" className="admin-category-danger admin-category-button" disabled={coreCategory(category)||category.canDelete!==true} title={coreCategory(category)?'Core categories cannot be deleted.':'Deletion is unavailable until existing dependencies can be protected transactionally.'} onClick={()=>onDelete(category)}><Trash2 size={15} aria-hidden="true"/>Delete</button></>}</div></td>
    </tr>)}</tbody></table></div><p className="admin-category-help px-4 py-3">Assigned counts include all saved memberships without duplicate counting. Product links show primary-category individual products; Discovery Packs remain in Tester Packs. Deletion is unavailable to protect category dependencies.</p></>
}

function CategoryToggle({label,description,checked,onChange}:{label:string;description:string;checked:boolean;onChange:(value:boolean)=>void}) {
  return <div className="admin-category-toggle-row"><div><strong>{label}</strong><p>{description}</p></div><span className="admin-category-toggle-control"><button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={()=>onChange(!checked)}><span/></button><small aria-hidden="true">{checked?'On':'Off'}</small></span></div>
}

function CategoryImagePicker({form,onChange}:{form:CategoryRecord;onChange:(patch:CategoryRecord)=>void}) {
  const {can}=useAdminAuth()
  const canBrowse=can('products:read')&&can('categories:manage')
  const [search,setSearch]=useState(''),[page,setPage]=useState(1),[pages,setPages]=useState(0)
  const [products,setProducts]=useState<AdminProduct[]>([]),[images,setImages]=useState<CollectionBannerOption[]>([])
  const [loading,setLoading]=useState(false),[choosing,setChoosing]=useState(false),[error,setError]=useState(''),[source,setSource]=useState(''),[retry,setRetry]=useState(0)
  const [broken,setBroken]=useState(false)
  const imageUrl=String(form.imageUrl??form.image??'')
  const sequence=useRef(0)
  useEffect(()=>setBroken(false),[imageUrl])
  useEffect(()=>()=>{sequence.current++},[])
  useEffect(()=>{
    if(!canBrowse)return
    const controller=new AbortController();setLoading(true)
    const timer=window.setTimeout(()=>{
      adminProductsApi.list({page,pageSize:25,search,status:'Published'},{signal:controller.signal}).then(result=>{
        if(controller.signal.aborted)return;setProducts(result.items.filter(product=>product.active!==false));setPages(result.totalPages);setError('')
      }).catch(cause=>{if(!controller.signal.aborted){setProducts([]);setError(productErrorMessage(cause))}}).finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    },300)
    return()=>{window.clearTimeout(timer);controller.abort()}
  },[canBrowse,search,page,retry])
  const choose=async(product:AdminProduct)=>{
    const request=++sequence.current;setChoosing(true);setSource(product.name);setImages([]);setError('')
    try{const rows=await adminCategoriesApi.imageOptions(product.id);if(request!==sequence.current)return;setImages(rows);if(!rows.length)setError('This product has no reusable photography with a recorded media identity.')}
    catch(cause){if(request===sequence.current)setError(categoryErrorMessage(cause))}
    finally{if(request===sequence.current)setChoosing(false)}
  }
  const changeImage=(url:string)=>onChange({image:url,imageUrl:url})
  return <div className="admin-category-image-editor">
    <div className="admin-category-image-current"><div className="admin-category-image-preview">{imageUrl&&!broken?<img src={imageUrl} alt={`${String(form.name||'Fragrance')} category image`} onError={()=>setBroken(true)}/>:<span><Image size={28} aria-hidden="true"/>{imageUrl?'Image unavailable':'No category image selected'}</span>}</div>
      <div><label className="admin-field">Category image URL<input type="text" maxLength={1000} value={imageUrl} placeholder="https://… or /assets/…" onChange={event=>changeImage(event.target.value)}/></label><p className="admin-category-help">Use a validated HTTPS or root-relative image URL. New Cloudinary references must match recorded, published product photography.</p><button type="button" className="admin-button-secondary admin-category-button" disabled={!imageUrl} onClick={()=>changeImage('')}><X size={15} aria-hidden="true"/>Remove image reference</button></div>
    </div>
    <details className="admin-category-image-library"><summary>Select or replace with existing product photography</summary>
      {!canBrowse?<p className="admin-category-help">Product-read and category-management permissions are required to browse saved photography.</p>:<>
        <label className="admin-field">Search published products by name or SKU<input type="search" maxLength={120} value={search} onChange={event=>{setSearch(event.target.value);setPage(1)}} onKeyDown={event=>{if(event.key==='Enter')event.preventDefault()}}/></label>
        {loading?<p role="status" className="admin-category-help">Loading products…</p>:<div className="admin-category-source-products">{products.map(product=><button key={product.id} type="button" className="admin-button-secondary" disabled={choosing} onClick={()=>void choose(product)}>{product.name}<small>{String(product.sku||'')} · Browse images</small></button>)}{!products.length&&!error&&<p className="admin-category-help">No published, active products on this page.</p>}</div>}
        <div className="admin-category-library-pager"><button type="button" className="admin-button-secondary" disabled={loading||page<=1} onClick={()=>setPage(value=>value-1)}>Previous</button><span>Page {page} of {Math.max(1,pages)}</span><button type="button" className="admin-button-secondary" disabled={loading||page>=pages} onClick={()=>setPage(value=>value+1)}>Next</button></div>
        {choosing&&<p role="status" className="admin-category-help">Loading recorded images for {source}…</p>}
        {images.length>0&&<div className="admin-category-image-options">{images.map(image=><button key={image.mediaId} type="button" className={imageUrl===image.secureUrl?'is-selected':''} aria-pressed={imageUrl===image.secureUrl} onClick={()=>changeImage(image.secureUrl)}><img src={image.secureUrl} alt={image.altText||`${image.sourceProductName} ${image.slots.join(', ')}`}/><span>{image.sourceProductName}</span><small>{image.slots.join(' · ')}</small></button>)}</div>}
      </>}
      {error&&<p role="alert" className="admin-error">{error} <button type="button" className="underline" onClick={()=>setRetry(value=>value+1)}>Retry product search</button></p>}
      <p className="admin-category-help">Selection stores a reference only. Removing or replacing this reference does not upload, claim, transfer or delete an asset. Direct category uploads and separately saved image alt text are unavailable in the current schema.</p>
    </details>
  </div>
}

export function AdminCategoryFormSections({form,onChange}:{form:CategoryRecord;onChange:(patch:CategoryRecord)=>void}) {
  const protectedCategory=Boolean(form.id)&&coreCategory(form)
  return <div className="admin-category-form-sections">
    <fieldset className="admin-category-editor-section"><legend>Basic Information</legend>
      {protectedCategory&&<p className="admin-category-core-notice"><LockKeyhole size={15} aria-hidden="true"/>Core category name and slug are protected to preserve storefront routes and product classification.</p>}
      <div className="admin-category-fields"><label className="admin-field">Category name<input required maxLength={100} readOnly={protectedCategory} value={String(form.name??'')} onChange={event=>onChange({name:event.target.value})}/></label><label className="admin-field">Slug<input required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" readOnly={protectedCategory} value={String(form.slug??'')} onChange={event=>onChange({slug:event.target.value})}/></label><label className="admin-field admin-category-field-wide">Description<textarea rows={3} maxLength={1000} value={String(form.description??'')} onChange={event=>onChange({description:event.target.value})}/></label><div className="admin-category-field-wide"><CategoryImagePicker form={form} onChange={onChange}/></div></div>
    </fieldset>
    <fieldset className="admin-category-editor-section"><legend>Visibility & Publishing</legend><div className="admin-category-fields">
      <label className="admin-field">Display order<input type="number" required min={0} step={1} value={String(form.displayOrder??0)} onChange={event=>onChange({displayOrder:event.target.value})}/><span className="admin-category-help">Lower values appear first; names break ordering ties.</span></label>
      <label className="admin-field">Publication status<select value={String(form.status??'Draft')} onChange={event=>onChange({status:event.target.value})}>{['Draft','Published','Unpublished','Archived'].map(status=><option key={status}>{status}</option>)}</select><span className="admin-category-help">Public category selection requires Published and Active. Archived saves inactive; existing assignments remain.</span></label>
      <div className="admin-category-field-wide"><CategoryToggle label="Homepage visibility" description="Stores the homepage preference. The current storefront does not automatically place categories on the homepage from this flag." checked={Boolean(form.showOnHomepage)} onChange={showOnHomepage=>onChange({showOnHomepage})}/></div>
      <div className="admin-category-field-wide"><CategoryToggle label="Active" description="Controls public and product-selector eligibility alongside publication status. It does not remove product assignments." checked={Boolean(form.active)} onChange={active=>onChange({active})}/></div>
    </div></fieldset>
    <fieldset className="admin-category-editor-section"><legend>SEO Settings</legend><div className="admin-category-fields">
      <label className="admin-field admin-category-field-wide">SEO title<input maxLength={200} value={String(form.seoTitle??'')} onChange={event=>onChange({seoTitle:event.target.value})}/><span className="admin-category-help">{Array.from(String(form.seoTitle??'')).length}/200 characters · typically 50–60 for a concise search title</span></label>
      <label className="admin-field admin-category-field-wide">SEO description<textarea rows={3} maxLength={500} value={String(form.seoDescription??'')} onChange={event=>onChange({seoDescription:event.target.value})}/><span className="admin-category-help">{Array.from(String(form.seoDescription??'')).length}/500 characters · typically 150–160 for a concise search snippet</span></label>
      <div className="admin-category-search-preview admin-category-field-wide"><p>Illustrative search-result preview</p><small>royal-fusion.com › {String(form.slug||'category')}</small><h4>{String(form.seoTitle||form.name||'Category title')}</h4><p>{String(form.seoDescription||form.description||'Add SEO content to preview the search snippet.')}</p></div>
    </div></fieldset>
  </div>
}
