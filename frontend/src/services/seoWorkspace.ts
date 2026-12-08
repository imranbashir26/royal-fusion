import {seoFields,validateSeoPatch} from '../../../shared/seoSettings.js'
import type {SeoDashboard,SeoField,SeoKey,SeoMetadata,SeoPage,SeoPatch} from '../../../shared/seoSettings.js'

export const seoTabs=[{id:'overview',label:'SEO Overview'},{id:'page',label:'Page SEO'},{id:'social',label:'Social Sharing'},{id:'technical',label:'Technical SEO'}] as const
export type SeoTab=typeof seoTabs[number]['id']
export const tabFields:Record<'page'|'social',readonly SeoField[]>={page:['title','description','canonicalUrl'],social:['ogTitle','ogDescription']}
export const pageNames:Record<SeoKey,string>={home:'Home',shop:'Shop',collections:'Collections',attars:'Attars',about:'About Royal Fusion',contact:'Contact'}
export const fieldLabels:Record<SeoField,string>={title:'SEO title',description:'Meta description',canonicalUrl:'Canonical URL',ogTitle:'Open Graph title',ogDescription:'Open Graph description'}
export const metadataStatus=(page:SeoPage)=>page.updatedAt===null?'Unsaved / default':page.readOnly.active?'Active saved metadata':'Inactive saved metadata'
const populated=(value:string)=>!!value.trim()
export function seoOverview(data:SeoDashboard,dirty:Partial<Record<SeoKey,SeoPatch>>={}){
  const rows=data.pages.map(page=>({page,saved:page.updatedAt!==null,title:populated(page.metadata.title),description:populated(page.metadata.description),
    social:populated(page.metadata.ogTitle)&&populated(page.metadata.ogDescription),pending:Object.keys(dirty[page.pageKey]??{}).length,
    missing:(['title','description','ogTitle','ogDescription'] as SeoField[]).filter(field=>!populated(page.metadata[field]))}))
  return {rows,total:rows.length,saved:rows.filter(r=>r.saved).length,active:rows.filter(r=>r.page.readOnly.active===true).length,
    unsaved:rows.filter(r=>!r.saved).length,titles:rows.filter(r=>r.title).length,descriptions:rows.filter(r=>r.description).length,
    social:rows.filter(r=>r.social).length,pending:rows.filter(r=>r.pending>0).length}
}
export function seoFieldErrors(key:SeoKey,values:SeoMetadata,fields:readonly SeoField[]){
  return Object.fromEntries(fields.filter(field=>!validateSeoPatch(key,{[field]:values[field]})).map(field=>[field,field==='canonicalUrl'
    ?'Leave blank for fallback or use the exact intended production URL shown below.'
    :`Use plain text, without HTML or control characters, within ${seoFields[field]} characters.`])) as Partial<Record<SeoField,string>>
}
export type SeoFallback={title:string;description:string;canonical:string;ogTitle:string;ogDescription:string;ogImage:string}
export function seoPreview(page:SeoPage,dirty:SeoPatch,fallback:SeoFallback,canonicalOrigin:string){
  const values={...page.metadata,...dirty},intendedUrl=canonicalOrigin+page.routePath
  const source=(field:SeoField)=>{
    if(Object.hasOwn(dirty,field))return values[field].trim()?'Pending edit':'Pending clear'
    if(values[field].trim())return 'Saved value'
    const related=field==='ogTitle'?'title':field==='ogDescription'?'description':null
    return related&&values[related].trim()?(Object.hasOwn(dirty,related)?'Pending Page SEO':'Saved Page SEO'):'Fallback'
  }
  return {values,intendedUrl,title:values.title.trim()||fallback.title,description:values.description.trim()||fallback.description,
    ogTitle:values.ogTitle.trim()||values.title.trim()||fallback.ogTitle||fallback.title,
    ogDescription:values.ogDescription.trim()||values.description.trim()||fallback.ogDescription||fallback.description,
    image:page.readOnly.ogImage||fallback.ogImage,imageSource:page.readOnly.ogImage?'Saved page image':fallback.ogImage?'Storefront fallback image':'No image available',source}
}
// Repository assessment findings, not live crawler probes or an indexing score.
export const technicalReadiness=[
  {title:'Route metadata policy',status:'Implemented',detail:'A shared route-aware policy uses the trusted canonical origin, saved active overrides and route-specific fallbacks. Loading, missing, unavailable, private and filtered routes receive conservative client metadata. This is not proof of HTTP or crawler behavior.'},
  {title:'Sitemap delivery',status:'Local foundation',detail:'Dynamic XML is implemented locally; the authorized local GET/HEAD checkpoint verified 404/no-store with publication disabled. Connected generated XML and production routing remain unverified. This is not a deployed sitemap.'},
  {title:'robots.txt delivery',status:'Local foundation',detail:'The authorized local GET/HEAD checkpoint verified 404/no-store behind the disabled publication hold. Prepared launch rules leave public APIs and rendering resources crawlable. Production routing is unchanged; robots is not authentication or a substitute for page noindex.'},
  {title:'Crawlable HTML & rendering',status:'Deferred',detail:'Route-aware client metadata and navigation cleanup remain implemented. Full SSR and capacity assessment are deferred by Owner decision. Initial HTML/status limitations are not solved by sitemap or robots generation.'},
  {title:'Structured data',status:'Client foundation',detail:'Route-aware Organization, Product, BreadcrumbList and published Sanity Article JSON-LD use existing public data. Offers are omitted; ratings require actual approved reviews. Private, unavailable and noindex routes clear the managed graph. Initial-HTML delivery, deployed validation and rich results remain unverified; SSR is deferred.'},
  {title:'Google Search Console',status:'Unverified',detail:'No application reporting integration was found. Property ownership, DNS verification and indexing reports have not been verified. No traffic or ranking metrics are available.'},
] as const
