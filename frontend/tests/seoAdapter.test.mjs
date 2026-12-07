import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'vite'
import {fileURLToPath} from 'node:url'
import {createSeoEditor} from '../src/services/seoEditorState.ts'
import {seoOverview,seoPreview,seoFieldErrors,tabFields,technicalReadiness} from '../src/services/seoWorkspace.ts'
import {isSeoSnapshot,isSeoDashboard,validateSeoPatch,acknowledgesSeoPatch} from '../../shared/seoSettings.js'
import {dashboard,snapshot,blankPage,mutation,copy,origin} from '../../backend/server/tests/support/seoFixture.js'

const fail=code=>Promise.reject(Object.assign(Error('PRIVATE'),{code,status:code==='SEO_CONFLICT'?409:503}))
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}}

test('technical readiness distinguishes held local sitemap/robots from deployed verification and deferred SSR',()=>{
  for(const title of ['Sitemap delivery','robots.txt delivery']){
    const item=technicalReadiness.find(item=>item.title===title)
    assert.equal(item.status,'Local foundation');assert.match(item.detail,/disabled/);assert.match(item.detail,/routing/)
  }
  assert.equal(technicalReadiness.find(item=>item.title==='Crawlable HTML & rendering').status,'Deferred')
  const structured=technicalReadiness.find(item=>item.title==='Structured data')
  assert.equal(structured.status,'Client foundation');assert.match(structured.detail,/Offers are omitted/);assert.match(structured.detail,/unverified/)
})
test('strict complete response/revision/readonly contracts and intentional patches',()=>{
  assert(isSeoSnapshot(snapshot()));assert(isSeoDashboard(dashboard()))
  for(const alter of [s=>s.pages.reverse(),s=>s.pages.pop(),s=>s.pages[0].revision.token='forged',s=>s.pages[0].metadata.private='secret',s=>s.pages[0].readOnly.active=false,s=>s.extra='private']){
    const bad=snapshot();alter(bad);assert.equal(isSeoSnapshot(bad),false)
  }
  assert.deepEqual(validateSeoPatch('home',{title:' A '}),{title:'A'})
  for(const patch of [{},null,{active:true},{robots:'index,follow'},{ogImage:''},{title:'<b>'},{title:'a'.repeat(71)},{description:'😀'.repeat(81)},{canonicalUrl:`${origin}/contact`},{title:3}])assert.equal(validateSeoPatch('home',patch),null)
  const before=blankPage('home'),patch={title:'Home'},result=mutation(before,patch)
  assert(acknowledgesSeoPatch(before,patch,result))
  for(const alter of [r=>r.page.readOnly.active=true,r=>r.page.metadata.description='unrequested',r=>r.pageKey='shop',r=>r.auditId=null,r=>r.revision={...r.revision,token:'f'.repeat(64)},r=>r.extra='private',r=>r.page.updatedAt='2026-02-30T00:00:00Z']){
    const bad=copy(result);alter(bad);assert.equal(acknowledgesSeoPatch(before,patch,bad),false)
  }
  assert(acknowledgesSeoPatch(before,{title:''},mutation(before,{title:''})))
  const saved=copy(result.page);saved.readOnly.active=true;saved.readOnly.robots='noindex,follow'
  const changed=mutation(saved,{title:'Active title'});assert(acknowledgesSeoPatch(saved,{title:'Active title'},changed));assert.equal(changed.page.readOnly.active,true)
})

test('page-specific dirty baselines survive refresh; successful acknowledgement replaces only its page',async()=>{
  const editor=createSeoEditor(),initial=dashboard();editor.acceptSnapshot(initial)
  editor.change('home','title','Home pending');editor.change('contact','description','Contact pending')
  const fresh=dashboard();fresh.pages[0]=mutation(fresh.pages[0],{title:'Someone else saved'}).page
  fresh.pages[1]=mutation(fresh.pages[1],{title:'Clean shop update'}).page
  await editor.load(async()=>fresh)
  let state=editor.getSnapshot();assert.deepEqual(state.data.pages[0],initial.pages[0]);assert.equal(state.data.pages[1].metadata.title,'Clean shop update')
  let calls=0
  await editor.save(async(key,patch,revision,before)=>{calls++;assert.equal(key,'contact');assert.deepEqual(patch,{description:'Contact pending'});assert.deepEqual(revision,initial.pages[5].revision);return mutation(before,patch)},'contact')
  state=editor.getSnapshot();assert.equal(calls,1);assert.equal(state.data.pages[5].readOnly.active,false);assert.deepEqual(state.dirty.contact,{});assert.deepEqual(state.dirty.home,{title:'Home pending'});assert.deepEqual(state.data.pages[0],initial.pages[0])
  editor.change('contact','description','Contact pending');assert.equal(editor.hasPageChanges('contact'),false)
})

