import assert from 'node:assert/strict'
import test from 'node:test'
import {z} from 'zod'
import {createStructuredData,serializeStructuredData} from '../src/services/structuredData.ts'
import {mapPublicSettingsRows} from '../src/services/publicSettingsMapper.ts'
import {resolveRouteMetadata,metadataCanonicalOrigin as origin} from '../../shared/metadataPolicy.js'
import {blogFixture,configuration} from './support/blogFixtures.mjs'

const settings=mapPublicSettingsRows([{key:'branding',value:{brandName:'Royal Fusion',logoUrl:'https://res.cloudinary.com/fixture/image/upload/logo.png'}},
  {key:'contact',value:{businessAddress:'Shop #544, Saddar Bazar, Attock Cantt, Pakistan',phone:'+92 3278647667',email:'billing@royal-fusion.com',
    instagram:'https://www.instagram.com/royalfusionfixture',facebook:'https://facebook.com/royalfusionfixture'}}]).settings
const product={id:'11111111-1111-4111-8111-111111111111',name:'Baraan',slug:'baraan',commerceKind:'standard',status:'Published',active:true,
  description:'<p>Fresh fragrance for everyday wear.</p>',shortDescription:'Fresh fragrance.',image:'https://res.cloudinary.com/fixture/image/upload/baraan.webp',gallery:[],
  rating:4.9,reviewCount:999,stock:0,price:2900,isAttar:false}
const pack={...product,id:'22222222-2222-4222-8222-222222222222',slug:'discovery-pack',name:'Discovery Pack',commerceKind:'tester_pack',
  mode:'configurable',manualAvailable:false,available:false,orderingEnabled:false,purchasable:false,price:0,minimumUnits:2}
const review=(id,rating,productId=product.id)=>({id,productId,rating,name:'TEST ONLY reviewer',text:'TEST ONLY isolated review.',product:product.name,city:''})
function input(path='/',extra={}){
  const base={path,products:[product],settings,approvedReviews:[],publicDataReady:true,pack:{state:'loading'},...extra}
  return {...base,metadata:extra.metadata??resolveRouteMetadata(base)}
}
const node=(graph,type)=>graph?.['@graph'].find(node=>node['@type']===type)
const https=z.url({protocol:/^https$/})
const ref=z.object({'@id':https}).strict()
// Narrow local Schema.org shapes for this implementation, not Google validation
// or a claim of rich-result eligibility. Unknown DTO fields cannot leak through.
const shape=z.object({'@context':z.literal('https://schema.org'),'@graph':z.array(z.discriminatedUnion('@type',[
  z.object({'@type':z.literal('Organization'),'@id':https,name:z.string().min(1),url:https,logo:https.optional(),
    telephone:z.string().optional(),email:z.email().optional(),address:z.string().optional(),sameAs:z.array(https).optional()}).strict(),
  z.object({'@type':z.literal('Product'),'@id':https,url:https,name:z.string().min(1),description:z.string().optional(),image:z.array(https).optional(),
    brand:z.object({'@type':z.literal('Brand'),name:z.string().min(1)}).strict(),
    aggregateRating:z.object({'@type':z.literal('AggregateRating'),ratingValue:z.number().min(1).max(5),reviewCount:z.number().int().positive(),bestRating:z.literal(5),worstRating:z.literal(1)}).strict().optional()}).strict(),
  z.object({'@type':z.literal('Article'),'@id':https,url:https,mainEntityOfPage:https,headline:z.string().min(1),description:z.string(),image:z.array(https),
    datePublished:z.iso.datetime(),dateModified:z.iso.datetime(),author:z.object({name:z.string().min(1)}).strict(),publisher:ref}).strict(),
  z.object({'@type':z.literal('BreadcrumbList'),'@id':https,itemListElement:z.array(z.object({'@type':z.literal('ListItem'),position:z.number().int().positive(),name:z.string().min(1),item:https}).strict()).min(2)}).strict(),
]))}).strict()
const valid=graph=>{shape.parse(graph);assert.equal(new Set(graph['@graph'].map(node=>node['@id'])).size,graph['@graph'].length);return graph}

