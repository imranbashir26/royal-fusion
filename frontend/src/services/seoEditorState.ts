import {isSeoDashboard,isSeoRevision,validateSeoPatch,acknowledgesSeoPatch} from '../../../shared/seoSettings.js'
import type {SeoDashboard,SeoKey,SeoField,SeoPatch,SeoRevision,SeoPage,SeoMutation} from '../../../shared/seoSettings.js'
type Update=(key:SeoKey,patch:SeoPatch,revision:SeoRevision,before:SeoPage)=>Promise<SeoMutation>
interface State {data:SeoDashboard|null;dirty:Partial<Record<SeoKey,SeoPatch>>;reconcile:Partial<Record<SeoKey,boolean>>;loading:boolean;saving:SeoKey|null;blocked:boolean;error:string;status:string}
const copy=<T,>(v:T):T=>structuredClone(v)
const denied=(e:unknown)=>!!e&&typeof e==='object'&&'status'in e&&[401,403].includes(Number(e.status))
export function createSeoEditor(onDenied:()=>void=()=>{}){
  let state:State={data:null,dirty:{},reconcile:{},loading:false,saving:null,blocked:false,error:'',status:''}
  let active=true,generation=0,editVersion=0,pending:Promise<void>|null=null
  const listeners=new Set<()=>void>(),notify=(patch:Partial<State>)=>{state={...state,...patch};listeners.forEach(f=>f())}
  const dirty=(key:SeoKey,fields?:readonly SeoField[])=>Object.keys(state.dirty[key]??{}).some(field=>!fields||fields.includes(field as SeoField))
  const hasChanges=()=>Object.values(state.dirty).some(p=>p&&Object.keys(p).length>0)
  const page=(key:SeoKey)=>state.data?.pages.find(p=>p.pageKey===key)
  const accessLost=()=>{generation++;notify({data:null,dirty:{},reconcile:{},saving:null,loading:false,blocked:true,error:'Your session or SEO permission is no longer valid.',status:''});onDenied()}
  const accept=(data:SeoDashboard,discard=false)=>{
    if(!isSeoDashboard(data))throw Error('The SEO response could not be validated.')
    const next=copy(data)
    if(!discard&&state.data)next.pages=next.pages.map(p=>dirty(p.pageKey)?copy(page(p.pageKey)!):p)
    const reconcile=discard?{}:Object.fromEntries(Object.entries(state.reconcile).filter(([key])=>dirty(key as SeoKey)))
    notify({data:next,dirty:discard?{}:state.dirty,reconcile,blocked:false,error:'',status:''})
  }
  return {
    subscribe:(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn)}},getSnapshot:()=>state,hasChanges,hasPageChanges:dirty,
    acceptSnapshot:accept,
    setActive(value:boolean){active=value;if(!value){generation++;pending=null}},
    change(key:SeoKey,field:SeoField,value:string){
      const p=page(key);if(!p||state.saving)return
      editVersion++
      const patch={...state.dirty[key]};if(value===p.metadata[field])delete patch[field];else patch[field]=value
      notify({dirty:{...state.dirty,[key]:patch},status:''})
    },
    discard(key:SeoKey,fields?:readonly SeoField[]){if(!state.saving){editVersion++;const retained={...state.dirty[key]};for(const field of Object.keys(retained) as SeoField[])if(!fields||fields.includes(field))delete retained[field];notify({dirty:{...state.dirty,[key]:retained},status:''})}},
    async load(loader:()=>Promise<SeoDashboard>,discard=false){
      if(pending)return pending
      if(state.saving)return
      const at=generation,edits=editVersion;notify({loading:true})
      let operation=Promise.resolve()
      operation=(async()=>{try{const next=await Promise.resolve().then(loader);if(!active||at!==generation)return;accept(next,discard&&edits===editVersion)}
        catch(error){if(!active||at!==generation)return;if(denied(error)){accessLost();return}notify({blocked:true,error:'SEO settings could not be refreshed. Existing edits are retained; writes are disabled.'})}
        finally{if(active&&at===generation)notify({loading:false});if(pending===operation)pending=null}})()
      pending=operation;return operation
    },
    async save(update:Update,key:SeoKey,fields?:readonly SeoField[]){
      const before=page(key)
      if(!active||state.saving||state.blocked||state.reconcile[key]||!state.data?.writeAccess.enabled||!before||!isSeoRevision(before.revision,key)||!dirty(key,fields))return
      const selected=Object.fromEntries(Object.entries(state.dirty[key]??{}).filter(([field])=>!fields||fields.includes(field as SeoField)))
      const patch=validateSeoPatch(key,selected)
      if(!patch){notify({error:'Check the SEO fields, text limits and approved canonical URL.'});return}
      // A GET begun before this write must never replace its acknowledgement.
      generation++;pending=null
      const at=generation;notify({saving:key,loading:false,error:'',status:''})
      try{
        const result=await update(key,copy(patch),copy(before.revision),copy(before))
        if(!active||at!==generation)return
        if(!acknowledgesSeoPatch(before,patch,result))throw Object.assign(Error('Save could not be confirmed.'),{code:'SEO_UPDATE_UNCONFIRMED'})
        const retained={...state.dirty[key]};for(const field of Object.keys(patch) as SeoField[])delete retained[field]
        notify({data:{...state.data!,pages:state.data!.pages.map(p=>p.pageKey===key?copy(result.page):p)},dirty:{...state.dirty,[key]:retained},status:result.changed?'SEO settings saved.':'No metadata changes were necessary.'})
      }catch(error){
        if(!active||at!==generation)return
        if(denied(error)){accessLost();return}
        const code=error&&typeof error==='object'&&'code'in error?String(error.code):'SEO_UPDATE_UNCONFIRMED'
        const reconcile=['SEO_CONFLICT','SEO_UPDATE_UNCONFIRMED'].includes(code)
        notify({error:reconcile?'Save was conflicted or could not be confirmed. Your edits and original revision are retained. Reload explicitly to reconcile.':'SEO settings could not be saved. Your edits are retained.',
          reconcile:reconcile?{...state.reconcile,[key]:true}:state.reconcile,blocked:code==='SEO_RELEASE_UNAVAILABLE'||state.blocked})
      }finally{if(active&&at===generation)notify({saving:null})}
    },
  }
}