test('tab-specific saves share a page revision and retain unsaved fields in the other tab',async()=>{
  const editor=createSeoEditor();editor.acceptSnapshot(dashboard());editor.change('home','title','Page title');editor.change('home','ogTitle','Social title')
  let firstRevision;await editor.save(async(_key,patch,revision,before)=>{assert.deepEqual(patch,{title:'Page title'});assert.equal(revision.state,'absent');const result=mutation(before,patch);firstRevision=copy(result.revision);return result},'home',tabFields.page)
  assert.deepEqual(editor.getSnapshot().dirty.home,{ogTitle:'Social title'});assert.equal(editor.hasPageChanges('home',tabFields.page),false)
  await editor.save(async(_key,patch,revision,before)=>{assert.deepEqual(revision,firstRevision);assert.deepEqual(patch,{ogTitle:'Social title'});assert.equal(before.metadata.title,'Page title');return mutation(before,patch)},'home',tabFields.social)
  assert.equal(editor.hasChanges(),false);assert.equal(editor.getSnapshot().data.pages[0].metadata.title,'Page title');assert.equal(editor.getSnapshot().data.pages[0].metadata.ogTitle,'Social title')
})

test('tab no-op acknowledgements do not fabricate a record or lose the other tab draft',async()=>{
  const editor=createSeoEditor();editor.acceptSnapshot(dashboard());editor.change('home','title','  ');editor.change('home','ogTitle','Social pending')
  await editor.save(async(_key,patch,_revision,before)=>mutation(before,patch),'home',tabFields.page)
  assert.equal(editor.getSnapshot().data.pages[0].revision.state,'absent');assert.deepEqual(editor.getSnapshot().dirty.home,{ogTitle:'Social pending'})
})

test('discard and validation are scoped to a tab; shared conflicts block both without losing drafts',async()=>{
  const editor=createSeoEditor();editor.acceptSnapshot(dashboard());editor.change('home','title','Safe');editor.change('home','ogTitle','<invalid>')
  await editor.save(async(_key,patch,_revision,before)=>mutation(before,patch),'home',tabFields.page)
  assert.deepEqual(editor.getSnapshot().dirty.home,{ogTitle:'<invalid>'});editor.change('home','title','Another')
  editor.discard('home',tabFields.social);assert.deepEqual(editor.getSnapshot().dirty.home,{title:'Another'})
  editor.change('home','ogTitle','Retained social');let calls=0
  await editor.save(()=>{calls++;return fail('SEO_CONFLICT')},'home',tabFields.page)
  await editor.save(()=>{calls++;throw Error()},'home',tabFields.social)
  assert.equal(calls,1);assert.deepEqual(editor.getSnapshot().dirty.home,{title:'Another',ogTitle:'Retained social'})
})

test('overview coverage uses saved values, not pending edits or fallbacks',()=>{
  const data=dashboard();let metrics=seoOverview(data,{home:{title:'Unsaved title'}})
  assert.deepEqual([metrics.total,metrics.saved,metrics.active,metrics.unsaved,metrics.titles,metrics.descriptions,metrics.social,metrics.pending],[6,0,0,6,0,0,0,1])
  data.pages[0]=mutation(data.pages[0],{title:'Saved',description:'Saved description',ogTitle:'OG',ogDescription:'OG description'}).page
  data.pages[1]=mutation(data.pages[1],{description:'Shop'}).page;data.pages[1].readOnly.active=true
  metrics=seoOverview(data,{home:{title:''},contact:{description:'Draft'}})
  assert.deepEqual([metrics.saved,metrics.active,metrics.unsaved,metrics.titles,metrics.descriptions,metrics.social,metrics.pending],[2,1,4,1,2,1,2])
  assert.deepEqual(metrics.rows[1].missing,['title','ogTitle','ogDescription'])
})