test('Organization uses only approved public identity/contact/branding and configured valid social profiles',()=>{
  const graph=valid(createStructuredData(input())),org=node(graph,'Organization')
  assert.equal(org.name,'Royal Fusion');assert.equal(org.url,origin+'/');assert.equal(org.email,'billing@royal-fusion.com')
  assert.equal(org.telephone,'+92 3278647667');assert.equal(org.address,settings.businessAddress);assert.equal(org.logo,settings.logo)
  assert.deepEqual(org.sameAs,[settings.instagramLink,settings.facebookLink]);assert.equal(node(graph,'BreadcrumbList'),undefined)
  for(const field of ['legalName','taxID','vatID','foundingDate','openingHours','geo','aggregateRating'])assert.equal(org[field],undefined)
  const invalid={...settings,phoneNumber:'',whatsappNumber:'',emailAddress:'hello@royalfusion.pk',businessAddress:'Karachi, Pakistan',logo:'javascript:alert(1)',
    instagramLink:'https://user:SECRET@instagram.com/private',facebookLink:'https://facebook.com.evil.invalid/profile',tiktokLink:'https://tiktok.com/',youtubeLink:'http://youtube.com/profile'}
  const safe=node(valid(createStructuredData(input('/',{settings:invalid}))),'Organization')
  for(const field of ['logo','email','telephone','address','sameAs'])assert.equal(safe[field],undefined)
})

test('unavailable public settings do not reuse contact/profile details or invent a logo URL',()=>{
  const graph=valid(createStructuredData(input('/about',{publicDataReady:false,bundledLogo:'/src/assets/brand/logo.png'})))
  assert.deepEqual(node(graph,'Organization'),{'@type':'Organization','@id':origin+'/#organization',name:'Royal Fusion',url:origin+'/'})
  const built=node(createStructuredData(input('/about',{publicDataReady:false,bundledLogo:'/assets/logo-hash.png'})),'Organization')
  assert.equal(built.logo,origin+'/assets/logo-hash.png')
})

test('published perfumes, attars and testers retain authentic identities/images independently of zero stock',()=>{
  for(const row of [product,{...product,isAttar:true},{...product,commerceKind:'tester'}]){
    const graph=valid(createStructuredData(input('/product/baraan',{products:[row]}))),entity=node(graph,'Product')
    assert.equal(entity.name,row.name);assert.equal(entity.url,origin+'/product/baraan');assert.equal(entity.description,'Fresh fragrance for everyday wear.')
    assert.deepEqual(entity.image,[product.image]);assert.equal(entity.brand.name,'Royal Fusion')
    assert.equal(entity.aggregateRating,undefined);assert.equal(entity.offers,undefined);assert.equal(entity.price,undefined);assert.equal(entity.availability,undefined)
    const trail=node(graph,'BreadcrumbList').itemListElement
    assert.deepEqual(trail.map(item=>item.position),[1,2,3]);assert.equal(trail[1].item,origin+(row.isAttar?'/attars':'/shop'))
    assert.equal(trail[2].name,row.name);assert.equal(trail[2].item,entity.url)
  }
})

test('only matching genuine Approved public reviews form aggregates; seeded values and unrelated feedback are unused',()=>{
  const approvedReviews=[review('one',5),review('two',4),review('other-product',1,'other')]
  const graph=valid(createStructuredData(input('/product/baraan',{approvedReviews})))
  assert.deepEqual(node(graph,'Product').aggregateRating,{'@type':'AggregateRating',ratingValue:4.5,reviewCount:2,bestRating:5,worstRating:1})
  for(const rows of [[],[review('other',5,'another')],[review('same',5),review('same',5)],[review('bad',0)],[review('bad',6)],[review('bad',4.5)],
    [{...review('bad',5),text:''}]]) assert.equal(node(createStructuredData(input('/product/baraan',{approvedReviews:rows})),'Product').aggregateRating,undefined)
})

test('both pack modes omit offers, fixed/configurable prices, stock claims and unsupported pack reviews',()=>{
  for(const mode of ['fixed','configurable'])for(const orderingEnabled of [false,true]){
    const data={...pack,mode,orderingEnabled,purchasable:orderingEnabled,available:true,price:mode==='fixed'?900:null}
    const graph=valid(createStructuredData(input('/discovery-packs/discovery-pack',{pack:{state:'ready',data},approvedReviews:[review('pack',5,pack.id)]})))
    const entity=node(graph,'Product');assert.equal(entity.name,pack.name)
    for(const field of ['offers','price','lowPrice','availability','aggregateRating'])assert.equal(entity[field],undefined)
    assert.equal(node(graph,'BreadcrumbList').itemListElement[1].item,origin+'/discovery-packs')
  }
})

test('all six static pages and held policy routes use existing navigation identities, not invented landing pages',()=>{
  for(const path of ['/','/shop','/collections','/attars','/about','/contact','/privacy-policy','/terms-and-conditions','/shipping-policy','/returns-refunds',
    '/discovery-packs']){
    const graph=valid(createStructuredData(input(path,{pack:{state:'ready'}}))),breadcrumb=node(graph,'BreadcrumbList')
    assert.equal(node(graph,'Product'),undefined);assert.equal(node(graph,'Article'),undefined)
    if(path!=='/')assert.equal(breadcrumb.itemListElement.at(-1).item,origin+path)
  }
})

