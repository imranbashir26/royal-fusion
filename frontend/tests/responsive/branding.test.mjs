import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {preview} from 'vite'
import {fileURLToPath} from 'node:url'
import {startHarness,fixtureContext,engines} from './harness.mjs'
import {measure,settle} from './geometry.mjs'
const publicFile=name=>fs.readFileSync(new URL('../../public/'+name,import.meta.url))
test('original Royal Fusion source and official Meta artwork are unchanged',()=>{
 const hash=p=>createHash('sha256').update(fs.readFileSync(new URL(p,import.meta.url))).digest('hex')
 assert.equal(hash('../../src/assets/brand/logo.png'),'8b246c1df2578844a356df3bf838ab791f8cc5238a9d0ac4c86d9e2d5591cbb9')
 assert.equal(hash('../../src/assets/icons/whatsapp-official.svg'),'f7b1311db718533e671645f57cd94b92f0e006e61d7e6581a80675fc5a478fc4')
})
test('PNG, Apple, embedded SVG and multi-resolution ICO use valid brand assets',()=>{
 const png=(b,size)=>{assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16),size);assert.equal(b.readUInt32BE(20),size)}
 png(publicFile('favicon-16.png'),16);png(publicFile('favicon-32.png'),32);png(publicFile('apple-touch-icon.png'),180)
 const svg=publicFile('favicon.svg').toString();assert(!svg.includes('<path'));png(Buffer.from(svg.match(/base64,([^" ]+)/)[1],'base64'),256)
 const ico=publicFile('favicon.ico');assert.equal(ico.readUInt16LE(2),1);assert.equal(ico.readUInt16LE(4),3)
 for(let i=0;i<3;i++){const at=6+i*16,size=[16,32,48][i];assert.equal(ico[at],size);assert.equal(ico[at+1],size);const offset=ico.readUInt32LE(at+12),length=ico.readUInt32LE(at+8);assert(offset+length<=ico.length);png(ico.subarray(offset,offset+length),size)}
})
test('HTML has one consistent icon set and a keyboard/safe-area viewport',()=>{
 const html=fs.readFileSync(new URL('../../index.html',import.meta.url),'utf8')
 for(const name of ['favicon.svg','favicon-16.png','favicon-32.png','favicon.ico','apple-touch-icon.png'])assert.equal(html.split(`href="/${name}"`).length,2)
 assert(!html.includes('vite.svg'));assert(html.includes('viewport-fit=cover'));assert(html.includes('interactive-widget=resizes-content'))
})
let server,production
before(async()=>{server=await startHarness()})
after(async()=>{await production?.httpServer.close();await server?.close()})
async function ready(page,path='/'){await page.goto(server.origin+path,{waitUntil:'domcontentloaded'});await page.locator('main h1,main h2').first().waitFor({timeout:30000})}
async function keyboardContained(page,dialog){
 const handles=dialog.locator('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')
 const first=handles.first(),last=handles.last()
 await first.focus();await page.keyboard.press('Shift+Tab');assert(await last.evaluate(e=>e===document.activeElement))
 await page.keyboard.press('Tab');assert(await first.evaluate(e=>e===document.activeElement))
}
for(const engine of ['chromium','firefox','webkit']){
 test(`${engine}: official WhatsApp link, touch area, quick-action clearance and dialog suppression`,{timeout:90000},async()=>{
  const browser=await engines[engine].launch({headless:true,channel:engine==='chromium'?'chromium':undefined})
  const f=await fixtureContext(browser,server.origin,{viewport:{width:390,height:844},hasTouch:true})
  try{
   await ready(f.page);const link=f.page.getByRole('link',{name:'Chat on WhatsApp',exact:true});await link.waitFor()
   const href=new URL(await link.getAttribute('href'));assert.equal(href.hostname,'wa.me');assert.equal(href.pathname,'/923278647667');assert.equal(href.searchParams.get('text'),'Assalamualaikum Royal Fusion, I want to explore your perfumes.')
   const button=await link.boundingBox(),bar=await f.page.getByRole('navigation',{name:'Mobile quick actions'}).boundingBox();assert(button.width>=44&&button.height>=44);assert(button.y+button.height<bar.y)
   await f.page.getByRole('button',{name:'Account',exact:true}).click();await f.page.getByRole('dialog',{name:'Customer account'}).waitFor();assert.equal(await link.isVisible(),false)
   await f.page.getByRole('button',{name:'Close account panel'}).click();await f.page.getByRole('dialog',{name:'Customer account'}).waitFor({state:'hidden'})
   await ready(f.page,'/cart');assert.equal(await f.page.locator('a[aria-label="Chat on WhatsApp"]').count(),0)
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.writes,[])
  }finally{await browser.close()}
 })
 test(`${engine}: search and populated cart trap focus, restore it, close with Escape and preserve scrolling`,{timeout:90000},async()=>{
  const browser=await engines[engine].launch({headless:true,channel:engine==='chromium'?'chromium':undefined}),f=await fixtureContext(browser,server.origin,{cart:true,viewport:{width:375,height:667}})
  try{
   await ready(f.page)
   for(const [trigger,label] of [['Search','Search fragrances'],['Cart','Cart drawer']]){
    await f.page.getByRole('button',{name:trigger,exact:true}).first().click();const dialog=f.page.getByRole('dialog',{name:label,exact:true});await dialog.waitFor();await keyboardContained(f.page,dialog)
    assert.equal(await f.page.evaluate(()=>document.body.style.overflow),'hidden')
    await f.page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await f.page.waitForFunction(()=>document.body.style.overflow==='');assert.equal(await f.page.evaluate(()=>document.body.style.overflow),'');assert.equal(await f.page.evaluate(()=>document.activeElement.getAttribute('aria-label')),trigger)
   }
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.writes,[])
  }finally{await browser.close()}
 })
 test(`${engine}: hidden Admin navigation is unfocusable; drawers release their locks at desktop breakpoints`,{timeout:90000},async()=>{
  const browser=await engines[engine].launch({headless:true,channel:engine==='chromium'?'chromium':undefined}),f=await fixtureContext(browser,server.origin,{admin:true,viewport:{width:320,height:700}})
  try{
   await ready(f.page,'/admin/dashboard');await f.page.keyboard.press('Tab')
   assert.equal(await f.page.evaluate(()=>document.querySelector('aside[aria-label="Admin sidebar"]').contains(document.activeElement)),false)
   await f.page.getByRole('button',{name:'Open admin menu'}).click();const dialog=f.page.getByRole('dialog',{name:'Admin sidebar'});await dialog.waitFor();await keyboardContained(f.page,dialog)
   await f.page.setViewportSize({width:1280,height:800});await dialog.waitFor({state:'hidden'});await f.page.waitForFunction(()=>document.body.style.overflow==='');assert.equal(await f.page.evaluate(()=>document.body.style.overflow),'')
   await ready(f.page);await f.page.setViewportSize({width:320,height:700});await f.page.getByRole('button',{name:'Open menu'}).click();await f.page.getByRole('dialog',{name:'Mobile menu'}).waitFor()
   await f.page.setViewportSize({width:1280,height:800});await f.page.getByRole('dialog',{name:'Mobile menu'}).waitFor({state:'hidden'});await f.page.waitForFunction(()=>document.body.style.overflow==='');assert.equal(await f.page.evaluate(()=>document.body.style.overflow),'')
   await ready(f.page,'/shop');await f.page.setViewportSize({width:320,height:700});await f.page.getByRole('button',{name:'Filters',exact:true}).click();await f.page.getByRole('dialog',{name:'Filters',exact:true}).waitFor()
   await f.page.setViewportSize({width:1024,height:800});await f.page.getByRole('dialog',{name:'Filters',exact:true}).waitFor({state:'hidden'});await f.page.waitForFunction(()=>document.body.style.overflow==='');assert.equal(await f.page.evaluate(()=>document.body.style.overflow),'')
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.writes,[])
  }finally{await browser.close()}
 })
 test(`${engine}: favicon assets load and decode from development and the production build`,{timeout:90000},async()=>{
  if(!production){production=await preview({root:fileURLToPath(new URL('../..',import.meta.url)),configFile:false,envDir:false,logLevel:'error',preview:{host:'127.0.0.1',port:0}})}
  const browser=await engines[engine].launch({headless:true,channel:engine==='chromium'?'chromium':undefined})
  try{
   for(const origin of [server.origin,`http://127.0.0.1:${production.httpServer.address().port}`]){
    // Exercise real static delivery: interception disrupted favicon.ico in this fixture.
    const context=await browser.newContext({serviceWorkers:'block'});const f={context,page:await context.newPage()};await f.page.goto(origin,{waitUntil:'domcontentloaded'})
    const result=await f.page.evaluate(async()=>{const links=[...document.querySelectorAll('link[rel*="icon"]')];return Promise.all(links.map(async l=>{try{const r=await fetch(l.href);const image=new Image();image.src=l.href;await image.decode();return {href:l.href,status:r.status,type:r.headers.get('content-type'),width:image.naturalWidth,height:image.naturalHeight}}catch(e){return {href:l.href,error:e.message}}}))})
    assert.equal(result.length,5);assert(result.every(r=>r.status===200&&r.type.startsWith('image/')&&r.width>0&&r.height>0),JSON.stringify(result));await f.context.close()
   }
  }finally{await browser.close()}
 })
}
for(const engine of ['chromium','firefox','webkit']){
 test(`${engine}: pack purchase bar, navigation, contact widget and footer clearance at all requested widths`,{timeout:90000},async()=>{
  const browser=await engines[engine].launch({headless:true,channel:engine==='chromium'?'chromium':undefined}),f=await fixtureContext(browser,server.origin)
  try{
   await ready(f.page,'/discovery-packs/build-your-own-discovery-pack')
   await f.page.getByRole('heading',{name:'Build Your Own Discovery Pack',exact:true}).waitFor()
   for(const width of [320,360,375,390,414,430,480,768,820,1024,1280,1366,1440,1920,2560])for(const height of width<=1024?[900,320]:[900]){
    await f.page.setViewportSize({width,height});await settle(f.page)
    const geometry=await measure(f.page);assert.deepEqual(geometry.widgetOverlaps,[]);assert.deepEqual(geometry.clippedControls,[]);assert(geometry.documentWidth<=width+1)
    const bar=f.page.locator('.pack-mobile-checkout');assert.equal(await bar.isVisible(),width<1024&&height>480)
    const rect=await bar.boundingBox(),padding=await f.page.locator('[data-storefront-layout]').evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom))
    const expected=(width<768?80:0)+(width<1024&&height>480?rect.height:0)
    assert(Math.abs(padding-expected)<1,'Only the visible controls reserve bottom spacing')
   }
   const controls=await f.page.getByRole('button',{name:'Currently Unavailable',exact:true}).all();assert(controls.length>0);for(const control of controls)assert(await control.isDisabled())
   await f.page.getByRole('link',{name:'Back to All Discovery Packs',exact:true}).click();await f.page.getByRole('heading',{name:'Discovery Tester Packs',exact:true}).waitFor()
   assert.equal(await f.page.locator('[data-storefront-layout]').evaluate(e=>e.style.getPropertyValue('--pack-checkout-height')),'')
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.writes,[])
  }finally{await browser.close()}
 })
 test(`${engine}: Shop search/sort, desktop dropdowns and responsive footer remain usable`,{timeout:90000},async()=>{
  const browser=await engines[engine].launch({headless:true,channel:engine==='chromium'?'chromium':undefined}),f=await fixtureContext(browser,server.origin)
  try{
   await ready(f.page,'/shop');await f.page.locator('main').getByRole('heading',{name:'Baraan',exact:true}).waitFor()
   const search=f.page.getByPlaceholder('Search perfumes, attars, oud, floral...')
   await search.fill('No matching fixture fragrance')
   await f.page.locator('main').getByRole('heading',{name:'Baraan',exact:true}).waitFor({state:'hidden'})
   await search.fill('Baraan')
   await f.page.waitForURL(url=>url.searchParams.get('q')==='Baraan')
   await f.page.locator('main').getByRole('heading',{name:'Baraan',exact:true}).waitFor()
   await settle(f.page)
   await f.page.getByRole('combobox',{name:'Sort products'}).selectOption('Price Low to High')
   await f.page.waitForURL(url=>url.searchParams.get('sort')==='Price Low to High')
   assert.equal(new URL(f.page.url()).searchParams.get('q'),'Baraan');assert.equal(new URL(f.page.url()).searchParams.get('sort'),'Price Low to High')
   await f.page.locator('main').getByRole('heading',{name:'Baraan',exact:true}).waitFor()
   for(const width of [1280,1440,2560]){
    await f.page.setViewportSize({width,height:900});await settle(f.page)
    const shop=f.page.getByRole('navigation',{name:'Primary navigation'}).getByRole('button',{name:'Shop',exact:true})
    await shop.hover();await f.page.waitForFunction(()=>document.querySelector('nav[aria-label="Primary navigation"] button[aria-expanded="true"]'))
    const g=await measure(f.page);assert.deepEqual(g.clippedControls,[]);assert.deepEqual(g.outside,[])
    await f.page.keyboard.press('Escape');await f.page.waitForFunction(()=>!document.querySelector('nav[aria-label="Primary navigation"] button[aria-expanded="true"]'))
   }
   await ready(f.page)
   for(const width of [320,768,1440,2560]){
    await f.page.setViewportSize({width,height:900});await settle(f.page);await f.page.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'}));await settle(f.page)
    const footer=await f.page.locator('footer').boundingBox();assert(footer.x>=-1&&footer.x+footer.width<=width+1)
    await f.page.waitForFunction(()=>getComputedStyle(document.querySelector('.floating-whatsapp')).visibility==='hidden')
    assert.equal(await f.page.getByRole('link',{name:'Chat on WhatsApp',exact:true}).isVisible(),false,'Footer copy and contact links remain unobstructed')
    if(width<768){const nav=await f.page.getByRole('navigation',{name:'Mobile quick actions'}).boundingBox();assert(footer.y+footer.height<nav.y)}
    await f.page.screenshot({path:`${process.env.LOCALAPPDATA}/RoyalFusion/runtime/responsive-branding-20261210/after/${engine}-footer-${width}.png`})
   }
   assert.deepEqual(f.errors,[]);assert.deepEqual(f.writes,[])
  }finally{await browser.close()}
 })
}
