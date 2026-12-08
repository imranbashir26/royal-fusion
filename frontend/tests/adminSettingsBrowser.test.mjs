import assert from 'node:assert/strict'
import test, { before, after } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { projectionKeys, contentContext, applyContentPatch, settingProjection } from '../../shared/storeSettings.js'
const require=createRequire(import.meta.url)
let playwright
try{playwright=require('playwright')}catch{playwright=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
let server,browser,origin
const artifacts=process.env.RF_SETTINGS_ARTIFACT_DIR??fs.mkdtempSync(path.join(os.tmpdir(),'rf-settings-workspace-'))
fs.mkdirSync(artifacts,{recursive:true})
const widths=[320,375,640,768,1024,1280,1440]
const tabs=['General & Branding','Contact & Social Media','Header & Footer','Homepage Content','Shipping & Delivery','Payment Methods']
const clone=v=>structuredClone(v)
function fixture(){
 const rows=[{key:'contact',active:true,value:{businessAddress:'Shop #544, Saddar Bazar, Attock Cantt, Pakistan',phone:'+92 3278647667',whatsapp:'+92 3278647667',email:'billing@royal-fusion.com'}},{key:'commerce',active:true,value:{announcementEnabled:false}},{key:'shipping',active:true,value:{defaultShippingFee:200,freeShippingAbove:5000}}]
 const context=contentContext(rows)
 return {settings:{...context.settings,contactReceiverEmail:'read-only@example.invalid'},homepage:{},shipping:{defaultShippingFee:200,freeShippingAbove:5000},payments:[{name:'Cash on Delivery',active:true},{name:'Bank Transfer',active:true}],revision:{site:'a'.repeat(64),public:Object.fromEntries(projectionKeys.map(k=>[k,rows.some(r=>r.key===k)?'b'.repeat(64):null]))},validationContext:context,writeAccess:{enabled:true,code:'RELEASE_014_READY'}}
}
before(async()=>{
 server=await createServer({root:fileURLToPath(new URL('..',import.meta.url)),configFile:false,envDir:false,logLevel:'silent',plugins:[react(),tailwindcss(),{
  name:'isolated-settings-workspace',configureServer(vite){vite.middlewares.use(async(req,res,next)=>{if(!req.url?.startsWith('/__settings/')&&req.url?.split('?')[0]!=='/admin/settings')return next();res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml(req.url,'<div id="root"></div><script type="module" src="/@id/settings-workspace-harness.tsx"></script>'))})},
  resolveId(id){if(id==='settings-workspace-harness.tsx')return id},load(id){if(id!=='settings-workspace-harness.tsx')return;return `
   import React from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter,Routes,Route} from 'react-router-dom';import {installSettingsNavigationGuard} from '/src/admin/useSettingsNavigationGuard.ts';installSettingsNavigationGuard();
   import '/src/index.css';import {AdminAuthProvider} from '/src/admin/AdminAuthProvider.tsx';import {AdminLayout} from '/src/admin/AdminLayout.tsx';import {AdminSettingsPage} from '/src/admin/AdminSettingsPage.tsx';
   import {StorefrontPreviewProvider} from '/src/storefront/StorefrontProvider.tsx';import {fallbackStorefrontData} from '/src/services/storefrontService.ts';
   createRoot(document.getElementById('root')).render(<BrowserRouter><StorefrontPreviewProvider settings={fallbackStorefrontData.settings} homepage={fallbackStorefrontData.homepage}><AdminAuthProvider><Routes><Route element={<AdminLayout/>}><Route path="/admin/settings" element={<AdminSettingsPage/>}/><Route path="/admin/collections" element={<h1>Other module fixture</h1>}/></Route></Routes></AdminAuthProvider></StorefrontPreviewProvider></BrowserRouter>);
  `}
 }],define:{'import.meta.env.PROD':'true','import.meta.env.VITE_API_URL':JSON.stringify('/api'),'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(''),'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY':JSON.stringify(''),'import.meta.env.VITE_SANITY_PROJECT_ID':JSON.stringify(''),'import.meta.env.VITE_SANITY_DATASET':JSON.stringify('')},server:{host:'127.0.0.1',port:0,hmr:false}})
 await server.listen();origin=`http://127.0.0.1:${server.httpServer.address().port}`
 browser=await playwright.chromium.launch({headless:true,channel:process.env.RF_BROWSER_CHANNEL||'chromium'})
 console.log('Settings workspace artifacts: '+artifacts)
},{timeout:120000})
after(async()=>{await browser?.close();await server?.close()})
async function setup(t,{fonts=true}={}){
 const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'})
 t.after(()=>context.close())
 const model={saved:fixture(),writes:[],reads:0,conflict:false,sequence:10,unexpected:[],errors:[],fonts}
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(['fonts.googleapis.com','fonts.gstatic.com'].includes(url.hostname))return model.fonts&&req.method()==='GET'?route.continue():route.abort()
  if(url.origin!==origin){model.unexpected.push(url.origin);return route.abort()}
  if(!url.pathname.startsWith('/api/'))return route.continue()
  if(url.pathname==='/api/v1/auth/session')return route.fulfill({json:{data:{authenticated:true,csrfToken:'fixture-csrf',identity:{id:'fixture-owner',email:'owner@example.invalid'},administrator:{userId:'fixture-owner',name:'Owner fixture',role:'Owner',roleKey:'admin',permissions:['*']}}}})
  if(url.pathname==='/api/v1/admin/settings/shipping-configuration')return route.fulfill({json:{data:{methods:[{code:'standard-pakistan',name:'Standard delivery - Pakistan',active:true,fee:200,freeShippingThreshold:5000,displayOrder:0}],rateCount:0}}})
  if(url.pathname==='/api/v1/admin/settings'&&req.method()==='GET'){model.reads++;return route.fulfill({json:{data:model.saved}})}
  if(url.pathname.startsWith('/api/v1/admin/settings/')&&req.method()==='PUT'){
   const section=url.pathname.split('/').at(-1),body=req.postDataJSON();model.writes.push({section,...clone(body)})
   assert.deepEqual(body.expectedRevision,model.saved.revision)
   if(model.conflict)return route.fulfill({status:409,json:{error:{code:'SETTINGS_REVISION_CONFLICT',message:'Settings changed. Explicitly reload before continuing.'}}})
   const revision=clone(model.saved.revision);revision.site=(++model.sequence).toString(16).padStart(64,'0')
   const touched=section==='homepage'?['homepage']:section==='payments'?['payments']:Object.keys(body.patch).map(k=>settingProjection[k][0]);for(const key of touched)revision.public[key]=revision.site
   const validationContext=section==='payments'?model.saved.validationContext:applyContentPatch(model.saved.validationContext,section,body.patch)
   if(section==='payments')model.saved.payments=clone(body.patch);else Object.assign(model.saved[section],body.patch)
   model.saved.revision=revision;model.saved.validationContext=validationContext
   return route.fulfill({json:{data:{contractVersion:14,section,revision,validationContext,changed:true,updatedAt:'2026-12-05T00:00:00Z',requestId:'fixture-request',auditId:'11111111-1111-4111-8111-111111111111'}}})
  }
  model.unexpected.push(url.pathname);return route.abort()
 })
 const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>model.errors.push(e.message))
 await page.goto(origin+'/admin/settings',{waitUntil:'domcontentloaded'})
 await page.getByRole('heading',{name:'Store Settings',exact:true}).waitFor()
 await page.getByText('Guarded settings adapter ready',{exact:true}).waitFor()
 t.after(()=>{assert.deepEqual(model.unexpected,[]);assert.deepEqual(model.errors,[])})
 return {page,model,context}
}
async function select(page,name){await page.getByRole('tab',{name,exact:true}).click()}
async function qualified(page){
 await page.getByText('Layout qualified at all seven widths',{exact:true}).waitFor({timeout:45000})
 for(const frame of page.frames().filter(f=>f.url()==='about:srcdoc'))await frame.evaluate(async()=>{await Promise.all([...document.images].map(image=>image.decode().catch(()=>{})))})
}
const input=(page,name)=>page.locator(`[role="tabpanel"]:visible [name="${name}"]`)