test('previews distinguish intended production URLs, current fallback, pending clears and social ownership',()=>{
  const page=blankPage('contact'),fallback={title:'Fallback title',description:'',canonical:'http://localhost:5173/contact',ogTitle:'Fallback OG',ogDescription:'',ogImage:''}
  const preview=seoPreview(page,{title:'Pending page title',ogDescription:'Social description'},fallback,origin)
  assert.equal(preview.intendedUrl,origin+'/contact');assert.equal(preview.title,'Pending page title');assert.equal(preview.ogTitle,'Pending page title');assert.equal(preview.source('ogTitle'),'Pending Page SEO');assert.equal(preview.image,'');assert.equal(preview.imageSource,'No image available')
  assert.equal(fallback.canonical,'http://localhost:5173/contact');assert.equal(page.metadata.title,'')
  const saved=mutation(page,{title:'Saved title',ogTitle:'Saved OG'}).page
  assert.equal(seoPreview(saved,{ogTitle:''},fallback,origin).ogTitle,'Saved title');assert.equal(seoPreview(saved,{ogTitle:''},fallback,origin).source('ogTitle'),'Pending clear')
  assert(seoFieldErrors('contact',{...page.metadata,canonicalUrl:'http://localhost:5173/contact'},tabFields.page).canonicalUrl)
  assert.deepEqual(seoFieldErrors('contact',{...page.metadata,canonicalUrl:origin+'/contact'},tabFields.page),{})
})

test('conflicts and uncertain outcomes preserve original edits/revisions and require explicit reconciliation',async()=>{
  for(const code of ['SEO_CONFLICT','SEO_UPDATE_UNCONFIRMED','SEO_RELEASE_UNAVAILABLE','SEO_UPDATE_REJECTED']){
    const editor=createSeoEditor(),initial=dashboard();editor.acceptSnapshot(initial);editor.change('home','title','Retain this')
    let calls=0;const update=()=>{calls++;return fail(code)}
    await editor.save(update,'home');assert.equal(calls,1);assert.deepEqual(editor.getSnapshot().dirty.home,{title:'Retain this'});assert.deepEqual(editor.getSnapshot().data.pages[0].revision,initial.pages[0].revision)
    if(code!=='SEO_UPDATE_REJECTED'){await editor.save(update,'home');assert.equal(calls,1)}
    await editor.load(()=>Promise.reject(Error()),true);assert.equal(editor.hasPageChanges('home'),true)
    await editor.load(async()=>dashboard(),true);assert.equal(editor.hasChanges(),false)
  }
})

test('background requests coalesce, preserve loaded content, and cannot erase newer edits',async()=>{
  const editor=createSeoEditor();editor.acceptSnapshot(dashboard());editor.change('home','title','Original draft')
  const wait=deferred();let calls=0;const load=()=>{calls++;return wait.promise}
  const first=editor.load(load,true);const second=editor.load(load);await Promise.resolve();assert.equal(calls,1)
  assert(editor.getSnapshot().data);assert.equal(editor.getSnapshot().dirty.home.title,'Original draft')
  editor.change('home','title','Typed during reload');wait.resolve(dashboard());await Promise.all([first,second])
  assert.equal(editor.getSnapshot().dirty.home.title,'Typed during reload')
  const old=deferred(),stale=editor.load(()=>old.promise);editor.setActive(false);editor.setActive(true);await editor.load(async()=>dashboard());old.resolve(dashboard());await stale
  assert.equal(editor.getSnapshot().dirty.home.title,'Typed during reload')
})

test('permission loss removes protected state; read-only and malformed data cannot enable writes',async()=>{
  let denied=0;const editor=createSeoEditor(()=>denied++);editor.acceptSnapshot(dashboard());editor.change('home','title','Draft')
  await editor.load(()=>Promise.reject({status:403}));assert.equal(denied,1);assert.equal(editor.getSnapshot().data,null);assert.equal(editor.hasChanges(),false)
  const readonly=dashboard();readonly.writeAccess={enabled:false,code:'SEO_RELEASE_UNAVAILABLE'};readonly.pages.forEach(p=>p.revision=null)
  editor.acceptSnapshot(readonly);editor.change('home','title','Read only draft');let calls=0;await editor.save(()=>{calls++},'home');assert.equal(calls,0)
  const bad=dashboard();bad.pages[0].revision=null;assert.throws(()=>editor.acceptSnapshot(bad))
})

