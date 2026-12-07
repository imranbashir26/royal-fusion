import { ArrowDown, ArrowUp, Check, Edit, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AdminAuthError } from '../services/adminAuthClient'
import { adminCollectionsApi, collectionErrorMessage, collectionBannerErrorMessage, type AdminCollection, type AdminCollectionListResponse, type CollectionBannerOption } from '../services/adminCollectionsApi'
import type { AdminProduct } from '../services/adminProductsApi'
import { useAdminAuth } from './AdminAuthProvider'
import { AdminEmptyState, AdminErrorState, AdminPageHeader, AdminStatusBadge } from './AdminUi'
import { CollectionCatalogueSearch, CollectionProductIdentity, CollectionThumbnail, type CollectionMember as Member } from './AdminCollectionWidgets'
import './AdminCollections.css'

interface Editor { collection:AdminCollection|null;members:Member[] }
const tabs=[{id:'basic',label:'Basic Information'},{id:'products',label:'Assigned Products'},{id:'media',label:'Banner & Media'},{id:'publishing',label:'SEO & Publishing'}]
const number=(value:unknown)=>typeof value==='number'?value.toLocaleString('en-PK'):'—'

export function AdminCollectionsPage() {
  const {can,refreshSession}=useAdminAuth()
  const manage=can('collections.manage')
  const [items,setItems]=useState<AdminCollection[]>([])
  const [summary,setSummary]=useState<AdminCollectionListResponse['summary']>()
  const [search,setSearch]=useState(''),[status,setStatus]=useState('All'),[featured,setFeatured]=useState<'all'|'true'|'false'>('all')
  const [revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[opening,setOpening]=useState(false)
  const [error,setError]=useState(''),[message,setMessage]=useState('')
  const [editor,setEditor]=useState<Editor|null>(null)
  useEffect(()=>{
    let active=true;setLoading(true)
    const timer=window.setTimeout(()=>{
      adminCollectionsApi.listWithSummary({search,status,featured}).then(result=>{
        if(active){setItems(result.items);setSummary(result.summary);setError('')}
      }).catch(cause=>{
        if(cause instanceof AdminAuthError&&cause.status===401)void refreshSession().catch(()=>{})
        if(active)setError(collectionErrorMessage(cause))
      }).finally(()=>{if(active)setLoading(false)})
    },250)
    return()=>{active=false;window.clearTimeout(timer)}
  },[search,status,featured,revision,refreshSession])
  const edit=async(id:string)=>{
    setOpening(true);setError('');setMessage('')
    try{
      const [collection,rows]=await Promise.all([adminCollectionsApi.get(id),adminCollectionsApi.getProducts(id)])
      const members=rows.flatMap(row=>row.product?[row.product]:[])
      if(collection.productCount!==undefined&&collection.productCount!==members.length)throw new Error('The assigned product list is incomplete. Reopen the collection before editing its membership.')
      setEditor({collection,members})
    }catch(cause){if(cause instanceof AdminAuthError&&cause.status===401)void refreshSession().catch(()=>{});setError(collectionErrorMessage(cause))}
    finally{setOpening(false)}
  }
  const remove=async(collection:AdminCollection)=>{
    if(!manage||!window.confirm('Delete "'+collection.name+'"? Referenced collections will be archived instead. Product records and photography will not be deleted.'))return
    setOpening(true);setError('')
    try{const result=await adminCollectionsApi.delete(collection.id);setMessage(result.archived?'Referenced collection archived.':'Collection deleted.');setRevision(value=>value+1)}
    catch(cause){if(cause instanceof AdminAuthError&&cause.status===401)void refreshSession().catch(()=>{});setError(collectionErrorMessage(cause))}
    finally{setOpening(false)}
  }
  return <section className="collections-module space-y-5">
    <AdminPageHeader title="Collections" eyebrow="Catalog" description="Manage collection details, ordered product memberships and approved banner photography."
      actions={manage&&<button type="button" className="admin-button-primary collection-button" disabled={opening} onClick={()=>{setMessage('');setEditor({collection:null,members:[]})}}><Plus size={16} aria-hidden="true"/>Add Collection</button>}/>
    <section className="collection-summary" aria-label="Complete collection counts">
      {(['totalCollections','publishedCollections','productAssignments','featuredCollections'] as const).map((key,index)=><div className="admin-panel" key={key}><p>{['Total Collections','Published Collections','Product Assignments','Featured Collections'][index]}</p><strong>{number(summary?.[key])}</strong><small>{key==='productAssignments'?'Collection memberships · includes intentional overlap':key==='publishedCollections'?'Active collections':key==='featuredCollections'?'Featured flag · independent of publication':'All collections · independent of current filters'}</small></div>)}
    </section>
    <div className="admin-panel collection-list-filters">
      <label className="admin-field">Search collections<span className="collection-search admin-search"><Search size={16} aria-hidden="true"/><input type="search" maxLength={100} value={search} onChange={event=>setSearch(event.target.value)} placeholder="Collection name or slug"/></span></label>
      <label className="admin-field">Publication<select value={status} onChange={event=>setStatus(event.target.value)}><option value="All">All collections</option><option value="Published">Published / Active</option><option value="Archived">Archived / Inactive</option></select></label>
      <label className="admin-field">Featured<select value={featured} onChange={event=>setFeatured(event.target.value as typeof featured)}><option value="all">All collections</option><option value="true">Featured only</option><option value="false">Not featured</option></select></label>
      <button type="button" className="admin-button-secondary collection-button" onClick={()=>{setSearch('');setStatus('All');setFeatured('all')}}><RotateCcw size={15} aria-hidden="true"/>Reset Filters</button>
    </div>
    {error&&<AdminErrorState message={error} retry={()=>setRevision(value=>value+1)}/>}
    {message&&<p className="admin-panel p-4 text-sm text-burgundy" role="status">{message}</p>}
    <div className="admin-panel collection-table-scroll collection-list-panel">
      {loading?<p role="status" className="admin-state">Loading collections…</p>:!error&&!items.length?<AdminEmptyState title="No collections found" detail="Add a collection or adjust the filters."/>:<><div className="collection-mobile-list-heading" aria-hidden="true">Collections</div><table className="collection-list-table" role="table"><colgroup><col className="collection-list-col-name"/><col className="collection-list-col-count"/><col className="collection-list-col-order"/><col className="collection-list-col-featured"/><col className="collection-list-col-status"/><col className="collection-list-col-actions"/></colgroup><thead><tr><th scope="col">Collection</th><th scope="col" className="collection-numeric">Products</th><th scope="col" className="collection-numeric">Order</th><th scope="col">Featured</th><th scope="col">Publication</th><th scope="col" className="collection-align-right">Actions</th></tr></thead>
        <tbody>{items.map(item=><tr key={item.id}><td data-label="Collection"><div className="collection-list-identity"><CollectionThumbnail url={item.bannerSecureUrl}/><div><strong>{item.name}</strong><small>/{item.slug}</small></div></div></td><td data-label="Products" className="collection-numeric">{number(item.productCount)}</td><td data-label="Order" className="collection-numeric">{item.displayOrder}</td><td data-label="Featured"><span className="collection-flag">{item.featured?'Featured':'Not featured'}</span></td><td data-label="Publication"><AdminStatusBadge value={item.active?'Active':'Inactive'}/></td><td data-label="Actions"><div className="collection-row-actions">{manage&&<><button type="button" className="admin-button-secondary collection-button" disabled={opening} onClick={()=>void edit(item.id)}><Edit size={15} aria-hidden="true"/>Edit</button><button type="button" className="collection-button-danger collection-button" disabled={opening} onClick={()=>void remove(item)}><Trash2 size={15} aria-hidden="true"/>Delete</button></>}</div></td></tr>)}</tbody>
      </table></>}
    </div>
    {editor&&<CollectionEditor key={editor.collection?.id??'new'} initial={editor.collection} initialMembers={editor.members} onCancel={()=>setEditor(null)} onSaved={savedMessage=>{setEditor(null);setMessage(savedMessage);setRevision(value=>value+1)}}/>}
  </section>
}

function CollectionEditor({initial,initialMembers,onCancel,onSaved}:{
  initial:AdminCollection|null;initialMembers:Member[];onCancel:()=>void;onSaved:(message:string)=>void
}) {
  const {can,refreshSession}=useAdminAuth()
  const manage=can('collections.manage')
  const savedRecord=useRef(initial)
  const [savedId,setSavedId]=useState(initial?.id??'')
  const [form,setForm]=useState({name:initial?.name??'',slug:initial?.slug??'',description:initial?.description??'',
    displayOrder:initial?.displayOrder??0,featured:initial?.featured??false,published:initial?.active??false,
    seoTitle:initial?.seoTitle??'',seoDescription:initial?.seoDescription??'',bannerSecureUrl:initial?.bannerSecureUrl??'',
    bannerCloudinaryPublicId:initial?.bannerCloudinaryPublicId??'',bannerAltText:initial?.bannerAltText??''})
  const [members,setMembers]=useState<Member[]>(initialMembers)
  const [membersDirty,setMembersDirty]=useState(!initial)
  const [options,setOptions]=useState<CollectionBannerOption[]>([])
  const [bannerSource,setBannerSource]=useState(''),[bannerLoading,setBannerLoading]=useState(false),[bannerError,setBannerError]=useState('')
  const bannerSequence=useRef(0)
  const [saving,setSaving]=useState(false),[error,setError]=useState(''),[creationUncertain,setCreationUncertain]=useState(false)
  const [tab,setTab]=useState('basic'),[invalidTabs,setInvalidTabs]=useState<string[]>([])
  const savedPhase=useRef(false)
  const initialSnapshot=useRef(JSON.stringify({form,members:initialMembers.map(member=>member.id)}))
  const dirty=JSON.stringify({form,members:members.map(member=>member.id)})!==initialSnapshot.current
  const dialog=useRef<HTMLDivElement>(null),scrollArea=useRef<HTMLDivElement>(null)
  const closeAction=useRef<()=>void>(()=>{})
  const disabled=!manage||saving||creationUncertain
  const close=()=>{
    if(saving)return
    if((dirty||creationUncertain||savedPhase.current&&Boolean(error))&&!window.confirm(creationUncertain
      ?'Creation may already have succeeded. Return to Collections and locate this exact slug before creating again?'
      :savedPhase.current&&error?'Some phases were saved. Close this draft? Existing saves remain applied; reopen the same collection to resume.':'Discard unsaved collection changes?'))return
    onCancel()
  }
  closeAction.current=close
  useEffect(()=>{
    const previousFocus=document.activeElement as HTMLElement|null
    const overflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.current?.focus()
    const keyboard=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();closeAction.current();return}
      if(event.key!=='Tab')return
      const controls=Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,[tabindex="0"]')??[]).filter(element=>element.getClientRects().length>0)
      const first=controls[0],last=controls[controls.length-1]
      if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){event.preventDefault();last?.focus()}
      else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===dialog.current)){event.preventDefault();first?.focus()}
    }
    document.addEventListener('keydown',keyboard)
    return()=>{document.body.style.overflow=overflow;document.removeEventListener('keydown',keyboard);previousFocus?.focus();bannerSequence.current++}
  },[])
  useEffect(()=>{
    const unload=(event:BeforeUnloadEvent)=>{if(dirty||saving||creationUncertain||savedPhase.current){event.preventDefault();event.returnValue=''}}
    window.addEventListener('beforeunload',unload)
    return()=>window.removeEventListener('beforeunload',unload)
  },[dirty,saving,creationUncertain])
  const changeTab=(id:string)=>{setTab(id);scrollArea.current?.scrollTo({top:0})}
  const add=(product:AdminProduct)=>{
    if(disabled)return
    setMembers(current=>current.some(member=>member.id===product.id)||current.length>=100?current:[...current,{id:product.id,name:product.name,slug:String(product.slug??''),status:product.status,active:product.active===true,sku:String(product.sku??''),bottleSize:String(product.bottleSize??''),mainImageUrl:product.image}])
    setMembersDirty(true)
  }

  const chooseSource = async (product: AdminProduct) => {
    const sequence = ++bannerSequence.current
    setBannerSource(product.name); setBannerLoading(true); setBannerError(''); setOptions([])
    try {
      const images = await adminCollectionsApi.bannerOptions(product.id)
      if (sequence !== bannerSequence.current) return
      setOptions(images)
      if (!images.length) setBannerError('No reusable, recorded images are available for this product. Legacy URLs without a matching media identity cannot be selected.')
    } catch (err) {
      if (sequence === bannerSequence.current) {
        if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
        setBannerError(collectionBannerErrorMessage(err))
      }
    }
    finally { if (sequence === bannerSequence.current) setBannerLoading(false) }
  }
  const move = (index: number, direction: number) => {
    const next = [...members], destination = index + direction
    if (destination < 0 || destination >= next.length) return
    ;[next[index], next[destination]] = [next[destination], next[index]]
    setMembers(next); setMembersDirty(true)
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (disabled || bannerLoading) return
    const invalid=Array.from(event.currentTarget.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea')).filter(control=>!control.validity.valid)
    if(invalid.length){
      const tabs=[...new Set(invalid.map(control=>control.closest<HTMLElement>('[data-collection-tab]')?.dataset.collectionTab).filter((id):id is string=>Boolean(id)))]
      setInvalidTabs(tabs);if(tabs[0])setTab(tabs[0]);setError('Complete the highlighted fields before saving.')
      requestAnimationFrame(()=>invalid[0]?.focus());return
    }
    setInvalidTabs([]);setSaving(true); setError('')
    let phase = 'details', creating = false
    try {
      const wasActive = savedRecord.current?.active === true
      const metadata = { name: form.name, slug: form.slug, description: form.description, displayOrder: form.displayOrder,
        featured: form.featured, seoTitle: form.seoTitle, seoDescription: form.seoDescription,
        bannerSecureUrl: form.bannerSecureUrl, bannerCloudinaryPublicId: form.bannerCloudinaryPublicId, bannerAltText: form.bannerAltText,
        active: wasActive && form.published, status: wasActive && form.published ? 'Published' : 'Archived' }
      if (savedRecord.current) savedRecord.current = await adminCollectionsApi.update(savedRecord.current.id, metadata)
      else {
        creating = true
        savedRecord.current = await adminCollectionsApi.create(metadata)
        setSavedId(savedRecord.current.id)
      }
      savedPhase.current=true
      phase = 'product membership'
      if (membersDirty) {
        const result = await adminCollectionsApi.assignProducts(savedRecord.current.id, members.map(member => member.id))
        if (!result.success || result.count !== members.length) throw new Error('Product assignment was not confirmed. Keep this editor open and retry the save.')
        setMembersDirty(false)
      }
      phase = 'publication'
      if (savedRecord.current.active !== form.published) {
        savedRecord.current = await adminCollectionsApi.update(savedRecord.current.id,
          { active: form.published, status: form.published ? 'Published' : 'Archived' })
      }
      onSaved(`Collection ${initial ? 'updated' : 'created'} with ${members.length} assigned products. ${form.published ? 'Published / Active.' : 'Archived / Inactive.'}`)
    } catch (err) {
      if (err instanceof AdminAuthError && err.status === 401) void refreshSession().catch(() => {})
      const definiteRejection = err instanceof AdminAuthError && [400, 401, 403, 409, 413, 422].includes(err.status)
      if (creating && !savedRecord.current && !definiteRejection) {
        setCreationUncertain(true)
        setError('Creation outcome is uncertain. Return to Collections and locate this exact slug before trying to create it again. Your draft remains visible here.')
      } else {
        setError(`${savedRecord.current ? `Collection ${savedRecord.current.id} exists. ` : ''}${phase === 'details' ? 'Collection details could not be saved.' : `Details were saved, but ${phase} was not confirmed. Keep this editor open and retry to resume using the same collection.`} ${collectionErrorMessage(err)}`)
      }
    } finally { setSaving(false) }
  }


  return <div className="collection-modal-overlay">
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="collection-editor-title" tabIndex={-1} className="collection-modal">
      <header className="collection-modal-header"><div><p>{initial?'Edit collection':'New collection'}</p><h2 id="collection-editor-title" className="font-serif">{initial?'Edit Collection':'Add Collection'}</h2></div><AdminStatusBadge value={!savedId?'Unsaved':savedRecord.current?.active?'Active':'Inactive'}/><button type="button" className="admin-button-secondary collection-button" disabled={saving} onClick={close}><X size={16} aria-hidden="true"/>Close</button></header>
      <div role="tablist" aria-label="Collection editor sections" className="collection-tabs">{tabs.map((item,index)=><button type="button" key={item.id} id={'collection-tab-'+item.id} role="tab" aria-selected={tab===item.id} aria-controls={'collection-panel-'+item.id} tabIndex={tab===item.id?0:-1} disabled={saving} onClick={()=>changeTab(item.id)} onKeyDown={event=>{
        let next=index
        if(event.key==='ArrowRight')next=(index+1)%tabs.length
        else if(event.key==='ArrowLeft')next=(index+tabs.length-1)%tabs.length
        else if(event.key==='Home')next=0
        else if(event.key==='End')next=tabs.length-1
        else return
        event.preventDefault();changeTab(tabs[next].id);document.getElementById('collection-tab-'+tabs[next].id)?.focus()
      }}>{item.label}{item.id==='products'&&<span>{members.length}</span>}{invalidTabs.includes(item.id)&&<span className="collection-tab-error" aria-label="Contains validation errors">!</span>}</button>)}</div>
      <form className="collection-modal-form" noValidate onSubmit={event=>void save(event)}>
        <div ref={scrollArea} className="collection-modal-content">
          <fieldset className="collection-tab-panel" data-collection-tab="basic" id="collection-panel-basic" role="tabpanel" aria-labelledby="collection-tab-basic" hidden={tab!=='basic'} disabled={disabled} tabIndex={0}>
            <legend className="sr-only">Basic Information</legend><h3>Basic Information</h3><p className="collection-help">Collection identity, description and listing order.</p>
            <div className="collection-fields"><label className="admin-field">Collection name<input required maxLength={100} value={form.name} onChange={event=>setForm(current=>({...current,name:event.target.value}))}/></label><label className="admin-field">Slug<input required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={form.slug} onChange={event=>setForm(current=>({...current,slug:event.target.value}))}/></label><label className="admin-field collection-wide">Description<textarea rows={4} maxLength={1000} value={form.description} onChange={event=>setForm(current=>({...current,description:event.target.value}))}/></label><label className="admin-field">Display order<input type="number" required min={0} step={1} value={form.displayOrder} onChange={event=>setForm(current=>({...current,displayOrder:Number(event.target.value)}))}/><span className="collection-help">Lower values appear first. Product membership order is managed separately.</span></label></div>
          </fieldset>
          <fieldset className="collection-tab-panel" data-collection-tab="products" id="collection-panel-products" role="tabpanel" aria-labelledby="collection-tab-products" hidden={tab!=='products'} disabled={disabled} tabIndex={0}>
            <legend className="sr-only">Assigned Products</legend><div className="collection-panel-heading"><div><h3>Assigned Products</h3><p className="collection-help">Removing a membership leaves its product and photography unchanged.</p></div><span className="collection-count" aria-live="polite">{members.length}/100 assigned</span></div>
            {!members.length?<p className="collection-empty">No assigned products. Search below and choose Add Product.</p>:<div className="collection-table-scroll"><table className="collection-members-table"><thead><tr><th scope="col" className="collection-numeric">Order</th><th scope="col">Product</th><th scope="col">Bottle size</th><th scope="col">Publication</th><th scope="col" className="collection-align-right">Actions</th></tr></thead><tbody>{members.map((member,index)=><tr key={member.id}><td className="collection-numeric">{String(index+1).padStart(2,'0')}</td><td><CollectionProductIdentity product={member}/></td><td>{member.bottleSize||'Unavailable'}</td><td><AdminStatusBadge value={member.status}/>{!member.active&&<small className="collection-help block mt-1">Inactive</small>}</td><td><div className="collection-row-actions"><button type="button" className="admin-button-secondary collection-icon-button" aria-label={'Move '+member.name+' up'} title="Move up" disabled={index===0} onClick={()=>move(index,-1)}><ArrowUp size={16} aria-hidden="true"/></button><button type="button" className="admin-button-secondary collection-icon-button" aria-label={'Move '+member.name+' down'} title="Move down" disabled={index===members.length-1} onClick={()=>move(index,1)}><ArrowDown size={16} aria-hidden="true"/></button><button type="button" className="collection-button-danger collection-icon-button" aria-label={'Remove '+member.name+' from collection'} title="Remove membership" onClick={()=>{setMembers(current=>current.filter(item=>item.id!==member.id));setMembersDirty(true)}}><Trash2 size={16} aria-hidden="true"/></button></div></td></tr>)}</tbody></table></div>}
            <CollectionCatalogueSearch mode="membership" disabled={disabled} members={members} onAdd={add}/>
          </fieldset>
          <fieldset className="collection-tab-panel" data-collection-tab="media" id="collection-panel-media" role="tabpanel" aria-labelledby="collection-tab-media" hidden={tab!=='media'} disabled={disabled} tabIndex={0}>
            <legend className="sr-only">Banner & Media</legend><h3>Banner & Media</h3><p className="collection-help">Reuse recorded product photography without claiming, transferring, uploading or deleting its asset.</p>
            <div className="collection-banner-preview"><div className="collection-banner-frame"><CollectionThumbnail url={form.bannerSecureUrl} alt={form.bannerAltText||'Selected collection banner preview'}/>{!form.bannerSecureUrl&&<p>No banner selected</p>}</div></div>
            <div className="collection-banner-controls"><label className="admin-field">Banner alt text<input maxLength={255} required={Boolean(form.bannerSecureUrl)} value={form.bannerAltText} onChange={event=>setForm(current=>({...current,bannerAltText:event.target.value}))}/></label><button type="button" className="admin-button-secondary collection-button" disabled={!form.bannerSecureUrl} onClick={()=>setForm(current=>({...current,bannerSecureUrl:'',bannerCloudinaryPublicId:'',bannerAltText:''}))}><X size={15} aria-hidden="true"/>Remove Banner Reference</button></div>
            <CollectionCatalogueSearch mode="banner" disabled={disabled||bannerLoading} onBrowse={product=>void chooseSource(product)}/>
            {bannerSource&&<p className="collection-source-title">Photography from {bannerSource}</p>}{bannerLoading&&<p role="status" className="collection-help">Loading saved banner images…</p>}{bannerError&&<AdminErrorState message={bannerError}/>}
            {!!options.length&&<div className="collection-banner-options">{options.map(image=>{
              const selected=form.bannerSecureUrl===image.secureUrl&&form.bannerCloudinaryPublicId===image.publicId
              return <button type="button" key={image.mediaId} aria-pressed={selected} aria-label={'Use '+image.slots.join(', ')+' from '+image.sourceProductName} className={selected?'is-selected':''} onClick={()=>setForm(current=>({...current,bannerSecureUrl:image.secureUrl,bannerCloudinaryPublicId:image.publicId,bannerAltText:image.altText||((current.name||'Royal Fusion')+' collection featuring '+image.sourceProductName)}))}><img src={image.secureUrl} alt={image.altText||(image.sourceProductName+' '+image.slots.join(', '))} loading="lazy"/><strong>{image.slots.join(' · ')}</strong><small>{image.sourceProductName}</small>{selected&&<span><Check size={14} aria-hidden="true"/>Selected</span>}</button>
            })}</div>}
            <details className="collection-advanced"><summary>Advanced Media Details</summary><label className="admin-field">Saved banner URL<input readOnly value={form.bannerSecureUrl}/></label><label className="admin-field">Cloudinary public ID (read-only)<input readOnly value={form.bannerCloudinaryPublicId}/></label><p className="collection-help">The saved URL and identity remain protected by the existing media-reference validation. Replace the banner through the recorded-image selector above. Direct banner uploads are unavailable.</p></details>
          </fieldset>
          <fieldset className="collection-tab-panel" data-collection-tab="publishing" id="collection-panel-publishing" role="tabpanel" aria-labelledby="collection-tab-publishing" hidden={tab!=='publishing'} disabled={disabled} tabIndex={0}>
            <legend className="sr-only">SEO & Publishing</legend><h3>SEO & Publishing</h3>
            <div className="collection-fields"><label className="admin-field collection-wide">SEO title<input maxLength={200} value={form.seoTitle} onChange={event=>setForm(current=>({...current,seoTitle:event.target.value}))}/><span className="collection-help">{Array.from(form.seoTitle).length}/200 characters · typically 50–60 for a concise search title</span></label><label className="admin-field collection-wide">SEO description<textarea rows={3} maxLength={500} value={form.seoDescription} onChange={event=>setForm(current=>({...current,seoDescription:event.target.value}))}/><span className="collection-help">{Array.from(form.seoDescription).length}/500 characters · typically 150–160 for a concise search snippet</span></label>
              <div className="collection-seo-preview collection-wide"><p>Illustrative search-result preview</p><small>royal-fusion.com › collections › {form.slug||'collection'}</small><h4>{form.seoTitle||form.name||'Collection title'}</h4><p>{form.seoDescription||form.description||'Add SEO content to preview the search snippet.'}</p></div>
              <label className="admin-field">Publication<select value={form.published?'active':'inactive'} onChange={event=>setForm(current=>({...current,published:event.target.value==='active'}))}><option value="inactive">Inactive</option><option value="active">Active / Published</option></select><span className="collection-help">The existing database stores Active or Inactive. Active collections are eligible for storefront display; new collections are created inactive until memberships are saved.</span></label>
              <div className="collection-featured-control"><div><strong>Featured Collection</strong><p className="collection-help">Independent curation flag. Featuring a collection does not activate it or change its products.</p></div><button type="button" role="switch" aria-label="Featured Collection" aria-checked={form.featured} className="collection-switch" onClick={()=>setForm(current=>({...current,featured:!current.featured}))}><span/></button></div>
            </div>
          </fieldset>
        </div>
        <footer className="collection-modal-footer">{error&&<div className="collection-wide"><AdminErrorState message={error}/></div>}<div className="collection-footer-note"><p>{members.length} assigned products · {savedId?'Saved collection':'Unsaved collection'}</p>{savedId&&<small>Collection ID: {savedId}</small>}<small>Saved phases retain the same collection ID for recovery. Product order is saved exactly as listed.</small></div><div className="collection-footer-actions"><button type="button" className="admin-button-secondary collection-button" disabled={saving} onClick={close}>{creationUncertain?'Return to Collections':'Cancel'}</button><button type="submit" className="admin-button-primary collection-button" disabled={disabled||bannerLoading}><Save size={16} aria-hidden="true"/>{saving?'Saving…':savedId?'Save Changes':'Create Collection'}</button></div></footer>
      </form>
    </div>
  </div>
}
