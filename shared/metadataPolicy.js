import {seoCanonicalOrigin} from './seoSettings.js'

// Trusted release configuration, never a browser/request origin. Pure policy:
// no DOM, database, network, React or framework dependencies.
export const metadataCanonicalOrigin=seoCanonicalOrigin
export const staticMetadata=Object.freeze({
  '/':{title:'Royal Fusion | Perfumes, Attars & Discovery Packs',description:'Discover Royal Fusion perfumes, attars and fragrance testers. Explore scents, curated collections and Discovery Packs to find your next fragrance.'},
  '/shop':{title:'Shop Perfumes & Fragrance Testers | Royal Fusion',description:'Browse Royal Fusion perfumes, attars and individual fragrance testers. Explore scent families and compare fragrances from the published collection.'},
  '/collections':{title:'Curated Fragrance Collections | Royal Fusion',description:'Explore Royal Fusion fragrance collections, from everyday essentials to evening scents. Discover perfumes grouped by character, style and occasion.'},
  '/attars':{title:'Shop Attars | Royal Fusion',description:'Explore Royal Fusion attars and their fragrance notes. Browse the attar collection and discover scents that suit your preferences.'},
  '/about':{title:'About Royal Fusion | Our Fragrance Story',description:'Learn about Royal Fusion, our fragrance collection and the ideas behind our perfumes, attars and discovery experiences.'},
  '/contact':{title:'Contact Royal Fusion | Fragrance & Order Support',description:'Contact Royal Fusion for fragrance guidance, order enquiries and customer support. Find our current contact details and send a message to our team.'},
})
// Held policy copy is deliberately unchanged until the coordinated content cutover.
export const policyMetadata=Object.freeze({
  '/privacy-policy':{title:'Privacy Policy | Royal Fusion',description:'Learn how Royal Fusion protects customer personal information, order data, and privacy in Pakistan.'},
  '/terms-and-conditions':{title:'Terms and Conditions | Royal Fusion',description:'Read the official terms and conditions for ordering luxury perfumes and attars from Royal Fusion.'},
  '/shipping-policy':{title:'Shipping & Delivery Policy | Royal Fusion',description:'PKR 200 standard delivery across Pakistan. Free shipping on merchandise subtotals of PKR 5,000 or more after discounts, excluding delivery charges.'},
  '/returns-refunds':{title:'Returns, Refunds & Exchanges | Royal Fusion',description:'15-day returns and exchanges for eligible perfumes and attars with at least 98% fragrance volume remaining and original packaging. Conditions apply.'},
})
const packListing={title:'Discovery Packs & Fragrance Testers | Royal Fusion',description:'Explore Royal Fusion Discovery Packs. Compare curated fragrance tester sets or discover the configurable pack using published tester options.'}
const aliases={'/terms':'/terms-and-conditions','/terms-of-service':'/terms-and-conditions','/return-policy':'/returns-refunds','/tester-packs':'/discovery-packs'}
export const validMetadataSlug=value=>typeof value==='string'&&value.length<=200&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
export function metadataText(value,max=500){return typeof value==='string'?value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):''}
export function metadataImage(value){
  if(typeof value!=='string'||value.length>2048||/[<>\s\\]/.test(value))return ''
  try{const local=value.startsWith('/assets/')||value.startsWith('/uploads/'),url=local?new URL(value,metadataCanonicalOrigin):new URL(value)
    if(local&&!url.pathname.startsWith(value.startsWith('/assets/')?'/assets/':'/uploads/'))return ''
    return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return ''}
}
export function metadataCanonical(path){
  if(typeof path!=='string'||!path.startsWith('/')||path.startsWith('//')||/[\s<>\\?#]/.test(path))return ''
  try{const url=new URL(path,metadataCanonicalOrigin);return url.origin===metadataCanonicalOrigin&&url.pathname===path?url.href:''}catch{return ''}
}
const saved=(rows,path)=>rows?.find(row=>row.active===true&&row.slug===path)
const published=row=>row?.status==='Published'&&row.active===true
function savedRobots(value){
  if(typeof value!=='string'||!value.trim())return 'index,follow'
  const tokens=value.toLowerCase().split(',').map(token=>token.trim())
  if(tokens.some(token=>!['index','noindex','follow','nofollow','all','none'].includes(token)))return 'noindex,follow'
  return `${tokens.includes('noindex')||tokens.includes('none')?'noindex':'index'},${tokens.includes('nofollow')||tokens.includes('none')?'nofollow':'follow'}`
}
const queryFiltered=search=>{try{return [...new URLSearchParams(search).keys()].some(key=>!/^utm_(source|medium|campaign|term|content)$|^(gclid|fbclid|msclkid)$/.test(key))}catch{return true}}
function result(values,state='ready',source='bundled',eligible=true){
  const title=metadataText(values.title,200)||'Royal Fusion',description=metadataText(values.description)
  return {title,description,canonical:values.canonical??'',robots:values.robots??(eligible?'index,follow':'noindex,follow'),
    ogTitle:metadataText(values.ogTitle,200)||title,ogDescription:metadataText(values.ogDescription)||description,ogImage:metadataImage(values.ogImage),
    ogType:values.ogType??'website',state,source,eligible:eligible&&!/\bnoindex\b/i.test(values.robots??'')}
}
function withheld(label,state,source){return result({title:`${state==='loading'?'Loading':state==='missing'?'Not found:':'Temporarily unavailable:'} ${label} | Royal Fusion`,description:''},state,source,false)}
function entity(row,route,requested,source,search){
  if(!published(row)||!validMetadataSlug(row.slug)||!metadataText(row.name))return withheld(source==='pack'?'Discovery Pack':'Product','missing',source)
  const canonical=metadataCanonical(`${route}/${row.slug}`),alias=requested!==`${route}/${row.slug}`
  const title=metadataText(row.seoTitle,200)||`${metadataText(row.name,170)} | Royal Fusion`
  const description=metadataText(row.seoDescription)||metadataText(row.shortDescription||row.description,160)
  return result({title,description,canonical,ogImage:[row.image,row.cardImage,...(row.gallery??[])].map(metadataImage).find(Boolean)||'',ogType:'product'},'ready',source,!alias&&!queryFiltered(search))
}
/** Inputs must be public DTOs from their owning adapters; stale/error state is explicit. */
export function resolveRouteMetadata({path,search='',seo=[],products=[],categories=[],collections=[],catalogState='ready',pack,editorial}={}){
  if(typeof path!=='string'||!metadataCanonical(path))return withheld('Page','missing','route')
  const normalized=path==='/'?path:path.replace(/\/+$/,'')
  if(path!==normalized){const base=resolveRouteMetadata({path:normalized,search,seo,products,categories,collections,catalogState,pack,editorial});return {...base,eligible:false,robots:'noindex,follow'}}
  if(path==='/fragrance-finder')return result({title:'Find Your Fragrance | Royal Fusion',robots:'noindex,follow'},'ready','finder',false)
  if(path==='/request-a-fragrance')return result({title:'Request a Fragrance | Royal Fusion',robots:'noindex,follow'},'ready','fragrance-request',false)
  if(/^\/(admin|account|auth|login|signin|sign-in|register|signup|reset-password|forgot-password|verify-email|customer)(?:\/|$)/i.test(path)||/^\/(cart|checkout|wishlist)(?:\/|$)/i.test(path))return result({title:'Royal Fusion',robots:'noindex,nofollow'},'ready','private',false)
  if(aliases[path])return result({title:'Royal Fusion',canonical:metadataCanonical(aliases[path])},'ready','alias',false)
  if(path.startsWith('/tester-packs/'))return result({title:'Royal Fusion'},'ready','alias',false)
  if(/^\/blogs(?:\/|$)/.test(path)){
    if(path!=='/blogs'&&(!validMetadataSlug(path.slice(7))||path.slice(7).length>96))return withheld('Royal Fusion Journal','missing','sanity')
    if(!editorial)return withheld('Royal Fusion Journal','unavailable','sanity')
    const meta=editorial.metadata
    // Native Sanity adapter owns publication, pagination, noIndex and image validation.
    // A mismatched canonical configuration never authorizes another production host.
    if(!meta)return withheld('Royal Fusion Journal','unavailable','sanity')
    if(meta.canonical){try{const url=new URL(meta.canonical);if(url.origin!==metadataCanonicalOrigin||url.pathname!==normalized||url.username||url.password||url.hash)throw Error()
      if(url.search){if(path!=='/blogs')throw Error();for(const [key,value] of url.searchParams){if(!['page','pageSize'].includes(key)||url.searchParams.getAll(key).length!==1||!/^\d+$/.test(value)||Number(value)<1||Number(value)>(key==='page'?1000:50))throw Error()}}
    }catch{return withheld('Royal Fusion Journal','unavailable','sanity')}}
    const ready=editorial.state==='ready',eligible=ready&&meta.robots==='index,follow'
    if(!ready)return result({title:'Royal Fusion Journal',canonical:meta.canonical,robots:'noindex,follow'},editorial.state,'sanity',false)
    return result({...meta,ogType:/^\/blogs\/[^/]+\/?$/.test(path)?'article':'website'},editorial.state,'sanity',eligible)
  }
  if(path.startsWith('/product/')){
    if(catalogState!=='ready')return withheld('Product',catalogState==='loading'?'loading':'unavailable','catalogue')
    const slug=path.slice('/product/'.length),row=products.find(p=>p.slug===slug)
    return row&&row.commerceKind!=='tester_pack'?entity(row,'/product',path,'catalogue',search):withheld('Product','missing','catalogue')
  }
  if(path.startsWith('/discovery-packs/')){
    if(!pack||pack.state!=='ready')return withheld('Discovery Pack',pack?.state==='missing'?'missing':pack?.state==='unavailable'?'unavailable':'loading','pack')
    const key=path.slice('/discovery-packs/'.length),row=pack.data
    if(!row||row.commerceKind!=='tester_pack'||![row.slug,row.id].includes(key))return withheld('Discovery Pack','missing','pack')
    return entity(row,'/discovery-packs',path,'pack',search)
  }
  const policy=policyMetadata[path],defaults=staticMetadata[path]??(path==='/discovery-packs'?packListing:null)
  if(!policy&&!defaults)return withheld('Page','missing','route')
  if(['/shop','/attars','/collections'].includes(path)&&catalogState!=='ready')return {...withheld('Catalogue',catalogState==='loading'?'loading':'unavailable','catalogue'),title:defaults.title,ogTitle:defaults.title}
  if(path==='/discovery-packs'&&pack?.state!=='ready')return {...withheld('Discovery Packs',pack?.state==='unavailable'?'unavailable':'loading','pack'),title:packListing.title,ogTitle:packListing.title}
  const override=saved(seo,path),params=new URLSearchParams(search),collectionSlug=params.get('collection')?.replace(/^royal-collection$/,'royal-fusion-originals')
  const collection=path==='/shop'?collections.find(c=>c.slug===collectionSlug&&c.active!==false):null
  const category=path==='/shop'?categories.find(c=>(c.slug===params.get('category')||c.name===params.get('category'))&&c.active!==false&&c.status!=='Draft'&&c.status!=='Archived'):null
  const owner=collection??category
  const title=metadataText(owner?.seoTitle,200)||policy?.title||metadataText(override?.seoTitle,200)||defaults.title
  const description=metadataText(owner?.seoDescription)||policy?.description||metadataText(override?.metaDescription)||defaults.description
  const robots=savedRobots(override?.robots)
  const filtered=queryFiltered(search)
  return result({title,description,canonical:metadataCanonical(path),robots:filtered?'noindex,follow':robots,
    ogTitle:owner?title:override?.ogTitle,ogDescription:owner?description:override?.ogDescription,
    ogImage:owner?(collection?.bannerImage||category?.icon):override?.ogImage},'ready',owner?'catalogue-filter':policy?'policy-static-held':override?'saved-static':'bundled',!filtered)
}
