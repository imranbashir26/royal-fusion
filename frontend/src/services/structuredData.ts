import {metadataCanonical,metadataCanonicalOrigin,metadataImage,metadataText,policyMetadata,staticMetadata,validMetadataSlug} from '../../../shared/metadataPolicy.js'
import type {MetadataEntity,PackMetadataState,RouteMetadata} from '../../../shared/metadataPolicy.js'
import type {WebsiteSettings} from '../types/admin'
import type {Product,Review} from '../types/index'
import type {BlogRouteState} from '../blog/PublicBlogProvider'
import {blogImageUrl} from './blogImages.ts'
import type {PublicBlogConfiguration} from './publicBlogsApi'
import {publicAddress,publicEmail,publicPhone} from '../utils/contactDetails.ts'

type Json=string|number|boolean|null|Json[]|{[key:string]:Json}
export type StructuredDataNode={[key:string]:Json}
export interface StructuredDataGraph {'@context':'https://schema.org';'@graph':StructuredDataNode[]}
interface Input {
  path:string;metadata:RouteMetadata;settings:WebsiteSettings;publicDataReady:boolean
  products:Product[];approvedReviews:Review[];pack:PackMetadataState
  article?:BlogRouteState;blogConfiguration?:PublicBlogConfiguration;bundledLogo?:string
}
const labels:Record<string,string>={'/':'Home','/shop':'Shop','/collections':'Collections','/attars':'Attars','/about':'About Royal Fusion','/contact':'Contact',
  '/discovery-packs':'Discovery Packs','/blogs':'Scent Journal',
  ...Object.fromEntries(Object.entries(policyMetadata).map(([path,meta])=>[path,meta.title.replace(/ \| Royal Fusion$/,'')]))}
const label=(value:unknown,max=500)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max):''
const organizationId=metadataCanonical('/')+'#organization'
const published=(row:MetadataEntity|undefined)=>row?.status==='Published'&&row.active===true&&validMetadataSlug(row.slug)&&!!label(row.name)

