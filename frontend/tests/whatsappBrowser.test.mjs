import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pageFixture,origin } from './support/variantBrowserHarness.mjs'
import { productId,variantId } from './variantFixtures.mjs'
const lineId=JSON.stringify([productId,variantId])
const cart=()=>({version:2,state:{items:[{lineId,productId,variantId,identity:'canonical',size:'50 ml',quantity:1}],selectedLineIds:[lineId]}})
const consentName=/Send me an order confirmation on WhatsApp/
test('checkout has no consent checkbox; explicit false survives reload and identical lost-response retry', {timeout:90000},async t=>{
  const checkout={mode:'network'}, {page,orders}=await pageFixture(t,{legacy:cart(),checkout})
  await page.goto(origin+'/checkout')
  await page.getByRole('heading',{name:'Contact Details',exact:true}).waitFor()
  const consent=page.getByRole('checkbox',{name:consentName})
  assert.equal(await consent.count(),0)
  assert.equal(await page.getByText('WhatsApp confirmations are currently unavailable. Your order will not request a WhatsApp confirmation.',{exact:true}).count(),0)
  for(const width of [320,375,768,1440]){
    await page.setViewportSize({width,height:900})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  }
  for(const [label,value] of [['Full Name','Fictional Customer'],['Email','fixture@example.invalid'],['Phone Number','+1 202 555 0100'],['Complete Address','Fictional Address'],['City','Lahore'],['Province / Region','Punjab']])await (label === 'Province / Region' ? page.getByLabel(label,{exact:true}).selectOption(value) : page.getByLabel(label,{exact:true}).fill(value))
  await page.waitForFunction(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Place Order')?.disabled===false)
  await page.getByRole('button',{name:'Place Order',exact:true}).click()
  await page.getByRole('heading',{name:'Saved checkout attempt'}).waitFor()
  await page.getByRole('alert').waitFor();assert.equal(orders.length,1);assert.equal(orders[0].whatsappConsent,false)
  await page.reload();await page.getByText(/WhatsApp order confirmation: Not requested/).waitFor()
  assert.equal(await page.getByRole('checkbox',{name:consentName}).count(),0)
  await page.getByRole('button',{name:'Retry saved attempt'}).click();await page.getByRole('alert').waitFor()
  assert.equal(orders.length,2);assert.deepEqual(orders[1],orders[0])
  const stored=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('royal-fusion-checkout-intent-v1')))
  assert.equal(stored.intent.request.whatsappConsent,false)
})
const ownerSession=permissions=>({authenticated:true,csrfToken:'fixture-csrf',identity:{id:'71000000-0000-4000-8000-000000000001',email:'owner@example.invalid',emailVerified:true},administrator:{userId:'71000000-0000-4000-8000-000000000001',name:'Fixture Owner',role:'Owner',roleKey:'admin',permissions}})
test('actual Owner Admin controls, private QR, real fixture pagination, keyboard and responsive containment', {timeout:90000},async t=>{
  const {page}=await pageFixture(t,{admin:{session:ownerSession(['*'])}})
  let state='disconnected',enabled=false,revision=0;const actions=[]
  let releasePageTwo
  const pageTwoGate=new Promise(resolve=>{releasePageTwo=resolve})
  t.after(()=>releasePageTwo())
  const messages=Array.from({length:25},(_,i)=>({id:`80000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,order_id:null,kind:'test',state:i===0?'failed':i===1?'uncertain':'sent',attempt_count:1,revision:'1',created_at:'2026-12-19T00:00:00Z',sent_at:null,delivered_at:null,failure_code:i===0?'PRE_SEND_FAILURE':null,retry_eligible:i===0,next_attempt_at:'2026-01-01T00:00:00Z'}))
  await page.route('**/api/v1/admin/whatsapp/**',async route=>{
    const url=new URL(route.request().url())
    if(url.pathname.endsWith('/status'))return route.fulfill({json:{data:{state,number:state==='connected'?'12025550100':null,reconnects:0}}})
    if(url.pathname.endsWith('/history')){
      const pageNum=Number(url.searchParams.get('page')||1),counts={};for(const m of messages)counts[m.state]=(counts[m.state]||0)+1
      if(pageNum===2)await pageTwoGate
      return route.fulfill({json:{data:{page:pageNum,pageSize:20,total:messages.length,counts,messages:messages.slice((pageNum-1)*20,pageNum*20),control:{enabled,revision:String(revision)}}}})
    }
    const body=route.request().postDataJSON();actions.push(body)
    assert.equal(route.request().headers()['x-rf-csrf'],'fixture-csrf')
    if(body.action==='gateway'){
      if(body.operation==='connect')state='pairing'
      if(body.operation==='disconnect')state='disconnected'
      if(body.operation==='qr')return route.fulfill({json:{data:{image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2ioAAAAASUVORK5CYII=',expiresAt:Date.now()+45000}}})
    }
    if(body.action==='toggle'){enabled=body.enabled;revision++}
    if(body.action==='retry'){messages[0].state='pending';messages[0].retry_eligible=false}
    return route.fulfill({json:{data:{ok:true}}})
  })
  await page.goto(origin+'/admin/whatsapp');await page.getByText('Status: disconnected',{exact:true}).waitFor()
  assert.equal(await page.getByRole('img',{name:/pairing QR/}).count(),0)
  const connect=page.getByRole('button',{name:'Connect / reconnect'});await connect.focus();await page.keyboard.press('Enter')
  await page.getByText('Status: pairing',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Show private QR'}).click();await page.getByRole('img',{name:/pairing QR/}).waitFor()
  assert.equal(await page.evaluate(()=>sessionStorage.length>0),true)
  assert(!(await page.evaluate(()=>JSON.stringify({...localStorage,...sessionStorage}))).includes('data:image/png'))
  await page.getByRole('button',{name:'Hide QR'}).click();assert.equal(await page.getByRole('img',{name:/pairing QR/}).count(),0)
  await page.getByRole('button',{name:'Enable confirmations',exact:true}).click();await page.getByRole('button',{name:'Pause confirmations',exact:true}).waitFor()
  await page.getByRole('button',{name:'Pause confirmations',exact:true}).click();await page.getByRole('button',{name:'Enable confirmations',exact:true}).waitFor()
  await page.getByRole('button',{name:'Retry before-send failure'}).click();await page.getByRole('cell',{name:'pending',exact:true}).waitFor()
  const isSecondPage=url=>url.pathname.endsWith('/history')&&url.searchParams.get('page')==='2'
  const secondRequest=page.waitForRequest(request=>isSecondPage(new URL(request.url())))
  const secondResponse=page.waitForResponse(response=>isSecondPage(new URL(response.url())))
  await page.getByRole('button',{name:'Next',exact:true}).click();await page.getByText('Page 2 of 2',{exact:true}).waitFor()
  try {
    const request=await secondRequest
    assert.equal(request.method(),'GET');assert.deepEqual([...new URL(request.url()).searchParams],[['page','2']])
    // The requested-page label precedes the response. Hold it to reproduce the
    // original race: these are still the first page's 20 rows, not page two.
    assert.equal(await page.locator('.wa-table tbody tr').count(),20)
  } finally { releasePageTwo() }
  const response=await secondResponse;assert.equal(response.status(),200)
  const {data:secondHistory}=await response.json()
  assert.equal(secondHistory.page,2);assert.equal(secondHistory.pageSize,20);assert.equal(secondHistory.total,25)
  assert.deepEqual(secondHistory.messages.map(message=>message.id),messages.slice(20).map(message=>message.id))
  // Synchronize with rendered history, rather than the optimistic page label.
  await page.waitForFunction(()=>document.querySelectorAll('.wa-table tbody tr').length===5)
  assert.equal(await page.locator('.wa-table tbody tr').count(),5)
  await page.getByRole('button',{name:'Previous',exact:true}).click();await page.getByText('Page 1 of 2',{exact:true}).waitFor()
  await page.waitForFunction(()=>document.querySelectorAll('.wa-table tbody tr').length===20)
  assert.equal(await page.locator('.wa-table tbody tr').count(),20)
  state='connected';await page.getByRole('button',{name:'Refresh status'}).click();await page.getByText('Connected number: +12025550100',{exact:true}).waitFor()
  await page.getByRole('button',{name:'Queue fixed test to connected number'}).click();await page.getByText(/Test queued for the connected number/).waitFor()
  assert.equal(actions.filter(a=>a.action==='test').length,1);assert.equal(Object.hasOwn(actions.find(a=>a.action==='test'),'recipient'),false)
  for(const width of [320,375,768,1440]){
    await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    const table=page.getByRole('region',{name:'Scrollable WhatsApp message history'});await table.focus();assert.equal(await table.evaluate(el=>document.activeElement===el),true)
    await page.keyboard.press('Tab');assert.equal(await page.getByRole('button',{name:'Next',exact:true}).evaluate(el=>document.activeElement===el),true)
    if(process.env.RF_WHATSAPP_EVIDENCE_DIR && [320,1440].includes(width))await page.screenshot({path:process.env.RF_WHATSAPP_EVIDENCE_DIR+`/admin-${width}.png`,fullPage:true})
  }
  await page.getByRole('button',{name:'Disconnect',exact:true}).click();await page.getByText('Status: disconnected',{exact:true}).waitFor()
})
test('non-Owner direct Admin page has no session or dispatch controls', {timeout:90000},async t=>{
  const {page}=await pageFixture(t,{admin:{session:ownerSession(['orders.read'])}})
  let reads=0;await page.route('**/api/v1/admin/whatsapp/**',route=>{reads++;return route.abort()})
  await page.goto(origin+'/admin/whatsapp');await page.getByText('Owner access required.',{exact:true}).waitFor()
  assert.equal(reads,0);assert.equal(await page.getByRole('button',{name:'Connect / reconnect'}).count(),0)
})