test('malformed acknowledgement and overlapping submission cannot advance client baseline',async()=>{
  const editor=createSeoEditor(),initial=dashboard();editor.acceptSnapshot(initial);editor.change('home','title','Pending')
  const wait=deferred();let calls=0;const update=()=>{calls++;return wait.promise}
  const first=editor.save(update,'home');await editor.save(update,'home');assert.equal(calls,1)
  const bad=mutation(initial.pages[0],{title:'Wrong title'});wait.resolve(bad);await first
  assert.deepEqual(editor.getSnapshot().data.pages[0],initial.pages[0]);assert.equal(editor.getSnapshot().dirty.home.title,'Pending');assert.equal(editor.getSnapshot().reconcile.home,true)
})

test('a GET begun before a save cannot overwrite its acknowledged revision',async()=>{
  const editor=createSeoEditor(),initial=dashboard();editor.acceptSnapshot(initial);editor.change('home','title','Confirmed title')
  const delayed=deferred(),load=editor.load(()=>delayed.promise)
  await editor.save(async(_key,patch,_revision,before)=>mutation(before,patch),'home')
  const confirmed=copy(editor.getSnapshot().data.pages[0]);delayed.resolve(initial);await load
  assert.deepEqual(editor.getSnapshot().data.pages[0],confirmed);assert.equal(editor.hasChanges(),false)
})

test('explicitly discarded conflict edits can reconcile through a fresh GET',async()=>{
  const editor=createSeoEditor();editor.acceptSnapshot(dashboard());editor.change('home','title','Conflicted')
  await editor.save(()=>fail('SEO_CONFLICT'),'home');editor.discard('home')
  const fresh=dashboard();fresh.pages[0]=mutation(fresh.pages[0],{title:'Actual saved title'}).page
  await editor.load(async()=>fresh);assert.equal(editor.getSnapshot().reconcile.home,undefined)
  editor.change('home','title','New intentional edit');let calls=0
  await editor.save(async(_key,patch,_revision,before)=>{calls++;return mutation(before,patch)},'home');assert.equal(calls,1)
})

test('client sends only guarded envelope, validates responses and never retries transport failures',async t=>{
  const server=await createServer({configFile:false,root:fileURLToPath(new URL('../',import.meta.url)),envDir:false,server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {adminSeoApi}=await server.ssrLoadModule('/src/services/adminSeoApi.ts'),{adminAuthClient,AdminAuthError}=await server.ssrLoadModule('/src/services/adminAuthClient.ts')
  let calls=[];const original=adminAuthClient.protectedRequest;t.after(()=>adminAuthClient.protectedRequest=original)
  const before=blankPage('contact')
  adminAuthClient.protectedRequest=async(path,options)=>{calls.push({path,options});return options?mutation(before,JSON.parse(options.body).patch):dashboard()}
  assert(isSeoDashboard(await adminSeoApi.list()));await adminSeoApi.save('contact',{title:' Contact '},before.revision,before)
  assert.equal(calls.length,2);assert.deepEqual(JSON.parse(calls[1].options.body),{patch:{title:'Contact'},expectedRevision:before.revision});assert.equal(calls[1].path,'/v1/admin/seo/contact')
  for(const bad of [null,{...before.revision,token:'bad'},{...before.revision,pageKey:'home'}])await assert.rejects(()=>adminSeoApi.save('contact',{title:'X'},bad,before),e=>e.code==='SEO_INVALID_REQUEST')
  assert.equal(calls.length,2)
  let writes=0;adminAuthClient.protectedRequest=async()=>{writes++;throw Error('PRIVATE_TRANSPORT')}
  await assert.rejects(()=>adminSeoApi.save('contact',{title:'X'},before.revision,before),e=>e.code==='SEO_UPDATE_UNCONFIRMED'&&!e.message.includes('PRIVATE'));assert.equal(writes,1)
  adminAuthClient.protectedRequest=async()=>{throw new AdminAuthError('Conflict','SEO_CONFLICT',409)}
  await assert.rejects(()=>adminSeoApi.save('contact',{title:'X'},before.revision,before),e=>e.code==='SEO_CONFLICT')
  adminAuthClient.protectedRequest=async()=>({...dashboard(),private:'secret'})
  await assert.rejects(()=>adminSeoApi.list(),e=>e.code==='SEO_RESPONSE_INVALID')
})