function social(value:string,domains:string[]){
  try{const url=new URL(value),host=url.hostname.replace(/^www\./,'')
    return url.protocol==='https:'&&!url.username&&!url.password&&!/[<>\s\\]/.test(value)&&url.pathname.length>1
      &&domains.some(domain=>host===domain||host.endsWith('.'+domain))?url.href:''
  }catch{return ''}
}
function organization(input:Input):StructuredDataNode{
  const settings=input.publicDataReady?input.settings:undefined
  const name=label(settings?.brandName,120)||'Royal Fusion'
  const node:StructuredDataNode={'@type':'Organization','@id':organizationId,name,url:metadataCanonical('/')}
  const logo=metadataImage(settings?.logo)||metadataImage(input.bundledLogo)
  if(logo)node.logo=logo
  if(settings){
    const phone=publicPhone(settings.phoneNumber)||publicPhone(settings.whatsappNumber)
    const email=publicEmail(settings.emailAddress),address=publicAddress(settings.businessAddress)
    if(phone&&/^[+\d(). -]+$/.test(phone))node.telephone=phone
    if(email&&!/[<>:"\\\s]/.test(email)&&!email.toLowerCase().endsWith('.invalid'))node.email=email
    if(address)node.address=label(address)
    const profiles=[social(settings.instagramLink,['instagram.com']),social(settings.facebookLink,['facebook.com','fb.com']),
      social(settings.tiktokLink,['tiktok.com']),social(settings.youtubeLink,['youtube.com','youtu.be'])].filter(Boolean)
    if(profiles.length)node.sameAs=[...new Set(profiles)]
  }
  return node
}
function aggregate(productId:string,reviews:Review[]):StructuredDataNode|null{
  // Only the already loaded Approved public projection is accepted here. Seeded
  // product ratings, Admin moderation DTOs and homepage testimonials are unused.
  const matching=reviews.filter(review=>review.productId===productId)
  if(!matching.length||new Set(matching.map(review=>review.id)).size!==matching.length
    ||matching.some(review=>!label(review.id)||!label(review.name)||!label(review.text)||!Number.isInteger(review.rating)||review.rating<1||review.rating>5))return null
  return {'@type':'AggregateRating',ratingValue:Number((matching.reduce((sum,review)=>sum+review.rating,0)/matching.length).toFixed(2)),
    reviewCount:matching.length,bestRating:5,worstRating:1}
}
function product(row:MetadataEntity,canonical:string,brand:string):StructuredDataNode{
  const node:StructuredDataNode={'@type':'Product','@id':canonical+'#product',url:canonical,name:label(row.name),brand:{'@type':'Brand',name:brand}}
  const description=metadataText(row.description,5000)||metadataText(row.shortDescription,5000)
  if(description)node.description=description
  const images=[...new Set([row.image,row.cardImage,...(row.gallery??[])].map(metadataImage).filter(Boolean))].slice(0,5)
  if(images.length)node.image=images
  // Intentionally no Offer/price/availability: this phase has no authoritative
  // global purchasing admission. Configurable parents have no fixed price.
  return node
}
function instant(value:string){return typeof value==='string'&&value.length<=40&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value}

/** Pure projection of existing public DTOs and resolved route eligibility. No
 * provider/client construction, fetch, mutation, clock or browser-origin lookup. */
export function createStructuredData(input:Input):StructuredDataGraph|null{
  const {path,metadata,pack}=input
  if(metadata.state!=='ready'||!metadata.eligible||/\bnoindex\b/i.test(metadata.robots))return null
  try{
    const url=new URL(metadata.canonical)
    if(url.origin!==metadataCanonicalOrigin||url.pathname!==path||url.username||url.password||url.hash
      ||url.search&&path!=='/blogs')return null
    const org=organization(input),nodes:StructuredDataNode[]=[org]
    let trail:Array<[string,string]>=[['Home',metadataCanonical('/')]]
    if(path.startsWith('/product/')){
      if(!input.publicDataReady)return null
      const row=input.products.find(row=>path===`/product/${row.slug}`)
      if(!published(row)||!row||!['standard','tester'].includes(row.commerceKind??''))return null
      const entity=product(row,metadata.canonical,String(org.name)),rating=aggregate(row.id,input.approvedReviews)
      if(rating)entity.aggregateRating=rating
      nodes.push(entity)
      trail.push([row.isAttar?'Attars':'Shop',metadataCanonical(row.isAttar?'/attars':'/shop')],[label(row.name),metadata.canonical])
    }else if(path.startsWith('/discovery-packs/')){
      const row=pack.data
      if(pack.state!=='ready'||!published(row)||!row||row.commerceKind!=='tester_pack'||path!==`/discovery-packs/${row.slug}`)return null
      nodes.push(product(row,metadata.canonical,String(org.name)))
      trail.push(['Discovery Packs',metadataCanonical('/discovery-packs')],[label(row.name),metadata.canonical])
    }else if(path.startsWith('/blogs/')){
      const article=input.article?.data,configuration=input.blogConfiguration
      if(input.article?.status!=='ready'||!article||!configuration||!Array.isArray(article.body)||!article.body.length
        ||!/^[A-Za-z0-9_-]+$/.test(article.id)||path!==`/blogs/${article.slug}`||article.seo.noIndex!==false
        ||article.seo.canonicalUrl!==metadata.canonical||configuration.canonicalOrigin!==metadataCanonicalOrigin
        ||!instant(article.publishedAt)||!instant(article.updatedAt)||!label(article.title)||!label(article.author.name))return null
      nodes.push({'@type':'Article','@id':metadata.canonical+'#article',url:metadata.canonical,
        mainEntityOfPage:metadata.canonical,headline:label(article.title,120),description:label(article.excerpt,240),
        image:[blogImageUrl(article.featuredImage,configuration,1200)],datePublished:article.publishedAt,dateModified:article.updatedAt,
        // The existing author schema has no Person/Organization discriminator.
        // Preserve its actual name without inventing a person type or profile URL.
        author:{name:label(article.author.name,100)},publisher:{'@id':organizationId}})
      trail.push(['Scent Journal',metadataCanonical('/blogs')],[label(article.title,120),metadata.canonical])
    }else if(Object.hasOwn(staticMetadata,path)||Object.hasOwn(policyMetadata,path)||['/blogs','/discovery-packs'].includes(path)){
      if(path!=='/')trail.push([labels[path],metadata.canonical])
    }else return null
    if(trail.length>1)nodes.push({'@type':'BreadcrumbList','@id':metadata.canonical+'#breadcrumbs',itemListElement:trail.map(([name,item],index)=>({'@type':'ListItem',position:index+1,name,item}))})
    return {'@context':'https://schema.org','@graph':nodes}
  }catch{return null}
}

/** Safe for textContent now and inline script embedding by a future renderer.
 * Escaping prevents script breakouts; only projected, public graph data enters. */
export function serializeStructuredData(graph:StructuredDataGraph|null){
  if(!graph)return ''
  const json=JSON.stringify(graph)
  if(json.length>65536)throw new TypeError('Structured data exceeds its public document budget.')
  return json.replace(/[<>&\u2028\u2029]/g,char=>({'<':'\\u003c','>':'\\u003e','&':'\\u0026','\u2028':'\\u2028','\u2029':'\\u2029'}[char]!))
}

/** Own only this managed script; preserve any unrelated document scripts. */
export function applyRouteStructuredData(doc:Document,graph:StructuredDataGraph|null){
  const existing=Array.from(doc.head.querySelectorAll<HTMLScriptElement>('script#rf-route-structured-data,script[data-rf-structured-data="route"]'))
  let json=''
  try{json=serializeStructuredData(graph)}catch{/* Withhold invalid/excessive data, never retain an older route. */}
  if(!json){existing.forEach(node=>node.remove());return}
  const script=existing.shift()??doc.createElement('script');existing.forEach(node=>node.remove())
  script.id='rf-route-structured-data';script.type='application/ld+json';script.dataset.rfStructuredData='route';script.textContent=json
  if(!script.isConnected)doc.head.appendChild(script)
}
