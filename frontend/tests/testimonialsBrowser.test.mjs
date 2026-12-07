import assert from 'node:assert/strict'
import test from 'node:test'
import { pageFixture, origin } from './support/variantBrowserHarness.mjs'

const productId='eebd4733-cb2a-450d-a599-0884701f24cb'
const rows=()=>Array.from({length:13},(_,i)=>({
  id:`90000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,productId,product:'Fixture perfume',productImage:'',
  productStatus:'Published',productActive:true,name:`Fixture Customer ${i+1}`,city:'Karachi',rating:i%5+1,
  text:`Original fixture feedback ${i+1}. <img src=x onerror=alert(1)> is literal customer text.`,
  status:i===12?'Rejected':'Approved',featured:i===12||i%2===1,eligible:i!==12,displayed:i!==12&&i%2===1,
  eligibilityReason:i===12?'Review is not Approved.':null,createdAt:'2026-12-01T10:00:00Z',updatedAt:'2026-12-03T00:00:00.123456Z',
}))
const summary=items=>({eligible:items.filter(r=>r.eligible).length,featured:items.filter(r=>r.featured).length,notFeatured:items.filter(r=>r.eligible&&!r.featured).length,displayed:items.filter(r=>r.eligible&&r.featured).length})
async function adminFixture(t,{empty=false,clock=false,permissions=['homepage.manage']}={}){
  const admin={paths:[],session:{authenticated:true,csrfToken:'fixture-csrf',identity:{id:'fixture-curator',email:'curator@example.invalid'},administrator:{userId:'fixture-curator',name:'Fixture curator',role:'Admin',roleKey:'admin',permissions}}}
  const {page}=await pageFixture(t,{admin});if(clock)await page.clock.install()
  const state={rows:empty?[]:rows(),calls:[],writes:[],fail:false,deny:false,gate:null};t.after(()=>state.release?.())
  state.hold=()=>{state.gate=new Promise(resolve=>{state.release=()=>{resolve();state.gate=null}})}
  await page.route('**/api/v1/admin/testimonials**',async route=>{
    const request=route.request(),url=new URL(request.url());state.calls.push({path:url.pathname,query:url.search,method:request.method()})
    if(state.gate)await state.gate
    if(state.deny)return route.fulfill({status:403,json:{error:{code:'PERMISSION_DENIED',message:'Permission denied.'}}})
    if(state.fail)return route.fulfill({status:503,json:{error:{message:'Testimonials are temporarily unavailable.'}}})
    const reply=data=>route.fulfill({json:{data}})
    if(url.pathname.endsWith('/products'))return reply({items:[{id:productId,name:'Fixture perfume'}],total:1,page:1,pageSize:10})
    if(url.pathname.endsWith('/testimonials')){
      const q=url.searchParams;let items=state.rows.filter(r=>(r.eligible||r.featured)&&(!q.get('search')||`${r.name} ${r.product} ${r.text}`.toLowerCase().includes(q.get('search').toLowerCase()))&&(!q.get('rating')||r.rating===Number(q.get('rating')))&&(!q.get('productId')||r.productId===q.get('productId'))&&(q.get('featured')==='all'||r.featured===(q.get('featured')==='featured')))
      const pageNumber=Number(q.get('page')),pageSize=Number(q.get('pageSize'))
      return reply({items:items.slice((pageNumber-1)*pageSize,pageNumber*pageSize),total:items.length,page:pageNumber,pageSize,summary:summary(state.rows)})
    }
    const row=state.rows.find(r=>url.pathname.endsWith(r.id));if(!row)return route.fulfill({status:404,json:{error:{message:'Not found'}}})
    if(request.method()==='GET')return reply(row)
    const body=request.postDataJSON();state.writes.push(body)
    if(body.expectedUpdatedAt!==row.updatedAt)return route.fulfill({status:409,json:{error:{code:'REVIEW_CHANGED',message:'This review changed. Refresh it before changing its featured selection.'}}})
    row.featured=body.featured;row.displayed=row.eligible&&row.featured;row.updatedAt='2026-12-03T00:01:00.123456Z'
    return reply(row)
  })
  await page.goto(`${origin}/admin/testimonials`)
  if(permissions.includes('homepage.manage'))await page.getByRole('heading',{name:'Testimonials',exact:true,level:1}).waitFor()
  return{page,state}
}

test('curation dashboard, original preview and feature/unfeature preserve original feedback and separate selection from display',async t=>{
  const {page,state}=await adminFixture(t);await page.getByRole('table').waitFor()
  assert.deepEqual(await page.locator('.testimonial-summary strong').allTextContents(),['12','7','6','6'])
  await page.getByRole('button',{name:'Preview review by Fixture Customer 1',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Testimonial preview'});await dialog.waitFor()
  assert.equal(await dialog.locator('input,textarea').count(),0)
  assert.equal(await dialog.locator('blockquote img').count(),0)
  const original=structuredClone(state.rows[0]);page.once('dialog',d=>d.accept())
  await dialog.getByRole('button',{name:'Feature',exact:true}).click()
  await dialog.getByRole('button',{name:'Unfeature',exact:true}).waitFor()
  assert.deepEqual(state.writes[0],{featured:true,expectedUpdatedAt:original.updatedAt})
  for(const key of ['text','name','rating','status','productId'])assert.equal(state.rows[0][key],original[key])
  await dialog.getByRole('button',{name:'Close preview',exact:true}).click()
  await page.getByRole('combobox',{name:'Featured selection',exact:true}).selectOption('featured')
  await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length===8)
  page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Unfeature review by Fixture Customer 13',exact:true}).click()
  await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length===7)
  assert.equal(state.rows[12].status,'Rejected');assert.equal(state.rows[12].featured,false)
  await page.getByRole('button',{name:'Reset Filters',exact:true}).click()
  await page.getByRole('searchbox',{name:'Search customer, product or review',exact:true}).fill('Customer 12')
  await page.getByRole('button',{name:'Search',exact:true}).click()
  await page.waitForFunction(()=>document.querySelectorAll('tbody tr').length===1)
})

test('empty dashboard, permission denial and responsive layouts remain accurate',async t=>{
  const {page}=await adminFixture(t);await page.getByRole('table').waitFor()
  for(const width of [1440,1024,768,390]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)}
  const empty=await adminFixture(t,{empty:true});await empty.page.getByText('No eligible reviews yet',{exact:true}).waitFor()
  assert.deepEqual(await empty.page.locator('.testimonial-summary strong').allTextContents(),['0','0','0','0'])
  const denied=await adminFixture(t,{permissions:['reviews.manage']});await denied.page.getByRole('alert').waitFor();assert.equal(denied.state.calls.length,0)
})

test('curation conflict keeps original feedback intact, restores controls and preserves conflict feedback after refresh',async t=>{
  const {page,state}=await adminFixture(t);await page.getByRole('table').waitFor()
  await page.getByRole('button',{name:'Preview review by Fixture Customer 1',exact:true}).click()
  const dialog=page.getByRole('dialog',{name:'Testimonial preview'});await dialog.waitFor()
  const original=state.rows[0].text;state.rows[0].updatedAt='2026-12-03T00:03:00.123456Z'
  page.once('dialog',d=>d.accept());await dialog.getByRole('button',{name:'Feature',exact:true}).click()
  await page.getByText('This review changed. The list has been refreshed; preview its current state before trying again.',{exact:true}).waitFor()
  await page.waitForFunction(()=>!document.querySelector('.review-refresh')?.textContent.includes('Updating'))
  assert.equal(await page.getByRole('dialog').count(),0)
  assert.equal(await page.getByRole('button',{name:'Feature review by Fixture Customer 1',exact:true}).isEnabled(),true)
  assert.equal(state.rows[0].featured,false);assert.equal(state.rows[0].text,original)
  await page.getByRole('button',{name:'Preview review by Fixture Customer 1',exact:true}).click()
  await dialog.waitFor();state.fail=true;page.once('dialog',d=>d.accept())
  await dialog.getByRole('button',{name:'Feature',exact:true}).click()
  await dialog.getByRole('alert').waitFor()
  assert.equal(await dialog.getByRole('button',{name:'Feature',exact:true}).isEnabled(),true)
  assert.equal(state.rows[0].featured,false)
  state.fail=false
})

test('three focus refreshes retain data, counts, filters, scroll, preview and unsubmitted search; permission loss clears data',async t=>{
  const {page,state}=await adminFixture(t,{clock:true});await page.setViewportSize({width:1440,height:900});await page.getByRole('table').waitFor()
  await page.getByRole('searchbox',{name:'Search customer, product or review',exact:true}).fill('Unsubmitted text')
  await page.evaluate(()=>window.scrollTo(0,350));const scroll=await page.evaluate(()=>scrollY)
  for(let i=0;i<3;i++){
    await page.clock.runFor(16000);state.hold();const before=state.calls.length
    await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))})
    await page.waitForFunction(()=>document.querySelector('.review-refresh')?.textContent.includes('Updating'))
    assert.equal(state.calls.length,before+1);assert.equal(await page.locator('tbody tr').count(),13)
    assert.deepEqual(await page.locator('.testimonial-summary strong').allTextContents(),['12','7','6','6'])
    assert.equal(await page.getByRole('searchbox',{name:'Search customer, product or review',exact:true}).inputValue(),'Unsubmitted text')
    assert.equal(await page.evaluate(()=>scrollY),scroll);assert.equal(await page.getByText('Loading testimonials…',{exact:true}).count(),0)
    state.release();await page.waitForFunction(()=>!document.querySelector('.review-refresh')?.textContent.includes('Updating'))
  }
  await page.getByRole('button',{name:'Preview review by Fixture Customer 1',exact:true}).click();await page.getByRole('dialog').waitFor()
  await page.clock.runFor(16000);await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.waitForFunction(()=>!document.querySelector('.review-refresh')?.textContent.includes('Updating'))
  assert.equal(await page.getByRole('dialog').count(),1)
  await page.getByRole('button',{name:'Close preview',exact:true}).click();state.deny=true
  await page.clock.runFor(16000);await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.waitForFunction(()=>!document.querySelector('.testimonial-summary'))
})

const publicRow={id:'fixture-public-review',name:'Fixture Reviewer',city:'Karachi',rating:4,text:'Original isolated testimonial feedback.',createdAt:'2026-12-01T10:00:00Z',product:'Fixture perfume',productSlug:'fixture-perfume',productImage:'',imageCover:false}
async function publicFixture(t,{empty=false}={}){
  const {page,catalog}=await pageFixture(t);await page.clock.install()
  const state={items:empty?[]:[publicRow],fail:false,calls:0,hold:null};t.after(()=>state.release?.())
  await page.route('**/api/v1/public/testimonials',async route=>{
    state.calls++;if(state.hold)await state.hold
    if(state.fail)return route.fulfill({status:503,json:{error:{message:'Unavailable'}}}).catch(()=>{})
    return route.fulfill({json:{data:state.items}}).catch(()=>{})
  })
  await page.goto(`${origin}/`);return{page,state,catalog}
}

test('homepage has no empty section; independent testimonials survive catalogue failure and reflect withdrawals on focus/poll',async t=>{
  const empty=await publicFixture(t,{empty:true});await empty.page.waitForFunction(()=>document.querySelector('main'))
  assert.equal(await empty.page.locator('#customer-reviews-heading').count(),0)
  const {page,state,catalog}=await publicFixture(t);await page.getByText(publicRow.text,{exact:false}).waitFor()
  catalog.productError=true
  await page.clock.runFor(1600);await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await page.getByText(publicRow.text,{exact:false}).waitFor()
  assert.equal(await page.locator('#customer-reviews-heading').count(),1)
  state.items=[];await page.clock.runFor(30000)
  await page.waitForFunction(()=>!document.querySelector('#customer-reviews-heading'))
  state.items=[publicRow];await page.clock.runFor(30000)
  await page.getByText(publicRow.text,{exact:false}).waitFor()
  state.fail=true;await page.clock.runFor(30000)
  await page.waitForFunction(()=>!document.querySelector('#customer-reviews-heading'))
})

test('homepage feedback hard-expires after 60 seconds and navigation/focus starts a fresh bounded read',async t=>{
  const {page,state}=await publicFixture(t);await page.getByText(publicRow.text,{exact:false}).waitFor()
  await page.evaluate(()=>Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'}))
  await page.clock.runFor(61000)
  await page.waitForFunction(()=>!document.querySelector('#customer-reviews-heading'))
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'))})
  await page.getByText(publicRow.text,{exact:false}).waitFor()
  const previous=state.calls;await page.goto(`${origin}/shop`);await page.goto(`${origin}/`)
  await page.getByText(publicRow.text,{exact:false}).waitFor();assert.ok(state.calls>previous)
})