test('six tabs, actual-font layouts at seven widths, approved contacts, defaults and screenshots', {timeout:240000},async t=>{
 const {page,model}=await setup(t)
 assert.equal(await page.getByRole('tab').count(),6)
 for(let i=0;i<tabs.length;i++){
  await select(page,tabs[i]);if([1,2,3].includes(i))await qualified(page)
  if(i===1)assert.equal(await input(page,'businessAddress').inputValue(),fixture().settings.businessAddress)
  if(i===2){const footerCopy=await input(page,'footerDescription').inputValue();await page.frameLocator('.settings-preview-canvas iframe').getByText(footerCopy,{exact:true}).waitFor()}
  if(i===3){
   assert.equal(await input(page,'heroHeading').inputValue(),'Leave a Lasting\nImpression.');assert.equal(Object.keys(model.saved.homepage).length,0)
   const geometry=[]
   for(const frame of page.frames().filter(f=>f.url()==='about:srcdoc'))geometry.push(await frame.evaluate(()=>({width:innerWidth,fonts:[...document.fonts].filter(f=>f.status==='loaded').map(f=>({family:f.family,weight:f.weight})),heroContent:document.querySelector('.hero-content')?.getBoundingClientRect().toJSON(),bottle:document.querySelector('.hero-bottle img')?{complete:document.querySelector('.hero-bottle img').complete,naturalWidth:document.querySelector('.hero-bottle img').naturalWidth,rect:document.querySelector('.hero-bottle img').getBoundingClientRect().toJSON(),anchor:getComputedStyle(document.querySelector('.hero-product-anchor')).left}:null})))
   fs.writeFileSync(path.join(artifacts,'rendered-geometry.json'),JSON.stringify(geometry,null,2))
  }
  if(i===4){assert.equal(await page.getByText('PKR 200',{exact:true}).count(),1);assert.equal(await page.getByText('PKR 5,000',{exact:true}).count(),1)}
  if(i===5){assert.equal(await page.getByRole('switch',{name:'Cash on Delivery (COD)'}).getAttribute('aria-checked'),'true');assert.equal(await page.getByRole('switch',{name:'Bank Transfer',exact:true}).getAttribute('aria-checked'),'true');assert.equal(await page.locator('textarea:visible').count(),0)}
  await page.screenshot({path:path.join(artifacts,`tab-${i+1}-desktop.png`),fullPage:true})
 }
 await select(page,'Homepage Content');await qualified(page)
 await page.frameLocator('.settings-preview-canvas iframe').getByRole('link',{name:'Shop Collection',exact:true}).click()
 assert.equal(new URL(page.url()).pathname,'/admin/settings','Preview links must not navigate the Admin editor')
 for(const width of widths){
  await page.setViewportSize({width,height:900});await page.getByRole('combobox',{name:'Preview width'}).selectOption(String(width));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`Admin overflow at ${width}`)
  await page.screenshot({path:path.join(artifacts,`homepage-${width}.png`),fullPage:true})
 }
 assert.equal(model.writes.length,0)
})

