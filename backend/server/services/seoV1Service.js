import {seoPages,seoCanonicalOrigin,emptySeoMetadata,isSeoSnapshot,isSeoDashboard,isSeoRevision,validateSeoPatch,acknowledgesSeoPatch} from '../../../shared/seoSettings.js'

export class SeoApiError extends Error {constructor(status,code,message){super(message);this.status=status;this.code=code}}
const unavailable=()=>new SeoApiError(503,'SEO_UNAVAILABLE','SEO settings are unavailable. Your changes have been retained.')
const missing=()=>new SeoApiError(503,'SEO_RELEASE_UNAVAILABLE','Guarded SEO writes are unavailable. Settings are read-only.')
const uncertain=()=>new SeoApiError(503,'SEO_UPDATE_UNCONFIRMED','The save outcome could not be confirmed. Preserve your edits and reload to reconcile before saving again.')
const conflict=()=>new SeoApiError(409,'SEO_CONFLICT','SEO settings changed or another save is in progress. Preserve your edits and reload before saving again.')
const absent=error=>['PGRST202','42883'].includes(error?.code)

// Server-only discovery. Never returns OpenAPI contents or credentials to HTTP callers.
export function createSeoDiscovery(environment=process.env,fetcher=fetch){
  return async()=>{
    let url
    try{url=new URL(environment.SUPABASE_URL);if(url.protocol!=='https:'||url.username||url.password||!environment.SUPABASE_SECRET_KEY)throw Error()}catch{throw unavailable()}
    let response
    try{response=await fetcher(new URL('/rest/v1/',url),{method:'GET',headers:{apikey:environment.SUPABASE_SECRET_KEY,Authorization:`Bearer ${environment.SUPABASE_SECRET_KEY}`},signal:AbortSignal.timeout(8000)})}catch{throw unavailable()}
    if(!response.ok)throw unavailable() // including provider authentication failures: no fallback
    let schema;try{schema=await response.json()}catch{throw unavailable()}
    if(!schema||!schema.paths||typeof schema.paths!=='object'||Array.isArray(schema.paths))throw unavailable()
    return ['/rpc/seo_snapshot_015','/rpc/update_seo_page_015'].every(path=>Object.hasOwn(schema.paths,path))
  }
}
export class SeoService {
  constructor(client,logger=console,discover=createSeoDiscovery()){this.client=client;this.logger=logger;this.discover=discover}
  context(config,actor){
    const origin=config?.allowedOrigins?.[0]
    if(origin!==seoCanonicalOrigin||typeof actor?.userId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actor.userId))throw unavailable()
    if(!this.client)throw unavailable()
    return origin
  }
  error(error,writing=false){
    if(absent(error))return missing()
    if(error?.code==='42501')return new SeoApiError(403,'SEO_PERMISSION_DENIED','You do not have permission to access these SEO settings.')
    if(['40001','40P01','55P03'].includes(error?.code))return conflict()
    if(['22023','22P02'].includes(error?.code))return new SeoApiError(400,'SEO_INVALID_REQUEST','Check the SEO fields and original revision.')
    if(['55000','25001','23514','23505','23503'].includes(error?.code))return new SeoApiError(503,'SEO_UPDATE_REJECTED','The database rejected this SEO operation. Preserve your edits and contact the owner.')
    return writing?uncertain():unavailable()
  }
  async snapshot(origin,actor){
    let result;try{result=await this.client.rpc('seo_snapshot_015',{p_actor_id:actor.userId,p_canonical_origin:origin})}catch{throw unavailable()}
    if(result?.error)throw this.error(result.error)
    if(!isSeoSnapshot(result?.data))throw new SeoApiError(503,'SEO_RESPONSE_INVALID','The SEO snapshot could not be validated. Writes are unavailable.')
    return result.data
  }
  async list(config,actor){
    const origin=this.context(config,actor)
    if(!await this.discover())return this.readOnly(origin)
    try{return {...await this.snapshot(origin,actor),writeAccess:{enabled:true,code:'RELEASE_015_READY'}}}
    catch(error){if(error instanceof SeoApiError&&error.code==='SEO_RELEASE_UNAVAILABLE')return this.readOnly(origin);throw error}
  }
  async readOnly(origin){
    let result;try{result=await this.client.from('seo_settings').select('page_key,route_path,title,description,canonical_url,robots,og_title,og_description,og_image_secure_url,og_image_cloudinary_public_id,active,updated_at')
      .range(0,100)}catch{throw unavailable()}
    if(result.error||!Array.isArray(result.data)||result.data.length>100)throw unavailable()
    const rows=new Map()
    for(const r of result.data){
      if(!r||typeof r.page_key!=='string'||typeof r.route_path!=='string')throw unavailable()
      if(!Object.keys(seoPages).includes(r.page_key.toLowerCase())&&!Object.values(seoPages).includes(r.route_path.toLowerCase()))continue
      if(!Object.hasOwn(seoPages,r.page_key)||seoPages[r.page_key]!==r.route_path||rows.has(r.page_key))throw unavailable();rows.set(r.page_key,r)
    }
    const data={contractVersion:15,canonicalOrigin:origin,pages:Object.entries(seoPages).map(([pageKey,routePath])=>{
      const r=rows.get(pageKey)
      return {pageKey,routePath,metadata:r?{title:r.title,description:r.description,canonicalUrl:r.canonical_url,ogTitle:r.og_title,ogDescription:r.og_description}:emptySeoMetadata(),
        readOnly:r?{active:r.active,robots:r.robots,ogImage:r.og_image_secure_url,ogImagePublicId:r.og_image_cloudinary_public_id}:{active:null,robots:null,ogImage:null,ogImagePublicId:null},updatedAt:r?.updated_at??null,revision:null}
    }),writeAccess:{enabled:false,code:'SEO_RELEASE_UNAVAILABLE'}}
    if(!isSeoDashboard(data))throw unavailable()
    return data
  }
  async save(key,input,config,actor){
    const origin=this.context(config,actor),patch=validateSeoPatch(key,input.patch,origin)
    if(!isSeoRevision(input.expectedRevision,key))throw new SeoApiError(400,'SEO_REVISION_REQUIRED','An original valid SEO revision is required.')
    if(!patch||! /^[A-Za-z0-9._:-]{1,128}$/.test(actor.requestId??''))throw new SeoApiError(400,'SEO_INVALID_REQUEST','Check the SEO fields.')
    if(!await this.discover())throw missing()
    // Read for result validation ONLY. Never replace the caller's revision or retry.
    const before=(await this.snapshot(origin,actor)).pages.find(p=>p.pageKey===key)
    if(JSON.stringify(before.revision)!==JSON.stringify(input.expectedRevision)){
      // JSON key order is not part of a revision's identity.
      const fields=['contractVersion','pageKey','routePath','state','token']
      if(fields.some(k=>before.revision[k]!==input.expectedRevision[k]))throw conflict()
    }
    let result
    try{result=await this.client.rpc('update_seo_page_015',{p_page_key:key,p_patch:patch,p_expected_revision:input.expectedRevision,
      p_actor_id:actor.userId,p_request_id:actor.requestId,p_canonical_origin:origin})}catch{throw uncertain()}
    if(result?.error)throw this.error(result.error,true)
    if(!acknowledgesSeoPatch(before,patch,result?.data,actor.requestId))throw uncertain()
    return result.data
  }
}