test('private, unknown, filtered, inactive, loading/missing/unavailable and forged canonicals produce no graph',()=>{
  for(const path of ['/admin','/admin/seo','/cart','/checkout','/wishlist','/account','/unknown','/terms','/collections/royal','/product/baraan/'])assert.equal(createStructuredData(input(path)),null,path)
  for(const search of ['?search=oud','?category=attars','?collection=royal'])assert.equal(createStructuredData(input('/shop',{search})),null)
  for(const catalogState of ['loading','missing','unavailable'])assert.equal(createStructuredData(input('/product/baraan',{catalogState})),null)
  for(const row of [{...product,status:'Draft'},{...product,active:false},{...product,status:undefined}])assert.equal(createStructuredData(input('/product/baraan',{products:[row]})),null)
  for(const state of ['loading','missing','unavailable'])assert.equal(createStructuredData(input('/discovery-packs/discovery-pack',{pack:{state,data:pack}})),null)
  assert.equal(createStructuredData(input('/discovery-packs/'+pack.id,{pack:{state:'ready',data:pack}})),null)
  assert.equal(createStructuredData(input('/about',{seo:[{slug:'/about',active:true,robots:'noindex,follow'}]})),null)
  assert(createStructuredData(input('/about',{seo:[{slug:'/about',active:false,robots:'noindex,follow'}]})))
  const original=input('/about')
  for(const canonical of ['http://localhost:5173/about','https://evil.invalid/about',origin+'/other',origin+'/about?x=1',origin+'/about#x'])assert.equal(createStructuredData({...original,metadata:{...original.metadata,canonical}}),null)
})

test('published Sanity Article uses actual headline, author, dates, featured image and canonical without private raw fields',async()=>{
  const {data:article}=await blogFixture().service.getBySlug('fragrance-journal'),path='/blogs/'+article.slug
  const metadata=resolveRouteMetadata({path,editorial:{state:'ready',metadata:{title:article.title,description:article.excerpt,canonical:article.seo.canonicalUrl,robots:'index,follow'}}})
  const data=input(path,{metadata,article:{status:'ready',data:article},blogConfiguration:configuration})
  const graph=valid(createStructuredData(data)),entity=node(graph,'Article')
  assert.equal(entity.headline,article.title);assert.equal(entity.author.name,article.author.name)
  assert.equal(entity.author['@type'],undefined);assert.equal(entity.author.url,undefined)
  assert.equal(entity.datePublished,article.publishedAt);assert.equal(entity.dateModified,article.updatedAt)
  assert.match(entity.image[0],/^https:\/\/cdn\.sanity\.io\/images\/6n1y88j4\/production\//)
  assert.equal(entity.mainEntityOfPage,metadata.canonical);assert.equal(entity.publisher['@id'],node(graph,'Organization')['@id'])
  assert.doesNotMatch(JSON.stringify(graph),/PRIVATE|body|internalNotes|token|private@example/)
  for(const change of [a=>{a.id='drafts.post-a'},a=>{a.seo.noIndex=true},a=>{a.slug='other'},a=>{a.updatedAt='2026-02-30T00:00:00.000Z'},
    a=>{a.seo.canonicalUrl='https://evil.invalid/blogs/fragrance-journal'},a=>{a.body=[]}]){
    const bad=structuredClone(article);change(bad);assert.equal(createStructuredData({...data,article:{status:'ready',data:bad}}),null)
  }
  for(const status of ['loading','not-found','unavailable','empty'])assert.equal(createStructuredData({...data,article:{status,data:article}}),null)
})

test('safe serialization prevents script breakouts and preserves source text without HTML execution',()=>{
  const name='Perfume </script><script>globalThis.__unsafe=1</script> & "quoted"\u2028\u2029'
  const graph=createStructuredData(input('/product/baraan',{products:[{...product,name}],settings:{...settings,brandName:name}}))
  const serialized=serializeStructuredData(graph)
  assert.doesNotMatch(serialized,/[<>&\u2028\u2029]/)
  assert.equal(node(JSON.parse(serialized),'Product').name,name.replace(/\s+/g,' ').trim())
  assert.match(serialized,/\\u003c\/script\\u003e/);assert.equal(serializeStructuredData(null),'')
  assert.throws(()=>serializeStructuredData({'@context':'https://schema.org','@graph':[{'@type':'Organization',name:'x'.repeat(65537)}]}),/budget/)
})
