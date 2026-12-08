import {adminAuthClient,AdminAuthError} from './adminAuthClient'
import {isSeoDashboard,isSeoRevision,validateSeoPatch,acknowledgesSeoPatch} from '../../../shared/seoSettings.js'
import type {SeoDashboard,SeoKey,SeoPage,SeoPatch,SeoRevision,SeoMutation} from '../../../shared/seoSettings.js'
export {seoPages} from '../../../shared/seoSettings.js'
export type {SeoDashboard,SeoKey,SeoPage,SeoPatch,SeoRevision,SeoMutation} from '../../../shared/seoSettings.js'

export const adminSeoApi={
  async list():Promise<SeoDashboard>{
    const result=await adminAuthClient.protectedRequest<unknown>('/v1/admin/seo')
    if(!isSeoDashboard(result))throw new AdminAuthError('The SEO response could not be validated. Writes are unavailable.','SEO_RESPONSE_INVALID',503)
    return result
  },
  async save(key:SeoKey,patch:SeoPatch,revision:SeoRevision,before:SeoPage):Promise<SeoMutation>{
    const normalized=validateSeoPatch(key,patch)
    if(!normalized||!isSeoRevision(revision,key))throw new AdminAuthError('Check the SEO fields and original revision.','SEO_INVALID_REQUEST',400)
    let result:unknown
    try{result=await adminAuthClient.protectedRequest(`/v1/admin/seo/${key}`,{method:'PUT',body:JSON.stringify({patch:normalized,expectedRevision:revision})})}
    catch(error){if(error instanceof AdminAuthError&&(error.status<500||['SEO_UPDATE_REJECTED','SEO_RELEASE_UNAVAILABLE','SEO_UNAVAILABLE','SEO_UPDATE_UNCONFIRMED'].includes(error.code)))throw error
      throw new AdminAuthError('The save outcome is uncertain. Reload to reconcile before saving again.','SEO_UPDATE_UNCONFIRMED',503)}
    if(!acknowledgesSeoPatch(before,normalized,result))throw new AdminAuthError('The save response could not be validated. Reload to reconcile.','SEO_UPDATE_UNCONFIRMED',503)
    return result
  },
}
