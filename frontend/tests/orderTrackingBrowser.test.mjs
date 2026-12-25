import assert from 'node:assert/strict'
import test from 'node:test'
import {pageFixture,origin} from './support/variantBrowserHarness.mjs'
for(const flow of ['signin','verification'])test(`tracking retains My Orders through ${flow} using existing customer APIs`,{timeout:90000},async t=>{
 const {page}=await pageFixture(t),id='00000000-0000-4000-8000-000000000101'
 let authenticated=false,orderReads=0,claims=0
 await page.context().route('**/api/v1/**',route=>{
  const req=route.request(),path=new URL(req.url()).pathname,send=data=>route.fulfill({json:{data}})
  if(path.endsWith('/auth/session'))return send({authenticated,csrfToken:'fixture',...(authenticated?{identity:{id,email:'guest@example.invalid',emailVerified:true}}:{})})
  if(path.endsWith('/auth/signin')){authenticated=true;return send({authenticated:true})}
  if(path.endsWith('/auth/signup'))return route.fulfill({status:202,json:{data:{message:'Verify email'}}})
  if(path.endsWith('/customer/profile'))return send({id,name:'Tracking Customer',email:'guest@example.invalid',phone:'',address:'',city:'',province:''})
  if(path.endsWith('/customer/orders')){orderReads++;return send({items:[],page:1,pageSize:5,total:0,totalPages:0})}
  if(path.endsWith('/customer/order-claims')){if(req.method()==='POST')claims++;return send({enabled:false})}
  return route.fulfill({status:404,json:{error:{code:'NOT_FOUND'}}})
 })
 await page.goto(`${origin}/?account=orders`)
 const account=page.getByLabel('Customer account')
 await account.getByRole('heading',{name:'Sign in to Royal Fusion'}).waitFor()
 assert.equal(orderReads,0)
 if(flow==='verification'){
  await account.getByRole('button',{name:'Sign Up',exact:true}).click()
  await account.getByLabel(/^Full name/).fill('Tracking Customer')
  await account.getByLabel(/^Confirm Password/i).fill('FixturePass1!')
 }
 await account.getByLabel(/^Email address/).fill('guest@example.invalid')
 await account.getByLabel(/^Password/).fill('FixturePass1!')
 await account.locator('form').getByRole('button',{name:flow==='signin'?'Sign In':'Create Account',exact:true}).click()
 let result=account
 if(flow==='verification'){
  await account.getByText('Check your email to verify your account, then sign in.').waitFor()
  assert.equal(orderReads,0)
  authenticated=true // Simulate the server verification callback establishing its session.
  const verified=await page.context().newPage()
  await verified.goto(`${origin}/account`)
  result=verified.getByLabel('Customer account')
 }
 await result.getByRole('heading',{name:'Your Order History'}).waitFor()
 await result.getByText('No Orders Yet',{exact:true}).waitFor()
 assert.ok(orderReads>0)
 assert.equal(claims,0)
 assert.equal(await page.evaluate(()=>localStorage.getItem('rf:account-destination')),null)
})



test('tracking path validation rejects protocol-relative, backslash and encoded URL escapes',{timeout:90000},async t=>{
 const {page}=await pageFixture(t)
 await page.goto(`${origin}/contact`)
 const unsafe=['//tracking-escape.example.invalid/status','///tracking-escape.example.invalid',
  '/\\tracking-escape.example.invalid','\\\\tracking-escape.example.invalid','\\/tracking-escape.example.invalid',
  '/%5ctracking-escape.example.invalid','/%2ftracking-escape.example.invalid','/%2F%2ftracking-escape.example.invalid',
  '/%255ctracking-escape.example.invalid','/%252ftracking-escape.example.invalid','/%00host','/\n/host','/\t/host',
  'https://tracking-escape.example.invalid','javascript:alert(1)','data:text/html,test','relative/path','%2fcontact','/%broken']
 const normal=['/contact','/checkout','/product/royal-test','/blogs/article','/shop','/']
 const results=await page.evaluate(async({unsafe,normal})=>{
  const {internalTrackingPath}=await import('/src/components/layout/Navbar.tsx')
  return {unsafe:unsafe.map(internalTrackingPath),normal:normal.map(internalTrackingPath)}
 },{unsafe,normal})
 assert.deepEqual(results.unsafe,unsafe.map(()=>'/'))
 assert.deepEqual(results.normal,normal)
})

for(const [width,path] of [[1280,'//tracking-escape.example.invalid/status'],[375,'/%5ctracking-escape.example.invalid/status']]){
 test(`tracking links and return cleanup stay same-origin for unsafe paths at width ${width}`,{timeout:90000},async t=>{
  const {page}=await pageFixture(t),escapes=[]
  await page.setViewportSize({width,height:900})
  await page.context().route('**://tracking-escape.example.invalid/**',route=>{escapes.push(route.request().url());return route.abort()})
  await page.goto(`${origin}/contact`)
  const move=async suffix=>page.evaluate(url=>{
   history.pushState(history.state,'',url)
   dispatchEvent(new PopStateEvent('popstate'))
  },origin+suffix)
  await move(path)
  await page.getByRole('heading',{name:'Page Not Found',exact:true}).waitFor()
  if(width<768){
   await page.getByRole('button',{name:'Open menu',exact:true}).click()
   await page.getByRole('button',{name:'Help & Contact',exact:true}).click()
  }else await page.getByRole('button',{name:'Help & Contact',exact:true}).hover()
  const nav=page.getByRole('navigation',{name:width<768?'Mobile navigation':'Primary navigation',exact:true})
  const tracking=nav.getByRole('link',{name:/Track Your Order/})
  assert.equal(await tracking.getAttribute('href'),'/?account=orders')
  await tracking.click()
  await page.getByRole('heading',{name:'Sign in to Royal Fusion'}).waitFor()
  await page.waitForURL(url=>url.origin===origin&&url.pathname==='/'&&url.search==='')
  await page.getByRole('button',{name:'Close account panel',exact:true}).click()
  // The direct query entry point must apply the same path guard during cleanup.
  await move(path+'?account=orders')
  await page.getByRole('heading',{name:'Sign in to Royal Fusion'}).waitFor()
  await page.waitForURL(url=>url.origin===origin&&url.pathname==='/'&&url.search==='')
  assert.equal(await page.evaluate(()=>localStorage.getItem('rf:account-destination')),'orders')
  assert.deepEqual(escapes,[])
 })
}