test('independent tab saves, structured payments, focus retention and explicit discard', {timeout:240000},async t=>{
 const {page,model,context}=await setup(t)
 await select(page,'Contact & Social Media');await qualified(page);await input(page,'phoneNumber').fill('+92 3278647668')
 await select(page,'Header & Footer');await qualified(page);await input(page,'footerDescription').fill('Distinctive fragrances for considered moments.')
 await select(page,'Homepage Content');await qualified(page);await input(page,'heroSubtitle').fill('Distinctive fragrances for every occasion.');await qualified(page)
 const companion=await context.newPage();await companion.goto('about:blank')
 await page.bringToFront();await page.evaluate(()=>window.scrollTo(0,350));const scroll=await page.evaluate(()=>scrollY)
 for(let n=0;n<3;n++){await companion.bringToFront();await page.bringToFront();assert.equal(await input(page,'heroSubtitle').inputValue(),'Distinctive fragrances for every occasion.');assert.equal(await page.evaluate(()=>scrollY),scroll)}
 await page.getByRole('button',{name:'Save tab changes',exact:true}).click();await page.getByRole('status').filter({hasText:'Saved: homepage.'}).waitFor()
 assert.equal(model.writes.length,1);assert.deepEqual(model.writes[0].patch,{heroSubtitle:'Distinctive fragrances for every occasion.'})
 const firstRevision=clone(model.saved.revision)
 await select(page,'Contact & Social Media');await qualified(page);assert.equal(await input(page,'phoneNumber').inputValue(),'+92 3278647668')
 await page.getByRole('button',{name:'Save tab changes',exact:true}).click();await page.getByRole('status').filter({hasText:'Saved: settings.'}).waitFor()
 assert.deepEqual(model.writes[1].expectedRevision,firstRevision);assert.deepEqual(model.writes[1].patch,{phoneNumber:'+92 3278647668'})
 await select(page,'Header & Footer');await qualified(page);assert.equal(await input(page,'footerDescription').inputValue(),'Distinctive fragrances for considered moments.')
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Discard tab changes',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Save tab changes',exact:true}).isDisabled(),true)
 await select(page,'Payment Methods');await page.getByRole('switch',{name:'Cash on Delivery (COD)'}).click();await page.getByRole('button',{name:'Save tab changes',exact:true}).click()
 await page.getByRole('status').filter({hasText:'Saved: payments.'}).waitFor();assert.equal(model.writes.at(-1).section,'payments');assert.deepEqual(model.writes.at(-1).patch,[{name:'Cash on Delivery',active:false},{name:'Bank Transfer',active:true}])
 assert.equal(model.reads,1)
})

