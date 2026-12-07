// Release 015 application boundary. Catalogue/Sanity/public SEO ownership is unchanged.
export const seoPages=Object.freeze({home:'/',shop:'/shop',collections:'/collections',attars:'/attars',about:'/about',contact:'/contact'})
export const seoFields=Object.freeze({title:70,description:160,canonicalUrl:2048,ogTitle:70,ogDescription:160})
export const seoCanonicalOrigin='https://royalfusion.vercel.app'
export const emptySeoMetadata=()=>Object.fromEntries(Object.keys(seoFields).map(key=>[key,'']))
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const exact=(v,keys)=>record(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const equal=(a,b)=>a===b||record(a)&&record(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
const sameRevision=(a,b)=>isSeoRevision(a)&&isSeoRevision(b)&&a.contractVersion===b.contractVersion&&a.pageKey===b.pageKey&&a.routePath===b.routePath&&a.state===b.state&&a.token===b.token
const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v))
  &&new Date(v.slice(0,19)+'Z').toISOString().slice(0,19)===v.slice(0,19)
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const image=v=>{if(v==='')return true;try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!/[<>\s]/.test(v)}catch{return false}}
export const isSeoKey=key=>typeof key==='string'&&Object.hasOwn(seoPages,key)
export function isSeoRevision(v,key=v?.pageKey){
  return isSeoKey(key)&&exact(v,['contractVersion','pageKey','routePath','state','token'])&&v.contractVersion===15&&v.pageKey===key&&v.routePath===seoPages[key]
    &&(v.state==='absent'&&v.token===null||v.state==='present'&&typeof v.token==='string'&&/^[0-9a-f]{64}$/.test(v.token))
}
function text(v,max){return typeof v==='string'&&v.length<=max&&!/[<>\u0000-\u001f\u007f]/.test(v)}
function metadata(v,key,origin){return exact(v,Object.keys(seoFields))&&Object.entries(seoFields).every(([k,max])=>text(v[k],max))
  &&(v.canonicalUrl===''||v.canonicalUrl===origin+seoPages[key])}
export function validateSeoPatch(key,patch,origin=seoCanonicalOrigin){
  if(!isSeoKey(key)||origin!==seoCanonicalOrigin||!record(patch)||!Object.keys(patch).length||Object.keys(patch).some(k=>!Object.hasOwn(seoFields,k)))return null
  const result={}
  for(const [k,v] of Object.entries(patch)){
    if(typeof v!=='string')return null
    const value=v.trim()
    if(!text(value,seoFields[k])||k==='canonicalUrl'&&value!==''&&value!==origin+seoPages[key])return null
    result[k]=value
  }
  if(new TextEncoder().encode(JSON.stringify(result)).length>16384)return null
  return result
}
export function isSeoPage(v,origin=seoCanonicalOrigin,allowMissingRevision=false){
  if(origin!==seoCanonicalOrigin||!exact(v,['pageKey','routePath','metadata','readOnly','updatedAt','revision'])||!isSeoKey(v.pageKey)||v.routePath!==seoPages[v.pageKey]
    ||!metadata(v.metadata,v.pageKey,origin)||!exact(v.readOnly,['active','robots','ogImage','ogImagePublicId']))return false
  const absent=v.updatedAt===null
  if(absent){if(Object.values(v.metadata).some(x=>x!=='')||Object.values(v.readOnly).some(x=>x!==null))return false}
  else if(!date(v.updatedAt)||typeof v.readOnly.active!=='boolean'||!text(v.readOnly.robots,500)
    ||!text(v.readOnly.ogImagePublicId,2048)||!text(v.readOnly.ogImage,2048)||!image(v.readOnly.ogImage))return false
  // Image fields are informational strings only. They are never rendered as HTML
  // or fetched by this adapter, and never accepted as mutations.
  if(allowMissingRevision)return v.revision===null
  return isSeoRevision(v.revision,v.pageKey)&&v.revision.state===(absent?'absent':'present')
}
export function isSeoSnapshot(v){
  return exact(v,['contractVersion','canonicalOrigin','pages'])&&v.contractVersion===15&&v.canonicalOrigin===seoCanonicalOrigin&&Array.isArray(v.pages)
    &&v.pages.length===6&&Object.keys(seoPages).every((key,i)=>v.pages[i]?.pageKey===key&&isSeoPage(v.pages[i],v.canonicalOrigin))
}
export function isSeoDashboard(v){
  if(!exact(v,['contractVersion','canonicalOrigin','pages','writeAccess'])||!exact(v.writeAccess,['enabled','code'])||typeof v.writeAccess.enabled!=='boolean')return false
  if(v.writeAccess.enabled)return v.writeAccess.code==='RELEASE_015_READY'&&isSeoSnapshot({contractVersion:v.contractVersion,canonicalOrigin:v.canonicalOrigin,pages:v.pages})
  return v.writeAccess.code==='SEO_RELEASE_UNAVAILABLE'&&v.contractVersion===15&&v.canonicalOrigin===seoCanonicalOrigin&&Array.isArray(v.pages)&&v.pages.length===6
    &&Object.keys(seoPages).every((key,i)=>v.pages[i]?.pageKey===key&&isSeoPage(v.pages[i],v.canonicalOrigin,true))
}
export function acknowledgesSeoPatch(before,patch,result,requestId){
  if(!isSeoPage(before)||!isSeoRevision(before.revision)||!exact(result,['contractVersion','pageKey','changed','page','revision','auditId','requestId'])
    ||result.contractVersion!==15||result.pageKey!==before.pageKey||typeof result.changed!=='boolean'||!isSeoPage(result.page)
    ||result.page.pageKey!==before.pageKey||!sameRevision(result.page.revision,result.revision)
    ||typeof result.requestId!=='string'||! /^[A-Za-z0-9._:-]{1,128}$/.test(result.requestId)||requestId!==undefined&&result.requestId!==requestId)return false
  const normalized=validateSeoPatch(before.pageKey,patch)
  if(!normalized||Object.entries(before.metadata).some(([k,v])=>result.page.metadata[k]!== (Object.hasOwn(normalized,k)?normalized[k]:v)))return false
  const changed=Object.entries(normalized).some(([k,v])=>before.metadata[k]!==v)
  if(result.changed!==changed)return false
  if(!changed)return result.auditId===null&&sameRevision(before.revision,result.revision)&&equal(before,result.page)
  if(!uuid(result.auditId)||result.revision.state!=='present'||sameRevision(before.revision,result.revision))return false
  if(before.revision.state==='present')return equal(before.readOnly,result.page.readOnly)
  return result.page.readOnly.active===false&&result.page.readOnly.robots==='index,follow'&&result.page.readOnly.ogImage===''&&result.page.readOnly.ogImagePublicId===''
}
