import {seoPages,emptySeoMetadata} from '../../../../shared/seoSettings.js'
export const actor='11111111-1111-4111-8111-111111111111'
export const origin='https://royalfusion.vercel.app'
export const copy=v=>structuredClone(v)
let sequence=10
export const blankPage=key=>({pageKey:key,routePath:seoPages[key],metadata:emptySeoMetadata(),readOnly:{active:null,robots:null,ogImage:null,ogImagePublicId:null},updatedAt:null,
  revision:{contractVersion:15,pageKey:key,routePath:seoPages[key],state:'absent',token:null}})
export const snapshot=()=>({contractVersion:15,canonicalOrigin:origin,pages:Object.keys(seoPages).map(blankPage)})
export const dashboard=()=>({...snapshot(),writeAccess:{enabled:true,code:'RELEASE_015_READY'}})
export function mutation(before,patch,requestId='req_fixture'){
  const metadata={...before.metadata,...Object.fromEntries(Object.entries(patch).map(([k,v])=>[k,v.trim()]))}
  const changed=Object.keys(patch).some(k=>metadata[k]!==before.metadata[k])
  const page=changed?{...copy(before),metadata,updatedAt:'2026-12-05T10:00:00.000000Z',
    readOnly:before.revision.state==='absent'?{active:false,robots:'index,follow',ogImage:'',ogImagePublicId:''}:copy(before.readOnly),
    revision:{...before.revision,state:'present',token:(++sequence).toString(16).padStart(64,'0')}}:copy(before)
  return {contractVersion:15,pageKey:before.pageKey,changed,page,revision:page.revision,auditId:changed?'33333333-3333-4333-8333-333333333333':null,requestId}
}
