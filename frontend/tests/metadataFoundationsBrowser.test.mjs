import assert from 'node:assert/strict'
import test from 'node:test'
import {pageFixture,origin} from './support/variantBrowserHarness.mjs'
import {productRow,variantRow} from './variantFixtures.mjs'
import {metadataCanonicalOrigin as canonical,staticMetadata} from '../../shared/metadataPolicy.js'

async function navigate(page,path){await page.evaluate(path=>{history.pushState({key:crypto.randomUUID(),idx:(history.state?.idx??0)+1},'',path);dispatchEvent(new PopStateEvent('popstate'))},path)}
async function metadata(page){return page.evaluate(()=>({title:document.title,description:document.querySelector('meta[name=description]')?.content??'',robots:document.querySelector('meta[name=robots]')?.content,
  canonical:document.querySelector('link[rel=canonical]')?.href??'',image:document.querySelector('meta[property="og:image"]')?.content??'',state:document.head.dataset.seoState,eligible:document.head.dataset.seoEligible}))}
async function ready(page,path){await page.waitForFunction(path=>document.head.dataset.seoState==='ready'&&document.querySelector('link[rel=canonical]')?.href===path,path)}
async function graph(page){return page.locator('#rf-route-structured-data').evaluate(node=>JSON.parse(node.textContent))}
const fixed={id:'44444444-4444-4444-8444-444444444444',packId:'44444444-4444-4444-8444-444444444444',commerceKind:'tester_pack',name:'Fixture Discovery Pack',slug:'fixture-discovery-pack',sku:'FIXTURE',
  image:'/assets/brand/logo.png',gallery:[],description:'Three individual fragrance testers.',shortDescription:'A curated tester set.',status:'Published',active:true,catalogRevision:'1',definitionRevision:'1',mode:'fixed',minimumUnits:null,maximumUnits:null,
  regularPrice:900,fixedRegularPrice:900,fixedSalePrice:null,salePrice:null,effectivePrice:900,saleActive:false,manualAvailable:false,available:false,availablePackCount:0,stockAvailable:false,orderingEnabled:false,purchasable:false,components:[],allowedVariants:[]}

test('client head follows all six route defaults and clears public metadata on utility/Admin navigation',async t=>{
  const {page}=await pageFixture(t,{products:[{...productRow,seo_title:'Catalogue Baraan',seo_description:'Owned description'}]})
  await page.goto(origin+'/about');await ready(page,canonical+'/about')
  for(const [path,defaults] of Object.entries(staticMetadata)){
    await navigate(page,path);await ready(page,canonical+path);assert.equal((await metadata(page)).title,defaults.title)
    assert.equal((await graph(page))['@graph'][0]['@type'],'Organization');assert.equal(await page.locator('#rf-route-structured-data').count(),1)
  }
  await navigate(page,'/product/baraan');await ready(page,canonical+'/product/baraan');assert.equal((await metadata(page)).title,'Catalogue Baraan')
  assert.equal((await graph(page))['@graph'].find(node=>node['@type']==='Product').name,'Baraan')
  await page.evaluate(()=>{for(const name of ['og:image','article:published_time']){const meta=document.createElement('meta');meta.setAttribute('property',name);meta.content='STALE_FIXTURE';document.head.appendChild(meta)}const link=document.createElement('link');link.rel='canonical';link.href='https://evil.invalid/stale';document.head.appendChild(link);document.head.appendChild(document.querySelector('#rf-route-structured-data').cloneNode(true))})
  await navigate(page,'/contact');await ready(page,canonical+'/contact');assert.equal(await page.locator('#rf-route-structured-data').count(),1)
  for(const path of ['/cart','/checkout','/wishlist','/admin/login','/unknown-route']){
    await navigate(page,path);await page.waitForFunction(()=>document.querySelector('meta[name=robots]')?.content.includes('noindex'))
    const state=await metadata(page);assert.equal(state.canonical,'');assert.equal(state.image,'');assert(!state.title.includes('Baraan'));assert.equal(await page.locator('meta[property="article:published_time"]').count(),0)
    assert.equal(await page.locator('script[data-rf-structured-data]').count(),0)
  }
})

