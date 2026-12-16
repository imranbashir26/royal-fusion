import assert from 'node:assert/strict'
import test from 'node:test'
import {resolveRouteMetadata as resolve,metadataCanonicalOrigin as origin,staticMetadata,policyMetadata,metadataImage} from '../../shared/metadataPolicy.js'
import {TesterCatalogService} from '../../backend/server/services/testerCatalogService.js'

const product={id:'11111111-1111-4111-8111-111111111111',name:'Baraan',slug:'baraan',commerceKind:'standard',status:'Published',active:true,stock:0,available:false,
  description:'<p>Fresh fragrance notes for everyday wear.</p>',shortDescription:'Fresh fragrance notes.',image:'https://res.cloudinary.com/fixture/image/upload/baraan.webp',gallery:[]}
const pack={...product,id:'22222222-2222-4222-8222-222222222222',name:'Discovery Pack',slug:'discovery-pack',commerceKind:'tester_pack',mode:'configurable',manualAvailable:false,stockAvailable:false,minimumUnits:2}
test('six static defaults are route-specific, accurate and never require saved rows',()=>{
  const before=JSON.stringify(staticMetadata),titles=new Set()
  for(const [path,defaults] of Object.entries(staticMetadata)){const result=resolve({path});assert.equal(result.title,defaults.title);assert(result.description);assert(result.title.length<=70);assert(result.description.length<=160);assert.equal(result.canonical,origin+path);assert.equal(result.state,'ready');assert.equal(result.eligible,true);titles.add(result.title)}
  assert.equal(titles.size,6);assert.equal(JSON.stringify(staticMetadata),before)
})
test('active exact overrides win without leaking home metadata; inactive records never affect output',()=>{
  const seo=[{slug:'/',active:true,seoTitle:'Home override',ogTitle:'Home OG',ogImage:product.image},{slug:'/contact',active:false,seoTitle:'Hidden',robots:'noindex,nofollow',ogImage:product.image}]
  assert.equal(resolve({path:'/',seo}).title,'Home override')
  let contact=resolve({path:'/contact',seo});assert.equal(contact.title,staticMetadata['/contact'].title);assert.equal(contact.ogImage,'');assert.equal(contact.robots,'index,follow')
  seo[1]={slug:'/contact',active:true,seoTitle:'Contact override',metaDescription:'Saved contact description',ogTitle:'Contact social',canonicalUrl:'https://evil.invalid/contact',robots:'noindex,follow'}
  contact=resolve({path:'/contact',seo});assert.equal(contact.title,'Contact override');assert.equal(contact.ogTitle,'Contact social');assert.equal(contact.canonical,origin+'/contact');assert.equal(contact.eligible,false)
  for(const robots of ['NOINDEX, FOLLOW','noindex, nofollow','unsupported directive'])assert.equal(resolve({path:'/contact',seo:[{slug:'/contact',active:true,robots}]}).eligible,false)
})
test('published products use catalogue fields, actual descriptions and safe images independent of stock',()=>{
  const data={path:'/product/baraan',products:[product]};let result=resolve(data)
  assert.equal(result.title,'Baraan | Royal Fusion');assert.equal(result.description,product.shortDescription);assert.equal(result.canonical,origin+'/product/baraan');assert.equal(result.ogImage,product.image);assert.equal(result.eligible,true)
  result=resolve({...data,products:[{...product,seoTitle:'Catalogue title',seoDescription:'Catalogue description'}]});assert.equal(result.title,'Catalogue title');assert.equal(result.description,'Catalogue description')
  result=resolve({...data,products:[{...product,shortDescription:'',image:'javascript:alert(1)',gallery:['https://user:secret@example.invalid/bad','https://res.cloudinary.com/fixture/image/upload/good.webp']}]})
  assert.equal(result.description,'Fresh fragrance notes for everyday wear.');assert(result.ogImage.endsWith('/good.webp'))
})
test('missing, unpublished, loading and unavailable products cannot inherit indexable or stale content',()=>{
  for(const row of [null,{...product,status:'Draft'},{...product,active:false},{...product,status:undefined}]){
    const result=resolve({path:'/product/baraan',products:row?[row]:[]});assert.equal(result.state,'missing');assert.equal(result.canonical,'');assert.equal(result.ogImage,'');assert.equal(result.eligible,false)
  }
  for(const state of ['loading','unavailable']){const result=resolve({path:'/product/baraan',products:[product],catalogState:state});assert.equal(result.state,state);assert.equal(result.canonical,'');assert.equal(result.description,'');assert.equal(result.ogImage,'')}
})
test('Discovery Packs use their public pack DTO, canonical slug and publication rather than purchasing switches',()=>{
  let result=resolve({path:'/discovery-packs/discovery-pack',pack:{state:'ready',data:pack}});assert.equal(result.eligible,true);assert.equal(result.ogType,'product');assert.equal(result.description,pack.shortDescription)
  result=resolve({path:'/discovery-packs/'+pack.id,pack:{state:'ready',data:pack}});assert.equal(result.canonical,origin+'/discovery-packs/discovery-pack');assert.equal(result.eligible,false)
  for(const state of ['loading','missing','unavailable']){result=resolve({path:'/discovery-packs/discovery-pack',pack:{state,data:pack}});assert.equal(result.state,state);assert.equal(result.ogImage,'');assert.equal(result.eligible,false)}
  result=resolve({path:'/discovery-packs/unrelated',pack:{state:'ready',data:pack}});assert.equal(result.state,'missing')
  assert.equal(resolve({path:'/discovery-packs',pack:{state:'ready'}}).eligible,true)
})
test('catalogue filters retain category/collection ownership but never become indexable landing pages',()=>{
  const data={path:'/shop',categories:[{slug:'woody',name:'Woody',seoTitle:'Woody owner',seoDescription:'Category owned'}],collections:[{slug:'originals',active:true,seoTitle:'Originals owner',seoDescription:'Collection owned'}]}
  for(const [search,title] of [['?category=woody','Woody owner'],['?collection=originals','Originals owner'],['?search=oud',staticMetadata['/shop'].title],['?sort=price',staticMetadata['/shop'].title]]){
    const result=resolve({...data,search});assert.equal(result.title,title);assert.equal(result.robots,'noindex,follow');assert.equal(result.canonical,origin+'/shop');assert.equal(result.eligible,false)
  }
  assert.equal(resolve({path:'/collections/originals'}).state,'missing')
  assert.equal(resolve({...data,search:'?utm_source=fixture'}).eligible,true)
})
test('utility/private/unknown routes and aliases are conservative; untrusted paths cannot create canonicals',()=>{
  for(const path of ['/cart','/checkout','/checkout/success','/wishlist','/admin','/admin/seo','/account','/auth/reset-password','/login','/reset-password','/unknown','//evil.invalid','/product/%2fattack','/shop/../admin']){
    const result=resolve({path,products:[product]});assert.equal(result.eligible,false,path);assert.equal(result.canonical,'',path);assert.match(result.robots,/noindex/,path);assert.equal(result.ogImage,'',path)
  }
  assert.equal(resolve({path:'/terms'}).canonical,origin+'/terms-and-conditions');assert.equal(resolve({path:'/about/'}).eligible,false)
  assert.equal(metadataImage('https://user:pass@example.com/image'), '');assert.equal(metadataImage('/assets/brand/logo.png'),origin+'/assets/brand/logo.png');assert.equal(metadataImage('/assets/../admin'),'')
})
test('four coordinated policy metadata copies remain protected and outside the six editable identities',()=>{
  for(const [path,metadata] of Object.entries(policyMetadata)){const result=resolve({path,seo:[{slug:path,active:true,seoTitle:'Unapproved rewrite',metaDescription:'Unapproved copy'}]});assert.equal(result.title,metadata.title);assert.equal(result.description,metadata.description);assert.equal(result.source,'policy-static-held')}
  assert(policyMetadata['/returns-refunds'].description.includes('at least 98%'));assert(policyMetadata['/shipping-policy'].description.includes('5,000 or more after discounts, excluding delivery charges'))
})
test('shared editorial boundary preserves native noIndex and rejects mismatched origins',()=>{
  const metadata={title:'Sanity article',description:'Editorial description',canonical:origin+'/blogs/journal',robots:'noindex,follow',ogTitle:'Sanity article',ogDescription:'Editorial description',ogImage:'https://cdn.sanity.io/images/6n1y88j4/production/fixture.webp'}
  const result=resolve({path:'/blogs/journal',editorial:{state:'ready',metadata}});assert.equal(result.title,'Sanity article');assert.equal(result.eligible,false);assert.equal(result.canonical,metadata.canonical)
  for(const canonical of ['http://localhost:5173/blogs/journal','https://evil.invalid/blogs/journal',origin+'/blogsevil',origin+'/blogs/other'])assert.equal(resolve({path:'/blogs/journal',editorial:{state:'ready',metadata:{...metadata,canonical}}}).state,'unavailable')
})
test('pack metadata DTO exposes only existing owned SEO fields without changing purchasing data',async()=>{
  const row={...pack,seo_title:'Owned pack SEO',seo_description:'Owned description',main_image_url:pack.image,gallery_urls:[],catalog_revision:1},definition={product_id:pack.id,mode:'configurable',definition_revision:1,definition_fingerprint:'fixture',minimum_units:2,manual_available:false}
  const client={rpc:async(name)=>{assert.equal(name,'catalog_sale_prices_009');return{data:{pricingAt:'2026-12-05T00:00:00Z',variants:[],packs:[{packId:pack.id,mode:'configurable'}]}}}}
  const service=new TesterCatalogService(client);service.read=async table=>table==='products'?[row]:table==='tester_packs'?[definition]:[]
  const [result]=await service.hydrate([row],true);assert.equal(result.seoTitle,'Owned pack SEO');assert.equal(result.seoDescription,'Owned description');assert.equal(result.manualAvailable,false);assert.equal(result.purchasable,false);assert.equal(result.catalogRevision,'1')
  const [admin]=await service.hydrate([row],false);assert.equal(Object.hasOwn(admin,'seoTitle'),false)
})
