import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import express from 'express'
import cookieParser from 'cookie-parser'
import { readFileSync } from 'node:fs'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../auth/cookies.js'
import { requestContext, authErrorHandler } from '../middleware/authSecurity.js'
import { createAdminTestimonialsV1Router, createPublicTestimonialsV1Router } from '../routes/testimonialsV1.js'
import { createAdminReviewsV1Router } from '../routes/reviewsV1.js'
import { TestimonialsService } from '../services/testimonialsService.js'
import { testimonialFixture } from './support/testimonialFixture.js'

const defaults = { page: 1, pageSize: 20, search: '', featured: 'all', sort: 'newest' }
const origin = 'http://localhost:5173'
async function setup(t) {
  const fixture = testimonialFixture(), config = createAuthConfig({ NODE_ENV: 'test', CLIENT_ORIGIN: origin, AUTH_CSRF_SECRET: 'testimonial-fixture-secret-at-least-32-characters' })
  const names = getAuthCookieNames(config)
  const runtime = { config, repository: { client: fixture.client },
    sessionService: { async restore(cookies) { if (!cookies.sessionHandle) throw Object.assign(new Error('Required'), { code: 'AUTH_REQUIRED' }); return { identity: { id: cookies.sessionHandle }, record: { sessionClass: cookies.sessionHandle === 'customer' ? 'customer' : 'administrator' } } } },
    adminAuthorization: { async resolve(id) { return { userId: id, permissions: id === 'owner' ? ['*'] : id === 'curator' ? ['homepage.manage'] : id === 'moderator' ? ['reviews.manage'] : [] } } },
  }
  const app = express(); app.use(requestContext, express.json(), cookieParser())
  app.use('/admin/testimonials', createAdminTestimonialsV1Router(runtime))
  app.use('/public/testimonials', createPublicTestimonialsV1Router(runtime))
  app.use('/admin/reviews', createAdminReviewsV1Router(runtime))
  app.use(authErrorHandler(config))
  const server = app.listen(0,'127.0.0.1'); await new Promise(resolve => server.once('listening', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  async function request(path, { actor = 'curator', method = 'GET', body, csrf = true, requestOrigin = origin } = {}) {
    const headers = { 'Content-Type': 'application/json' }
    if (actor) {
      const token = getSessionCsrfToken(actor, config), jwt = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now()/1000)+3600 })).toString('base64url')}.sig`
      headers.Cookie = `${names.access}=${jwt}; ${names.refresh}=fixture; ${names.session}=${actor}; ${names.csrf}=${token}`
      if (csrf) headers['X-RF-CSRF'] = token
    }
    if (method !== 'GET') headers.Origin = requestOrigin
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { method, headers, body: body && JSON.stringify(body) })
    return { status: response.status, cache: response.headers.get('cache-control'), body: await response.json() }
  }
  return { ...fixture, request, service: new TestimonialsService(fixture.client) }
}

test('empty curation dashboard and public feed have authoritative zero counts', async t => {
  const f = await setup(t)
  const result = await f.request('/admin/testimonials')
  assert.equal(result.status,200); assert.deepEqual(result.body.data.summary,{eligible:0,featured:0,notFeatured:0,displayed:0})
  assert.deepEqual((await f.request('/public/testimonials',{actor:null})).body,{data:[]})
})

test('public visibility excludes all non-approved, unfeatured, inactive, unpublished, deleted and unlinked candidates', async t => {
  const f = await setup(t)
  const candidates = [f.row(),f.row({featured:true}),f.row({status:'Pending',featured:true}),f.row({status:'Rejected',featured:true}),
    f.row({product_id:f.ids.inactive,featured:true}),f.row({product_id:f.ids.draft,featured:true}),f.row({product_id:f.ids.missing,featured:true}),f.row({product_id:null,featured:true}),f.row({status:'Pending'})]
  f.db.reviews.push(...candidates)
  const result = await f.request('/admin/testimonials')
  assert.deepEqual(result.body.data.summary,{eligible:2,featured:7,notFeatured:1,displayed:1})
  assert.equal(result.body.data.items.length,8)
  const publicResult = await f.request('/public/testimonials',{actor:null})
  assert.equal(publicResult.cache,'no-store'); assert.equal(publicResult.body.data.length,1)
  assert.equal(publicResult.body.data[0].id,candidates[1].id)
  assert.deepEqual(Object.keys(publicResult.body.data[0]).sort(),['id','name','city','rating','text','createdAt','product','productSlug','productImage','imageCover'].sort())
  assert.equal(JSON.stringify(publicResult.body).includes('PRIVATE_CUSTOMER_ID'),false)
  candidates[1].status='Rejected'
  assert.deepEqual((await f.request('/public/testimonials',{actor:null})).body.data,[])
  candidates[1].status='Approved';f.db.products[0].active=false
  assert.deepEqual((await f.request('/public/testimonials',{actor:null})).body.data,[])
})

test('homepage permission only curates featured; moderation only changes status; Origin, CSRF and strict fields are enforced', async t => {
  const f=await setup(t), row=f.row();f.db.reviews.push(row)
  const path=`/admin/testimonials/${row.id}`, body={featured:true,expectedUpdatedAt:row.updated_at}
  assert.equal((await f.request('/admin/testimonials',{actor:null})).status,401)
  for(const actor of ['customer','moderator','denied'])assert.equal((await f.request('/admin/testimonials',{actor})).status,403)
  assert.equal((await f.request(path,{actor:'moderator',method:'PATCH',body})).status,403)
  assert.equal((await f.request(`/admin/reviews/${row.id}`,{method:'PUT',body:{status:'Rejected',expectedUpdatedAt:row.updated_at}})).status,403)
  assert.equal((await f.request(path,{method:'PATCH',body,csrf:false})).status,403)
  assert.equal((await f.request(path,{method:'PATCH',body,requestOrigin:'https://foreign.invalid'})).status,403)
  for(const extra of [{text:'rewrite'},{rating:1},{status:'Rejected'},{name:'changed'},{productId:randomUUID()}])assert.equal((await f.request(path,{method:'PATCH',body:{...body,...extra}})).status,400)
  assert.equal((await f.request(path,{method:'PATCH',body:{featured:true}})).status,400)
  const original=structuredClone(row)
  assert.equal((await f.request(path,{method:'PATCH',body})).status,200)
  for(const key of ['text','rating','name','city','product_id','status'])assert.equal(row[key],original[key])
  assert.equal(row.featured,true);assert.equal(f.db.admin_audit_logs[0].permission_key,'homepage.manage')
  assert.equal(f.db.admin_audit_logs[0].action,'testimonial.feature')
  assert.equal((await f.request(`/admin/reviews/${row.id}`,{actor:'moderator',method:'PUT',body:{status:'Rejected',featured:false,expectedUpdatedAt:row.updated_at}})).status,400)
  assert.equal((await f.request(`/admin/reviews/${row.id}`,{actor:'moderator',method:'PUT',body:{status:'Rejected',expectedUpdatedAt:row.updated_at}})).status,200)
  assert.equal(row.featured,true,'Moderation does not rewrite homepage selection')
  assert.deepEqual((await f.request('/public/testimonials',{actor:null})).body.data,[])
  assert.equal((await f.request(path,{method:'PATCH',body:{featured:false,expectedUpdatedAt:row.updated_at}})).status,200)
  assert.equal(row.featured,false,'Ineligible selected reviews can be unfeatured')
})

test('shared revision protects against concurrent curation and stale Customer Reviews moderation', async t => {
  const f=await setup(t), row=f.row();f.db.reviews.push(row);const stamp=row.updated_at
  const responses=await Promise.all([1,2].map(()=>f.request(`/admin/testimonials/${row.id}`,{method:'PATCH',body:{featured:true,expectedUpdatedAt:stamp}})))
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.equal(f.db.admin_audit_logs.length,1)
  assert.equal((await f.request(`/admin/reviews/${row.id}`,{actor:'moderator',method:'PUT',body:{status:'Rejected',expectedUpdatedAt:stamp}})).status,409)
  assert.equal(row.status,'Approved');assert.equal(row.featured,true)
  assert.equal((await f.request(`/admin/testimonials/${row.id}`,{method:'PATCH',body:{featured:false,expectedUpdatedAt:stamp}})).status,409)
})

test('selection has exact unfiltered counts beyond a PostgREST page and deterministic filtering/pagination', async t => {
  const f=await setup(t);f.db.reviews.push(...Array.from({length:1203},(_,i)=>f.row({name:`Customer ${i}`,rating:i%5+1})))
  const result=await f.service.list({...defaults,page:2,pageSize:10,rating:5,search:'customer'})
  assert.equal(result.summary.eligible,1203);assert.equal(result.summary.notFeatured,1203)
  assert.equal(result.total,240);assert.equal(result.items.length,10)
  assert.equal((await f.service.list({...defaults,search:'%'})).total,0)
  f.db.reviews.push(...Array.from({length:3800},()=>f.row()))
  await assert.rejects(f.service.list(defaults),error=>error.code==='TESTIMONIAL_LIMIT')
})

test('legacy response retains compatibility field but never delivers prototype testimonials',()=>{
  const source=readFileSync(new URL('../routes/public.js',import.meta.url),'utf8')
  assert.match(source,/testimonials:\s*\[\]/)
  assert.doesNotMatch(source,/testimonials:\s*db\.testimonials/)
})