test('cancelled browser history navigation and explicit reload preserve drafts until confirmed', {timeout:120000},async t=>{
 const {page,model}=await setup(t)
 await page.getByRole('link',{name:'Curated Collections',exact:true}).click();await page.getByRole('heading',{name:'Other module fixture'}).waitFor()
 await page.goBack();await page.getByRole('heading',{name:'Store Settings',exact:true}).waitFor()
 await select(page,'Header & Footer');await qualified(page);await input(page,'footerDescription').fill('Retain my pending footer draft.')
 const forwardPrompt=page.waitForEvent('dialog').then(d=>d.dismiss());await page.evaluate(()=>history.forward());await forwardPrompt
 await page.waitForFunction(()=>location.pathname==='/admin/settings'&&history.state?.idx===0)
 assert.equal(await input(page,'footerDescription').inputValue(),'Retain my pending footer draft.')
 const reads=model.reads
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'Reload settings',exact:true}).click()
 assert.equal(model.reads,reads);assert.equal(await input(page,'footerDescription').inputValue(),'Retain my pending footer draft.')
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Reload settings',exact:true}).click()
 await page.getByText('No pending changes',{exact:true}).waitFor();assert.equal(model.writes.length,0)
 await page.getByRole('link',{name:'Curated Collections',exact:true}).click();await page.getByRole('heading',{name:'Other module fixture'}).waitFor()
 await page.getByRole('link',{name:'Store Settings',exact:true}).click();await page.getByRole('heading',{name:'Store Settings',exact:true}).waitFor()
 await select(page,'Header & Footer');await qualified(page);await input(page,'footerDescription').fill('Retain this draft when Back is cancelled.')
 const index=await page.evaluate(()=>history.state.idx)
 const backPrompt=page.waitForEvent('dialog').then(d=>d.dismiss());await page.evaluate(()=>history.back());await backPrompt
 await page.waitForFunction(expected=>location.pathname==='/admin/settings'&&history.state?.idx===expected,index)
 assert.equal(await input(page,'footerDescription').inputValue(),'Retain this draft when Back is cancelled.')
})

test('wide glyphs, unbroken words, CTA combinations and stale saves fail safely', {timeout:240000},async t=>{
 const {page,model}=await setup(t)
 await select(page,'Homepage Content');await qualified(page)
 for(const text of ['W'.repeat(35),'Unbrokenfragranceheadingwithoutspaces']){
  await input(page,'heroHeading').fill(text)
  await page.getByText('Save blocked: preview needs attention',{exact:true}).waitFor({timeout:45000})
  assert.equal(await page.getByRole('button',{name:'Save tab changes',exact:true}).isDisabled(),true)
 }
 await input(page,'heroHeading').fill('Leave a Lasting\nImpression.');await input(page,'primaryCtaText').fill('W'.repeat(20));await input(page,'secondaryCtaText').fill('W'.repeat(20))
 await page.getByText('Save blocked: preview needs attention',{exact:true}).waitFor({timeout:45000});assert.equal(await page.getByRole('button',{name:'Save tab changes',exact:true}).isDisabled(),true);assert.equal(model.writes.length,0)
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Discard tab changes',exact:true}).click();await qualified(page)
 await input(page,'heroSubtitle').fill('Retain this draft after a stale revision.');await qualified(page);model.conflict=true
 await page.getByRole('button',{name:'Save tab changes',exact:true}).click();await page.getByRole('alert').filter({hasText:'Settings changed.'}).waitFor()
 assert.equal(await input(page,'heroSubtitle').inputValue(),'Retain this draft after a stale revision.');assert.equal(model.writes.length,1)
 page.once('dialog',d=>d.dismiss());await page.getByRole('link',{name:'Curated Collections',exact:true}).click();assert(page.url().includes('/admin/settings'))
 assert.equal(model.reads,1)
})

test('unavailable storefront fonts block writes while retaining the draft', {timeout:90000},async t=>{
 const {page,model}=await setup(t,{fonts:false});await select(page,'Homepage Content');await input(page,'heroSubtitle').fill('A retained draft while fonts are unavailable.')
 await page.getByText('Save blocked: preview needs attention',{exact:true}).waitFor({timeout:45000})
 assert.equal(await page.getByRole('button',{name:'Save tab changes',exact:true}).isDisabled(),true);assert.equal(model.writes.length,0)
 assert.equal(await input(page,'heroSubtitle').inputValue(),'A retained draft while fonts are unavailable.')
 const revision=clone(model.saved.revision),reads=model.reads
 model.fonts=true;await page.getByRole('button',{name:'Retry preview checks',exact:true}).click();await qualified(page)
 assert.equal(await input(page,'heroSubtitle').inputValue(),'A retained draft while fonts are unavailable.')
 assert.deepEqual(model.saved.revision,revision);assert.equal(model.reads,reads);assert.equal(model.writes.length,0)
})