test('out-of-stock publication, unavailable retained catalogue and query filtering have distinct metadata',async t=>{
  const {page,catalog}=await pageFixture(t,{products:[{...productRow,stock_quantity:0,seo_title:'Published Baraan'}],variants:[{...variantRow,stock_quantity:0}]})
  await page.goto(origin+'/product/baraan');await ready(page,canonical+'/product/baraan');assert.equal((await metadata(page)).eligible,'true')
  assert.equal((await graph(page))['@graph'].find(node=>node['@type']==='Product').offers,undefined)
  catalog.productError=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.waitForFunction(()=>document.head.dataset.seoState==='unavailable');let state=await metadata(page);assert.equal(state.image,'');assert.equal(state.canonical,'');assert.match(state.robots,/noindex/)
  assert.equal(await page.locator('#rf-route-structured-data').count(),0)
  catalog.productError=false;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await ready(page,canonical+'/product/baraan')
  await navigate(page,'/shop?search=oud&category=woody');await ready(page,canonical+'/shop');state=await metadata(page);assert.equal(state.eligible,'false');assert.equal(state.robots,'noindex,follow')
  assert.equal(await page.locator('#rf-route-structured-data').count(),0)
  await navigate(page,'/product/unknown-fragrance');await page.waitForFunction(()=>document.head.dataset.seoState==='missing');assert.equal((await metadata(page)).canonical,'')
})

test('Discovery Pack metadata uses the existing request, rejects stale results and distinguishes unavailable/missing',async t=>{
  const {page}=await pageFixture(t);const second={...fixed,id:'55555555-5555-4555-8555-555555555555',packId:'55555555-5555-4555-8555-555555555555',slug:'second-discovery-pack',name:'Second fixture pack'}
  let release,started;const pending=new Promise(resolve=>release=resolve),firstStarted=new Promise(resolve=>started=resolve),calls=[];t.after(()=>release())
  await page.route('**/api/v2/public/tester-packs**',async route=>{
    const path=new URL(route.request().url()).pathname;calls.push(path)
    if(path.endsWith(fixed.id)){started();await pending;return route.fulfill({json:{data:fixed}}).catch(()=>{})}
    if(path.endsWith(second.id))return route.fulfill({json:{data:second}})
    return route.fulfill({json:{data:{items:[fixed,second],total:2,totalPages:1}}})
  })
  await page.goto(origin+'/discovery-packs/'+fixed.slug)
  await firstStarted
  await page.waitForFunction(()=>document.head.dataset.seoState==='loading');assert.equal((await metadata(page)).image,'')
  await navigate(page,'/discovery-packs/'+second.slug);await ready(page,canonical+'/discovery-packs/'+second.slug);assert.equal((await metadata(page)).title,'Second fixture pack | Royal Fusion')
  const packGraph=await graph(page);assert.equal(packGraph['@graph'].find(node=>node['@type']==='Product').name,second.name)
  assert.equal(packGraph['@graph'].find(node=>node['@type']==='Product').offers,undefined)
  const lateResponse=page.waitForResponse(response=>new URL(response.url()).pathname.endsWith(fixed.id));release();await lateResponse
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  assert.equal((await metadata(page)).title,'Second fixture pack | Royal Fusion')
  // The existing page request effect runs twice in this development StrictMode
  // harness. Publishing its result must not introduce any additional fetch.
  assert.equal(calls.filter(path=>path.endsWith(second.id)).length,2)
  await navigate(page,'/discovery-packs/'+second.id);await page.waitForFunction(()=>document.head.dataset.seoState==='ready'&&document.head.dataset.seoEligible==='false');await ready(page,canonical+'/discovery-packs/'+second.slug)
  assert.equal(await page.locator('#rf-route-structured-data').count(),0)
  await page.route('**/api/v2/public/tester-packs**',route=>route.fulfill({status:503,json:{error:{code:'UNAVAILABLE'}}}))
  await navigate(page,'/discovery-packs/service-unavailable');await page.waitForFunction(()=>document.head.dataset.seoState==='unavailable');assert.equal((await metadata(page)).canonical,'')
  await page.route('**/api/v2/public/tester-packs**',route=>route.fulfill({json:{data:{items:[],total:0,totalPages:0}}}))
  await navigate(page,'/discovery-packs/missing-pack');await page.waitForFunction(()=>document.head.dataset.seoState==='missing');assert.equal((await metadata(page)).image,'')
})

test('direct Admin load cannot inherit public initial canonical/social data',async t=>{
  const {page}=await pageFixture(t)
  await page.goto(origin+'/admin/login');await page.waitForFunction(()=>document.head.dataset.seoSource==='private')
  const head=await metadata(page);assert.equal(head.robots,'noindex,nofollow');assert.equal(head.canonical,'');assert.equal(head.image,'');assert.equal(head.eligible,'false')
  assert.equal(await page.locator('#rf-route-structured-data').count(),0)
})
