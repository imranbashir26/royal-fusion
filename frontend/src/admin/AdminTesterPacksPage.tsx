import {AdminBulkSales} from './AdminBulkSales'
import { Archive, Pencil, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useAdminAuth } from './AdminAuthProvider'
import { testerPacksApi, testerPackLoadError } from '../services/testerPacksApi'
import { toPackPayload } from '../services/testerPackContract'
import type { PackDraft as Draft } from '../services/testerPackContract'
import type { TesterPack, TesterOption } from '../services/testerPacksApi'
import { productErrorMessage } from '../services/adminProductContract'
import {useSaleSchedulingCapability} from '../services/saleSchedulingCapability'
import { AdminEmptyState, AdminPageHeader, AdminPagination, AdminStatusBadge } from './AdminUi'
import { AdminTesterPackEditor } from './AdminTesterPackEditor'
import { adminMediaApi, mediaErrorMessage, secureMediaUrl } from '../services/adminMediaApi'
import './AdminTesterPacksPage.css'

const empty=():Draft=>({id:null,name:'',slug:'',sku:'',image:'',gallery:'',description:'',shortDescription:'',scentFamily:'Discovery',categoryId:'',status:'Draft',mode:'fixed',regular:'',sale:'',minimum:'2',maximum:'',manualAvailable:true,members:[]})
export function AdminTesterPacksPage() {
 const {can}=useAdminAuth(), manage=can('products:manage')
 const scheduling=useSaleSchedulingCapability(manage)
 const [packs,setPacks]=useState<TesterPack[]>([]),[options,setOptions]=useState<TesterOption[]>([])
 const [draft,setDraft]=useState<Draft|null>(null),[error,setError]=useState(''),[operation,setOperation]=useState<'saving'|'closing'|'archiving'|null>(null),[page,setPage]=useState(1),[pages,setPages]=useState(1)
 const busy=operation!==null
 const [loadingPackId,setLoadingPackId]=useState<string|null>(null)
 const loadRequest=useRef<AbortController|null>(null)
 const editor=useRef<HTMLFormElement|null>(null)
 const [mediaBusy,setMediaBusy]=useState(false)
 const [videoBusy,setVideoBusy]=useState(false)
 const staged=useRef(new Map<string,string>())
 const savedOnce=useRef(false)
 useEffect(()=>()=>{loadRequest.current?.abort()},[])
 useEffect(()=>{if(draft){editor.current?.scrollIntoView({block:'start',behavior:'smooth'});editor.current?.focus({preventScroll:true})}},[draft?.id])
 useEffect(()=>{let alive=true; if(!can('products:read'))return; Promise.all([testerPacksApi.list(page),testerPacksApi.testers()]).then(([list,testers])=>{if(alive){setPacks(list.items);setPages(list.totalPages);setOptions(testers)}}).catch(e=>{if(alive)setError(productErrorMessage(e))});return()=>{alive=false}},[can,page])
 if(!can('products:read')) return <p>Permission required to view tester packs.</p>
 const change=(patch:Partial<Draft>)=>setDraft(d=>d?{...d,...patch}:d)
 const cancelLoad=()=>{loadRequest.current?.abort();loadRequest.current=null;setLoadingPackId(null)}
 const open=async(id:string)=>{
  if(busy||mediaBusy||videoBusy)return
  if(draft?.id===id){editor.current?.scrollIntoView({block:'start',behavior:'smooth'});editor.current?.focus({preventScroll:true});return}
  if(draft && (!window.confirm('Close the current editor and discard unsaved changes?') || !await close()))return
  cancelLoad();setError('')
  const request=new AbortController();loadRequest.current=request;setLoadingPackId(id)
  try {const p=await testerPacksApi.get(id,{signal:request.signal});if(loadRequest.current!==request)return;staged.current.clear();savedOnce.current=false;setDraft({id:p.id,name:p.name,slug:p.slug,sku:p.sku,image:p.image,gallery:p.gallery.join('\n'),originalImage:p.image,originalGallery:[...p.gallery],description:p.description,shortDescription:p.shortDescription,scentFamily:p.scentFamily,categoryId:p.categoryId??'',status:p.status,mode:p.mode,regular:p.fixedRegularPrice?.toString()??'',sale:p.fixedSalePrice?.toString()??'',minimum:(p.minimumUnits??2).toString(),maximum:p.maximumUnits?.toString()??'',manualAvailable:p.manualAvailable,members:p.mode==='fixed'?p.components:p.allowedVariants,catalogRevision:p.catalogRevision,definitionRevision:p.definitionRevision,pricing:{regularPrice:p.fixedRegularPrice,salePrice:p.fixedSalePrice,saleStartsAt:p.fixedSaleStartsAt,saleEndsAt:p.fixedSaleEndsAt,effectivePrice:p.effectivePrice,saleActive:p.saleActive,pricingAt:p.pricingAt,validUntil:p.validUntil}})}catch(e){if(loadRequest.current===request&&!request.signal.aborted)setError(testerPackLoadError(e))}finally{if(loadRequest.current===request){loadRequest.current=null;setLoadingPackId(null)}}
 }
 const create=async()=>{
  if(busy||mediaBusy||videoBusy)return
  if(draft && (!window.confirm('Close the current editor and discard unsaved changes?') || !await close()))return
  cancelLoad();setError('');staged.current.clear();savedOnce.current=false;setDraft(empty())
 }
 const refresh=async()=>{const list=await testerPacksApi.list(page);setPacks(list.items);setPages(list.totalPages)}
 const upload=async(file:File,mediaType:'main'|'gallery')=>{
  try {const result=await adminMediaApi.upload(file,{mediaType});const url=secureMediaUrl(result)
   if(!result.uploadToken) throw new Error('Upload did not return a claim token.')
   staged.current.set(url,result.uploadToken);return url
  }catch(e){throw new Error(mediaErrorMessage(e))}
 }
 const removeImage=async(url:string)=>{const token=staged.current.get(url);if(token){await adminMediaApi.deleteStaged(token);staged.current.delete(url)}}
 const close=async()=>{if(mediaBusy||videoBusy||busy)return false;setOperation('closing');try{
   for(const token of staged.current.values()) await adminMediaApi.deleteStaged(token)
   staged.current.clear();savedOnce.current=false;setDraft(null);setError('');return true
  }catch(e){setError(mediaErrorMessage(e));return false}finally{setOperation(null)}}
 const save=async(event:FormEvent)=>{event.preventDefault();if(!draft||!manage||busy||mediaBusy||videoBusy)return;setError('');if(!draft.image){setError('Upload a main image before saving the pack.');return}setOperation('saving');try{
  const saved=await testerPacksApi.save(draft.id,toPackPayload(draft));savedOnce.current=true
  setDraft(current=>current?{...current,id:saved.id,catalogRevision:saved.catalogRevision,definitionRevision:saved.definitionRevision,originalImage:saved.image,originalGallery:[...saved.gallery]}:current)
  const referenced=new Set([draft.image,...draft.gallery.split('\n').map(v=>v.trim()).filter(Boolean)])
  for(const [url,token] of staged.current){if(referenced.has(url)){await adminMediaApi.claim(saved.id,token);staged.current.delete(url)}}
  for(const [url,token] of staged.current){await adminMediaApi.deleteStaged(token);staged.current.delete(url)}
  savedOnce.current=false;setDraft(null);await refresh()
 }catch(e){setError(savedOnce.current?`Pack saved, but media attachment needs a retry: ${mediaErrorMessage(e)}`:productErrorMessage(e))}finally{setOperation(null)}}
 const archive=async(p:TesterPack)=>{if(!manage||busy||mediaBusy||videoBusy||!window.confirm(`Archive ${p.name}?${draft?' Unsaved editor changes will be discarded.':''}`))return;if(draft&&!await close())return;cancelLoad();setError('');setOperation('archiving');try{await testerPacksApi.archive(p);await refresh()}catch(e){setError(productErrorMessage(e))}finally{setOperation(null)}}
 return <section className="tester-packs-page space-y-5">
  <AdminPageHeader title="Tester Packs" eyebrow="Catalog" description="Manage fixed and configurable pack definitions. Inventory belongs to individual 5 ml testers." actions={manage&&<button type="button" className="admin-button-primary tester-pack-button" disabled={busy||mediaBusy||videoBusy} onClick={()=>void create()}><Plus size={16} aria-hidden="true"/>Create Pack</button>} />
  <p className="rounded-lg border border-[#e6ddd2] bg-white px-4 py-3 text-sm text-[#685b52]">Catalog foundation only. Pack purchasing remains unavailable.</p>
  {manage&&<AdminBulkSales scope="packs" items={packs}/>}
  {error&&!draft&&<p role="alert" className="admin-error">{error}</p>}
  {loadingPackId&&<div role="status" className="flex items-center gap-3"><span>Loading {packs.find(p=>p.id===loadingPackId)?.name??'tester pack'}…</span><button type="button" className="admin-button-secondary" onClick={cancelLoad}>Cancel loading</button></div>}
  {packs.length===0&&!error?<AdminEmptyState title="No tester packs found" detail="Create a pack definition to begin managing tester packs." />:<div className="admin-panel overflow-x-auto"><table className="min-w-[700px] text-left text-sm"><thead><tr><th scope="col">Name</th><th scope="col">Mode</th><th scope="col">Status</th><th scope="col">Definition</th><th scope="col">Availability</th><th scope="col">Actions</th></tr></thead><tbody>{packs.map(p=><tr key={p.id}><td className="font-semibold text-burgundy">{p.name}</td><td className="capitalize">{p.mode}</td><td><AdminStatusBadge value={p.status}/></td><td className="tabular-nums">{p.definitionRevision}</td><td>{p.diagnostics.hiddenOrInactiveCount>0?`${p.diagnostics.hiddenOrInactiveCount} hidden/inactive; `:''}<AdminStatusBadge value={p.available?'Available':'Unavailable'}/>{p.availablePackCount!=null?` (${p.availablePackCount})`:''}</td><td><div className="flex gap-2"><button type="button" className="admin-button-secondary tester-pack-button" disabled={busy||mediaBusy||videoBusy||loadingPackId===p.id} onClick={()=>void open(p.id)}><Pencil size={15} aria-hidden="true"/>{loadingPackId===p.id?'Loading…':manage?'Edit':'View'}</button>{manage&&<button type="button" className="tester-pack-button-danger tester-pack-button" disabled={busy||mediaBusy||videoBusy||p.status==='Archived'} onClick={()=>void archive(p)}><Archive size={15} aria-hidden="true"/>Archive</button>}</div></td></tr>)}</tbody></table></div>}
  <AdminPagination page={page} pages={pages} previous={()=>setPage(p=>p-1)} next={()=>setPage(p=>p+1)} disabled={busy||mediaBusy||videoBusy}/>
  {draft&&<AdminTesterPackEditor draft={draft} options={options} manage={manage} operation={operation}
   mediaBusy={mediaBusy} videoBusy={videoBusy} scheduling={scheduling} error={error} editorRef={editor}
   onChange={change} onSave={event=>void save(event)} onCancel={()=>void close()} onUpload={upload}
   onRemoveImage={removeImage} onMediaBusyChange={setMediaBusy} onVideoBusyChange={setVideoBusy}/>} 
 </section>
}
