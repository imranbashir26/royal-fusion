import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {startHarness,fixtureContext,engines} from './harness.mjs'
import {measure,settle} from './geometry.mjs'
const widths=(process.env.RF_AUDIT_WIDTHS??'320,360,375,390,414,430,480,768,820,1024,1280,1366,1440,1920,2560').split(',').map(Number)
const phase=process.env.RF_AUDIT_PHASE??'after',artifacts=process.env.RF_RESPONSIVE_ARTIFACTS??path.join(process.env.LOCALAPPDATA,'RoyalFusion/runtime/responsive-branding-20261210')
fs.mkdirSync(path.join(artifacts,phase),{recursive:true})
const resultPath=path.join(artifacts,phase+'-'+(process.env.RF_AUDIT_ENGINE??'chromium')+'-overlays.json')
const results=process.env.RF_AUDIT_RESUME==='true'&&fs.existsSync(resultPath)?JSON.parse(fs.readFileSync(resultPath)).filter(r=>r.name!=='configurable-pack-selected'):[],server=await startHarness(),browser=await engines[process.env.RF_AUDIT_ENGINE??'chromium'].launch({headless:true,channel:(process.env.RF_AUDIT_ENGINE??'chromium')==='chromium'?'chromium':undefined})
async function inspect(page,name){
 if(results.some(r=>r.name===name&&r.checks.length===widths.reduce((n,w)=>n+(w<=1024?2:1),0))){await page.setViewportSize({width:1024,height:900});await settle(page);console.log(name,'retained earlier passing evidence');return}
 const prior=results.findIndex(r=>r.name===name);if(prior>=0)results.splice(prior,1);const entry={name,checks:[]};results.push(entry)
 for(const width of widths){for(const height of width<=1024?[900,320]:[900]){
  await page.setViewportSize({width,height});await settle(page)
  const check=await measure(page);assert.equal(check.documentWidth<=width+1,true,name+' page width');assert.deepEqual(check.outside,[],name+' content containment');assert.deepEqual(check.clippedControls,[],name+' controls within viewport');assert.deepEqual(check.widgetOverlaps,[],name+' floating controls do not overlap')
  check.dialogs=await page.locator('[role="dialog"]').evaluateAll(nodes=>nodes.map(e=>({name:e.getAttribute('aria-label')||e.getAttribute('aria-labelledby'),height:Math.round(e.getBoundingClientRect().height),width:Math.round(e.getBoundingClientRect().width),scrollHeight:e.scrollHeight,clientHeight:e.clientHeight})))
  check.whatsapp=await page.locator('a[aria-label="Chat on WhatsApp"]').isVisible()
  entry.checks.push(check)
  if([320,768,1440].includes(width)&&height===900)await page.screenshot({path:path.join(artifacts,phase,`${process.env.RF_AUDIT_ENGINE??'chromium'}-${name}-${width}.png`)})
 }}
 fs.writeFileSync(path.join(artifacts,`${phase}-${process.env.RF_AUDIT_ENGINE??'chromium'}-overlays.json`),JSON.stringify(results,null,2))
 await page.setViewportSize({width:1024,height:900});await settle(page)
 console.log(name,entry.checks.some(c=>c.outside.length||c.clippedControls.length||c.documentWidth>c.width+1)?'geometry findings':'fits')
}
try{
 const f=await fixtureContext(browser,server.origin)
 await f.page.goto(server.origin,{waitUntil:'domcontentloaded',timeout:30000})
 await f.page.locator('main h1,main h2').first().waitFor({timeout:30000});await f.page.setViewportSize({width:320,height:900})
 await f.page.getByRole('button',{name:'Search',exact:true}).first().click();await f.page.getByPlaceholder('Search perfumes, attars, notes...').waitFor();await inspect(f.page,'search-overlay');await f.page.getByRole('button',{name:'Close search'}).click()
 await f.page.getByRole('button',{name:'Account',exact:true}).click();await f.page.getByRole('dialog',{name:'Customer account'}).waitFor();await inspect(f.page,'sign-in');await f.page.getByRole('button',{name:'Sign Up',exact:true}).click();await inspect(f.page,'registration');await f.page.getByRole('button',{name:'Close account panel'}).click()
 await f.page.getByRole('button',{name:'Cart',exact:true}).first().click();await inspect(f.page,'cart-drawer');await f.page.getByRole('button',{name:'Close cart'}).click()
 await f.page.locator('main h1,main h2').first().waitFor({timeout:30000});await f.page.setViewportSize({width:320,height:900});await f.page.getByRole('button',{name:'Open menu'}).click();await inspect(f.page,'mobile-menu');await f.context.close()
 const c=await fixtureContext(browser,server.origin,{customerSignedIn:true})
 await c.page.goto(server.origin,{waitUntil:'domcontentloaded',timeout:30000});await c.page.locator('main h1,main h2').first().waitFor({timeout:30000});await c.page.getByRole('button',{name:'Account',exact:true}).click();await c.page.getByRole('dialog',{name:'Customer account'}).waitFor();await inspect(c.page,'customer-profile');await c.page.getByRole('button',{name:'My Orders',exact:true}).click();await c.page.getByText('RF-ADMIN-FIXTURE',{exact:true}).waitFor();await inspect(c.page,'my-orders');await c.page.getByRole('button',{name:/View Receipt & Items/i}).first().click();await inspect(c.page,'customer-order-receipt');await c.context.close()
 const editors=[['products','Add Product'],['categories','Add Category'],['collections','Add Collection'],['tester-packs','Create Pack'],['coupons','Add Coupon'],['banners','Add Campaign']]
 for(const [route,button] of editors){
  const a=await fixtureContext(browser,server.origin,{admin:true});const page=a.page
  await page.goto(server.origin+'/admin/'+route,{waitUntil:'domcontentloaded',timeout:30000});await page.locator('main h1,main h2').first().waitFor({timeout:30000});await page.getByRole('button',{name:button,exact:true}).click();await page.waitForTimeout(300)
  const tabs=page.getByRole('dialog').getByRole('tab');const labels=await tabs.allTextContents()
  if(!labels.length)await inspect(page,'editor-'+route)
  for(let i=0;i<labels.length;i++){await tabs.nth(i).click();await inspect(page,`editor-${route}-tab-${i+1}`)}
  assert.deepEqual(a.errors,[]);assert.deepEqual(a.writes,[]);assert.deepEqual(a.unknown,[]);await a.context.close()
 }
 // Existing populated editors and read-only detail dialogs, without any saves.
 for(const resource of ['collections','tester-packs','reviews','contact-messages','customers','testimonials','fragrance-finder','settings','seo']){
  const a=await fixtureContext(browser,server.origin,{admin:true}),page=a.page
  await page.goto(server.origin+'/admin/'+resource,{waitUntil:'domcontentloaded',timeout:30000})
  await page.locator('main h1,main h2').first().waitFor({timeout:30000})
  if(resource==='settings'||resource==='seo'){
   const tabs=page.getByRole('tab');await tabs.first().waitFor()
   for(let i=0;i<await tabs.count();i++){await tabs.nth(i).click();await inspect(page,`${resource}-workspace-tab-${i+1}`)}
  }else if(resource==='tester-packs'){
   for(let i=0;i<2;i++){
    await page.getByRole('button',{name:'Edit',exact:true}).nth(i).click()
    await page.getByRole('form',{name:'Tester pack editor'}).waitFor()
    await inspect(page,`existing-tester-pack-${i===0?'fixed':'configurable'}`)
    await page.getByRole('button',{name:'Cancel',exact:true}).click()
   }
  }else{
   const trigger=resource==='collections'?page.getByRole('button',{name:'Edit',exact:true}).first():resource==='reviews'?page.getByRole('button',{name:'View review by Fixture Reviewer 1',exact:true}):resource==='contact-messages'?page.getByRole('button',{name:'View message from Fixture Customer',exact:true}):resource==='testimonials'?page.getByRole('button',{name:'Preview review by Fixture Reviewer 1',exact:true}):resource==='fragrance-finder'?page.getByRole('button',{name:'Change Assignment',exact:true}).first():page.getByRole('button',{name:'View customer Fixture Customer',exact:true})
   await trigger.click();if(resource==='customers'){await page.getByRole('region',{name:'Customer details'}).waitFor();await inspect(page,'existing-customers-details');assert.deepEqual(a.errors,[]);assert.deepEqual(a.writes,[]);await a.context.close();continue}await page.getByRole('dialog').waitFor()
   const tabs=page.getByRole('dialog').getByRole('tab')
   if(await tabs.count())for(let i=0;i<await tabs.count();i++){await tabs.nth(i).click();await inspect(page,`existing-${resource}-tab-${i+1}`)}
   else await inspect(page,`existing-${resource}-details`)
  }
  assert.deepEqual(a.errors,[]);assert.deepEqual(a.writes,[]);assert.deepEqual(a.unknown,[]);await a.context.close()
 }
 const shop=await fixtureContext(browser,server.origin)
 await shop.page.setViewportSize({width:320,height:900});await shop.page.goto(server.origin+'/shop',{waitUntil:'domcontentloaded'})
 await shop.page.getByRole('button',{name:'Filters',exact:true}).click();await shop.page.getByRole('dialog',{name:'Filters',exact:true}).waitFor();await inspect(shop.page,'shop-filter-drawer');await shop.context.close()
 const pack=await fixtureContext(browser,server.origin)
 await pack.page.goto(server.origin+'/discovery-packs/bespoke-discovery-set',{waitUntil:'domcontentloaded'})
 for(let i=0;i<3;i++)await pack.page.getByRole('button',{name:`Increase Royal Oud 5 ml quantity in pack, currently ${i}`,exact:true}).click()
 await inspect(pack.page,'configurable-pack-selected');assert.deepEqual(pack.writes,[]);await pack.context.close()
 const cart=await fixtureContext(browser,server.origin,{cart:true})
 await cart.page.goto(server.origin+'/cart',{waitUntil:'domcontentloaded'});await cart.page.getByRole('heading',{name:'Royal Cart',exact:true}).waitFor()
 await cart.page.getByRole('button',{name:'Cart',exact:true}).first().click();await cart.page.getByRole('dialog',{name:'Cart drawer',exact:true}).waitFor();await inspect(cart.page,'populated-cart-drawer');assert.deepEqual(cart.writes,[]);await cart.context.close()
 const home=await fixtureContext(browser,server.origin)
 await home.page.goto(server.origin,{waitUntil:'domcontentloaded'})
 const finder=home.page.getByRole('group',{name:'Fragrance scent preferences'})
 await finder.waitFor()
 for(const label of ['Fresh','Sweet','Woody','Oud','Spicy','Floral']){await finder.getByRole('button',{name:label,exact:true}).click();await inspect(home.page,`fragrance-finder-${label.toLowerCase()}`)}
 assert.deepEqual(home.writes,[]);await home.context.close()
 const long=await fixtureContext(browser,server.origin,{admin:true,longTable:true})
 await long.page.goto(server.origin+'/admin/products',{waitUntil:'domcontentloaded'});await long.page.locator('main tbody tr').first().waitFor()
 await inspect(long.page,'products-long-table')
 await long.page.setViewportSize({width:1440,height:900});await settle(long.page)
 await long.page.evaluate(()=>scrollTo(0,800));await settle(long.page)
 const header=await long.page.locator('main thead th').first().boundingBox()
 const adminHeader=await long.page.locator('.rf-admin__content>header').boundingBox()
 assert(header&&adminHeader&&header.y>=adminHeader.height-1&&header.y<=adminHeader.height+2,'Desktop product headings stick below the Admin header')
 await long.page.screenshot({path:path.join(artifacts,phase,`${process.env.RF_AUDIT_ENGINE??'chromium'}-products-sticky-header-1440.png`)})
 assert.deepEqual(long.errors,[]);assert.deepEqual(long.writes,[]);await long.context.close()
}finally{await browser.close();await server.close();fs.writeFileSync(path.join(artifacts,`${phase}-${process.env.RF_AUDIT_ENGINE??'chromium'}-overlays.json`),JSON.stringify(results,null,2))}
