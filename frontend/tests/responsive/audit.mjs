import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {startHarness,fixtureContext,engines} from './harness.mjs'
export const widths=[320,360,375,390,414,430,480,768,820,1024,1280,1366,1440,1920,2560]
const requested=(process.env.RF_AUDIT_WIDTHS??widths.join(',')).split(',').map(Number)
const engine=process.env.RF_AUDIT_ENGINE??'chromium'
const phase=process.env.RF_AUDIT_PHASE??'after'
const artifacts=process.env.RF_RESPONSIVE_ARTIFACTS??path.join(process.env.LOCALAPPDATA,'RoyalFusion/runtime/responsive-branding-20261210')
fs.mkdirSync(path.join(artifacts,phase),{recursive:true})
const routes=[['home','/'],['shop','/shop'],['best-sellers','/shop?best=true'],['filtered-shop','/shop?category=attars&sort=Price%20Low%20to%20High&q=Amber'],['perfume','/product/baraan'],['attar','/product/attar-fixture'],['tester','/product/tester-fixture'],['collections','/collections'],['discovery-packs','/discovery-packs'],['fixed-pack','/discovery-packs/signature-trio-discovery-set'],['configurable-pack','/discovery-packs/bespoke-discovery-set'],['build-your-own','/discovery-packs/build-your-own-discovery-pack'],['attars','/attars'],['journal','/blogs'],['article','/blogs/latest-article'],['about-faq','/about#faqs'],['contact','/contact'],['wishlist','/wishlist'],['cart','/cart'],['checkout','/checkout'],['checkout-success','/checkout/success'],['privacy','/privacy-policy'],['terms','/terms-and-conditions'],['shipping','/shipping-policy'],['returns','/returns-refunds'],['terms-alias','/terms'],['terms-service-alias','/terms-of-service'],['returns-alias','/return-policy'],['packs-alias','/tester-packs'],['pack-alias','/tester-packs/signature-trio-discovery-set'],['not-found','/not-a-real-page'],['admin-login','/admin/login'],...['dashboard','reports','products','categories','collections','tester-packs','fragrance-finder','orders','orders/90000000-0000-4000-8000-000000000001','customers','coupons','banners','blogs','testimonials','reviews','contact-messages','settings','seo','editable-pages','users'].map(x=>['admin-'+x.replaceAll('/','-'),'/admin/'+x])]
const selected=process.env.RF_AUDIT_ROUTES?routes.filter(([name])=>process.env.RF_AUDIT_ROUTES.split(',').includes(name)):routes
const resultFile=path.join(artifacts,`${phase}-${engine}-matrix.json`)
const results=process.env.RF_AUDIT_RESUME==='true'&&fs.existsSync(resultFile)?JSON.parse(fs.readFileSync(resultFile)):{phase,engine,widths:requested,routes:[],engines:{},mutations:[],errors:[]}
const server=await startHarness();let browser
import {measure,settle} from './geometry.mjs'

try{
 browser=await engines[engine].launch({headless:true,channel:engine==='chromium'?'chromium':undefined,timeout:30000});results.engines[engine]={available:true,version:browser.version()}
 for(const [name,route] of selected){
  const fixture=await fixtureContext(browser,server.origin,{admin:name.startsWith('admin-')&&name!=='admin-login',cart:['cart','checkout'].includes(name),wishlist:name==='wishlist'})
  const page=fixture.page,entry={name,route,checks:[]}
  try{
   await page.setViewportSize({width:requested[0],height:900});await page.goto(server.origin+route,{waitUntil:'domcontentloaded',timeout:30000});await page.locator('main h1,main h2').first().waitFor({timeout:30000});await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(350)
   for(const width of requested){
    for(const height of (process.env.RF_AUDIT_LANDSCAPE==='true'&&width<=1024?[900,320]:[900])){
     await page.setViewportSize({width,height});await settle(page);const check=await measure(page);entry.checks.push(check)
     if([320,768,1440].includes(width)&&height===900)await page.screenshot({path:path.join(artifacts,phase,`${engine}-${name}-${width}.png`),fullPage:false,animations:'disabled'})
    }
   }
   entry.text=(await page.locator('main').first().innerText().catch(()=>page.locator('body').innerText())).slice(0,400)
  }catch(e){entry.failure=e.message}
  entry.errors=fixture.errors;entry.unknown=fixture.unknown;results.mutations.push(...fixture.writes);results.routes=results.routes.filter(r=>r.name!==entry.name);results.routes.push(entry)
  await fixture.context.close()
  fs.writeFileSync(path.join(artifacts,`${phase}-${engine}-matrix.json`),JSON.stringify(results,null,2))
  console.log(name,entry.failure?'FAIL':`${entry.checks.length} layouts`,entry.errors.length?'runtime errors':'',entry.unknown.length?'unmapped fixture':'',entry.checks.some(c=>c.documentWidth>c.width+1||c.outside.length||c.clippedControls.length||c.widgetOverlaps?.length)?'geometry findings':'')
 }
 assert.deepEqual(results.routes.flatMap(r=>r.checks.filter(c=>c.documentWidth>c.width+1||c.outside.length||c.clippedControls.length)),[],'No uncontained page content or controls');
 assert.equal(results.mutations.length,0,'Responsive checks never write records')
 assert.deepEqual(results.routes.flatMap(r=>r.unknown),[],'Every requested API has a fixture');
 assert.equal(results.routes.some(r=>r.failure||r.errors.length),false,'All route fixtures must render')
}finally{await browser?.close();await server.close()}
