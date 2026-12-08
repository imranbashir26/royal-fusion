import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createSettingsEditor } from '../src/services/settingsEditorState.ts'
import { mapPublicSettingsRows } from '../src/services/publicSettingsMapper.ts'
import { displaySetting, fieldSource } from '../src/services/settingsWorkspace.ts'
import { mergeStorefrontData } from '../src/services/productionMappers.ts'
import { contentContext, applyContentPatch, effectiveHomepage, homepageDefaults, footerDefault, projectionKeys,
  settingProjection, validateSettingsPatch, validateEffectiveContent } from '../../shared/storeSettings.js'

const copy=v=>structuredClone(v)
function fixture(){
  const rows=[{key:'settings',active:true,value:{footerDescription:'Original footer.'}},
    {key:'shipping',active:true,value:{defaultShippingFee:200,freeShippingAbove:5000}},
    {key:'payments',active:true,value:[{name:'Cash on Delivery',active:true},{name:'Bank Transfer',active:true}]}]
  return {settings:{footerDescription:'Original footer.'},homepage:{},shipping:{defaultShippingFee:200,freeShippingAbove:5000},
    payments:copy(rows[2].value),revision:{site:'a'.repeat(64),public:Object.fromEntries(projectionKeys.map(k=>[k,rows.some(r=>r.key===k)?'b'.repeat(64):null]))},
    writeAccess:{enabled:true,code:'RELEASE_014_READY'},validationContext:contentContext(rows)}
}
let seq=1
function success(section,patch,revision,context){
  const next=copy(revision);next.site=(++seq).toString(16).padStart(64,'0')
  const keys=section==='payments'?['payments']:section==='homepage'?['homepage']:Object.keys(patch).map(k=>settingProjection[k]?.[0]).filter(Boolean)
  for(const k of keys)next.public[k]=next.site
  return {contractVersion:14,section,changed:true,revision:next,
    validationContext:section==='payments'?copy(context):applyContentPatch(context,section,patch),
    updatedAt:'2026-12-04T00:00:00Z',auditId:'11111111-1111-4111-8111-111111111111',requestId:'req_fixture'}
}

test('read-only unavailable/older backend retains saved values without inventing a token',async()=>{
  for(const data of [{...fixture(),revision:null,writeAccess:{enabled:false,code:'RELEASE_014_UNAVAILABLE'}},
    {settings:{footerDescription:'Legacy saved copy'},homepage:{},shipping:{defaultShippingFee:200},payments:[]}]){
    const e=createSettingsEditor();assert.equal(e.acceptSnapshot(data),true)
    e.change('settings','footerDescription','Must not save');let calls=0
    await e.save(async()=>{calls++})
    assert.equal(calls,0);assert.equal(e.canWrite(),false);assert.equal(e.getSnapshot().data.revision,null)
    assert.equal(e.getSnapshot().settings.footerDescription,data.settings.footerDescription)
  }
})
test('original snapshot plus intentional dirty keys are sent; background data cannot rebase edits',async()=>{
  const data=fixture(),e=createSettingsEditor();e.acceptSnapshot(data)
  e.change('settings','footerDescription','A considered fragrance collection.')
  e.change('settings','logo','/unsupported.webp')
  const newer=fixture();newer.revision.site='c'.repeat(64)
  assert.equal(e.acceptSnapshot(newer),false)
  const calls=[]
  await e.save(async(section,patch,revision)=>{calls.push({section,patch:copy(patch),revision:copy(revision)});return success(section,patch,revision,data.validationContext)})
  assert.deepEqual(calls,[{section:'settings',patch:{footerDescription:'A considered fragrance collection.'},revision:data.revision}])
  assert.equal(e.hasChanges(),false);assert.notDeepEqual(e.getSnapshot().data.revision,data.revision)
})
test('returning to the original missing value does not persist a fabricated empty default',()=>{
  const e=createSettingsEditor();e.acceptSnapshot(fixture())
  e.change('homepage','heroSubtitle','Temporary change');assert.equal(e.hasChanges(),true)
  e.change('homepage','heroSubtitle','');assert.equal(e.hasChanges(),false)
  assert.equal(Object.hasOwn(e.getSnapshot().data.homepage,'heroSubtitle'),false)
})
test('stale and failed saves retain all unsaved values and original revision, without retry',async()=>{
  for(const code of ['SETTINGS_REVISION_CONFLICT','SETTINGS_LOCK_CONFLICT','SETTINGS_UPDATE_UNCONFIRMED','SETTINGS_RELEASE_UNAVAILABLE']){
    const data=fixture(),e=createSettingsEditor();e.acceptSnapshot(data);e.change('settings','footerDescription','Retain this edit.')
    let calls=0;await e.save(async()=>{calls++;throw Object.assign(Error('Save not confirmed'),{code})})
    assert.equal(calls,1);assert.deepEqual(e.getSnapshot().data.revision,data.revision)
    assert.equal(e.getSnapshot().settings.footerDescription,'Retain this edit.');assert.equal(e.hasChanges(),true)
    assert.equal(e.acceptSnapshot(fixture()),false);assert.equal(e.getSnapshot().requiresReload,true)
    await e.save(async()=>{calls++});assert.equal(calls,1)
  }
})
test('sequential saves carry only confirmed revisions and report partial completion',async()=>{
  const data=fixture(),e=createSettingsEditor();e.acceptSnapshot(data)
  e.change('settings','footerDescription','First section succeeds.')
  e.change('homepage','heroSubtitle','Distinctive scents for every occasion.')
  e.changePayments(JSON.stringify([{name:'Cash on Delivery',active:false},{name:'Bank Transfer',active:true}]))
  const calls=[];let first
  await e.save(async(section,patch,revision)=>{
    calls.push({section,revision:copy(revision)})
    if(calls.length===1){first=success(section,patch,revision,data.validationContext);return first}
    throw Object.assign(Error('Projection lock conflict'),{code:'SETTINGS_LOCK_CONFLICT'})
  })
  assert.deepEqual(calls.map(c=>c.section),['settings','homepage'])
  assert.deepEqual(calls[1].revision,first.revision)
  assert.deepEqual(e.getSnapshot().data.revision,first.revision)
  assert.deepEqual(e.getSnapshot().dirty.settings,{})
  assert.equal(e.getSnapshot().dirty.homepage.heroSubtitle,'Distinctive scents for every occasion.')
  assert.equal(e.getSnapshot().paymentsDirty,true);assert.match(e.getSnapshot().status,/Partially completed/)
})
test('active save locks fields; an identity change prevents subsequent section requests',async()=>{
  const data=fixture(),e=createSettingsEditor();e.acceptSnapshot(data)
  e.change('settings','footerDescription','Saved original draft.');e.change('homepage','heroSubtitle','Another pending section.')
  let resolve,calls=0
  const saving=e.save((section,patch,revision)=>{calls++;return new Promise(r=>{resolve=()=>r(success(section,patch,revision,data.validationContext))})})
  e.change('settings','footerDescription','Intervening input')
  assert.equal(e.getSnapshot().settings.footerDescription,'Saved original draft.')
  assert.equal(e.acceptSnapshot(fixture()),false)
  e.setActive(false);resolve();await saving
  assert.equal(calls,1);assert.equal(e.hasChanges(),true)
})
test('authorization failure clears protected drafts and requests a session refresh',async()=>{
  let refreshed=0
  const e=createSettingsEditor(()=>{refreshed++});e.acceptSnapshot(fixture());e.change('settings','footerDescription','Protected draft.')
  await e.save(async()=>{throw Object.assign(Error('Session expired'),{status:401,code:'SESSION_EXPIRED'})})
  assert.equal(refreshed,1);assert.equal(e.getSnapshot().data,null);assert.deepEqual(e.getSnapshot().settings,{})
  assert.equal(e.canWrite(),false)
})
test('malformed or unrelated revision acknowledgements never advance the baseline',async()=>{
  for(const corrupt of [r=>{r.revision.public.commerce='e'.repeat(64)},r=>{delete r.validationContext},r=>{r.auditId=null}]){
    const data=fixture(),e=createSettingsEditor();e.acceptSnapshot(data);e.change('settings','footerDescription','Keep this draft.')
    await e.save(async(section,patch,revision)=>{const r=success(section,patch,revision,data.validationContext);corrupt(r);return r})
    assert.deepEqual(e.getSnapshot().data.revision,data.revision);assert.equal(e.hasChanges(),true);assert.equal(e.getSnapshot().requiresReload,true)
  }
})
test('shared field rules preserve defaults and reject ineffective controls, unsafe links and layout overflow',()=>{
  const context=contentContext()
  assert.equal(validateEffectiveContent('homepage',{heroHeading:homepageDefaults.heroHeading},context).ok,true)
  assert.equal(validateEffectiveContent('settings',{footerDescription:footerDefault},context).ok,true)
  for(const [section,patch] of [['settings',{brandName:'New brand'}],['settings',{logo:'/logo.webp'}],['settings',{currency:'PKR'}],
    ['settings',{bankTransferInstructions:'Not supported'}],['homepage',{heroImage:'/image.webp'}],['homepage',{featuredProductIds:[]}],
    ['shipping',{defaultShippingFee:0}],['settings',{instagramLink:'https://user:password@instagram.com/profile'}],
    ['settings',{googleMapsUrl:'https://evil.example/maps'}],['settings',{footerDescription:'W'.repeat(150)}],
    ['settings',{footerDescription:'A prototype description.'}],['homepage',{primaryCtaText:'Discover Collection'}],
    ['homepage',{heroHeading:'W'.repeat(35)}],['homepage',{heroHeading:'One\nTwo\nThree'}],['homepage',{secondaryCtaLink:''}]]){
    assert.equal(validateEffectiveContent(section,patch,context).ok,false,JSON.stringify(patch))
  }
  assert.equal(validateEffectiveContent('homepage',{primaryCtaLink:''},context).ok,true)
})
test('announcement validation uses unchanged text, activation and CTA as one effective unit',async()=>{
  const rows=[{key:'commerce',active:true,value:{announcementEnabled:true,announcementText:'Free shipping on eligible orders'}}]
  const context=contentContext(rows)
  assert.equal(validateEffectiveContent('settings',{announcementCtaLabel:'Shop',announcementCtaUrl:'/shop'},context).ok,false)
  assert.equal(validateEffectiveContent('settings',{announcementEnabled:false},context).ok,true)
  assert.equal(validateEffectiveContent('settings',{announcementCtaLabel:'Shop'},contentContext()).ok,false)
  const data=fixture();data.validationContext=context
  const e=createSettingsEditor();e.acceptSnapshot(data);e.change('settings','announcementCtaLabel','Shop');e.change('settings','announcementCtaUrl','/shop')
  let calls=0;await e.save(async()=>{calls++});assert.equal(calls,0);assert.ok(e.getSnapshot().error)
})
test('inactive projections and explicit empty values retain existing visibility/default semantics',()=>{
  const context=contentContext([{key:'homepage',active:false,value:{heroHeading:'Hidden heading'}}])
  const after=applyContentPatch(context,'homepage',{heroHeading:'Saved but still inactive'})
  assert.equal(validateEffectiveContent('homepage',{heroHeading:'W'.repeat(35)},context).ok,false)
  assert.deepEqual(after.homepage,{})
  assert.equal(after.activeProjections.homepage,false)
  assert.deepEqual(effectiveHomepage(after.homepage),homepageDefaults)
})
test('sparse public homepage projections retain all unrelated storefront defaults',()=>{
  const mapped=mapPublicSettingsRows([{key:'homepage',value:{heroSubtitle:'Only this subtitle changes.',privateToken:'never-expose'}}])
  assert.deepEqual(mapped.homepage,{heroSubtitle:'Only this subtitle changes.'})
  const base={products:[],collections:[],settings:{},homepage:{...homepageDefaults},shipping:{},payments:[],seo:[]}
  const merged=mergeStorefrontData(base,mapped)
  assert.equal(merged.homepage.heroHeading,homepageDefaults.heroHeading)
  assert.equal(merged.homepage.secondaryCtaLink,'/shop?best=true')
  assert.equal(merged.homepage.primaryCtaText,'Shop Collection')
  assert.equal(JSON.stringify(merged).includes('never-expose'),false)
})
test('public mapper preserves explicit disabled payments/zero and never returns credential-bearing links',()=>{
  const result=mapPublicSettingsRows([{key:'shipping',value:{defaultShippingFee:0,freeShippingAbove:0}},
    {key:'payments',value:[{name:'Cash on Delivery',active:false,secret:'never-expose'},{name:'Bank Transfer',active:false,account:'never-expose'}]},
    {key:'homepage',value:{primaryCtaLink:'https://user:password@example.com/shop'}},
    {key:'contact',value:{instagram:'https://user:password@instagram.com/account'}}])
  assert.equal(result.shipping.defaultShippingFee,0);assert.equal(result.shipping.freeShippingAbove,0)
  assert.equal(result.payments.every(p=>p.active===false),true)
  assert.equal(result.homepage.primaryCtaLink,'');assert.equal(result.settings.instagramLink,'')
  assert.equal(JSON.stringify(result).includes('password'),false);assert.equal(JSON.stringify(result).includes('never-expose'),false)
})
test('client uses protected requests and the explicit envelope without retries or token replacement',async t=>{
  const server=await createServer({root:fileURLToPath(new URL('..',import.meta.url)),configFile:false,envDir:false,server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {adminSettingsApi}=await server.ssrLoadModule('/src/services/adminSettingsApi.ts')
  const {adminAuthClient}=await server.ssrLoadModule('/src/services/adminAuthClient.ts')
  const calls=[];adminAuthClient.protectedRequest=async(path,options)=>{calls.push({path,options});return {fixture:true}}
  const data=fixture(),patch={footerDescription:'Intentional update.'}
  await adminSettingsApi.update('settings',patch,data.revision)
  assert.equal(calls.length,1);assert.equal(calls[0].path,'/v1/admin/settings/settings')
  assert.deepEqual(JSON.parse(calls[0].options.body),{patch,expectedRevision:data.revision})
  assert.throws(()=>adminSettingsApi.update('settings',patch,null),/valid revision/)
  adminAuthClient.protectedRequest=async()=>{calls.push({conflict:true});throw Object.assign(Error('Conflict'),{code:'SETTINGS_REVISION_CONFLICT'})}
  await assert.rejects(adminSettingsApi.update('settings',patch,data.revision),{code:'SETTINGS_REVISION_CONFLICT'})
  assert.equal(calls.length,2)
})

test('tab saves submit only their own dirty fields and retain other drafts on the coordinated revision',async()=>{
  const data=fixture(),e=createSettingsEditor();e.acceptSnapshot(data)
  e.change('settings','phoneNumber','+92 3278647667')
  e.change('settings','footerDescription','A considered fragrance collection.')
  e.change('homepage','heroSubtitle','Distinctive fragrances for every occasion.')
  let response;const calls=[]
  await e.save(async(section,patch,revision)=>{calls.push({section,patch,revision});response=success(section,patch,revision,data.validationContext);return response},'contact',async()=>({ok:true,errors:{}}))
  assert.deepEqual(calls[0].patch,{phoneNumber:'+92 3278647667'})
  assert.deepEqual(e.getSnapshot().data.revision,response.revision)
  assert.equal(e.hasTabChanges('contact'),false);assert.equal(e.hasTabChanges('header'),true);assert.equal(e.hasTabChanges('homepage'),true)
  assert.equal(e.getSnapshot().dirty.settings.footerDescription,'A considered fragrance collection.')
  e.discardTab('homepage');assert.equal(e.hasTabChanges('homepage'),false);assert.equal(e.hasTabChanges('header'),true)
  await e.save(async(section,patch,revision)=>{assert.deepEqual(revision,response.revision);return success(section,patch,revision,e.getSnapshot().data.validationContext)},'header',async()=>({ok:true,errors:{}}))
  assert.equal(e.hasChanges(),false)
})

test('real-font qualification failure or a changed identity prevents every mutation without losing edits',async()=>{
  for(const qualify of [async()=>({ok:false,errors:{heroHeading:'Overflow at 320px'}}),async()=>{throw Error('Fonts unavailable')}]){
    const e=createSettingsEditor();e.acceptSnapshot(fixture());e.change('homepage','heroSubtitle','Distinctive fragrances for every occasion.')
    let writes=0;await e.save(async()=>{writes++},'homepage',qualify)
    assert.equal(writes,0);assert.equal(e.hasTabChanges('homepage'),true);assert.equal(e.getSnapshot().requiresReload,false);assert.equal(e.getSnapshot().saving,false)
  }
  const e=createSettingsEditor();e.acceptSnapshot(fixture());e.change('settings','footerDescription','Retain this draft.')
  let writes=0;await e.save(async()=>{writes++},'header',async()=>{e.setActive(false);return {ok:true,errors:{}}})
  assert.equal(writes,0);assert.equal(e.hasChanges(),true)
})

test('displayed bundled defaults are never persisted by opening, reverting or saving a read-only tab',async()=>{
  const e=createSettingsEditor();e.acceptSnapshot(fixture())
  e.change('homepage','heroHeading',homepageDefaults.heroHeading)
  assert.equal(e.hasTabChanges('homepage'),false)
  let writes=0;await e.save(async()=>{writes++},'general');assert.equal(writes,0)
  e.changePayments(JSON.stringify([{name:'Cash on Delivery',active:false},{name:'Bank Transfer',active:true}]))
  assert.equal(e.hasTabChanges('payments'),true);e.discardTab('payments');assert.equal(e.hasChanges(),false)
  const legacy=fixture();legacy.homepage.heroHeading='Crafted for Kings'
  assert.equal(displaySetting('homepage','heroHeading',legacy.homepage),homepageDefaults.heroHeading)
  assert.equal(fieldSource(legacy,'homepage','heroHeading',false),'Bundled default')
  assert.equal(fieldSource(legacy,'settings','phoneNumber',false),'Not configured')
})

test('authoritative shipping client accepts bounded read-only metadata and rejects malformed amounts',async t=>{
  const server=await createServer({root:fileURLToPath(new URL('..',import.meta.url)),configFile:false,envDir:false,server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {adminSettingsApi}=await server.ssrLoadModule('/src/services/adminSettingsApi.ts')
  const {adminAuthClient}=await server.ssrLoadModule('/src/services/adminAuthClient.ts')
  const valid={methods:[{code:'standard-pakistan',name:'Standard delivery',active:true,fee:200,freeShippingThreshold:5000,displayOrder:0}],rateCount:0}
  const paths=[];adminAuthClient.protectedRequest=async(path,options)=>{paths.push({path,options});return copy(valid)}
  assert.deepEqual(await adminSettingsApi.shippingConfiguration(),valid);assert.equal(paths[0].path,'/v1/admin/settings/shipping-configuration');assert.equal(paths[0].options.method,undefined)
  for(const change of [v=>v.methods[0].fee=null,v=>v.methods[0].fee=-1,v=>v.rateCount=501,v=>v.methods[0].active='true']){
    const malformed=copy(valid);change(malformed);adminAuthClient.protectedRequest=async()=>malformed
    await assert.rejects(adminSettingsApi.shippingConfiguration(),/could not be validated/)
  }
})

test('the actual hero renderer retains campaign precedence and bundled fallback content',async t=>{
  const server=await createServer({root:fileURLToPath(new URL('..',import.meta.url)),configFile:false,envDir:false,server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {HeroSection}=await server.ssrLoadModule('/src/components/home/HeroSection.tsx')
  const {StorefrontPreviewProvider}=await server.ssrLoadModule('/src/storefront/StorefrontProvider.tsx')
  const {fallbackStorefrontData}=await server.ssrLoadModule('/src/services/storefrontService.ts')
  const render=banners=>renderToStaticMarkup(h(MemoryRouter,null,h(StorefrontPreviewProvider,{settings:fallbackStorefrontData.settings,homepage:{...homepageDefaults,heroHeading:'Default settings heading'},banners},h(HeroSection,{preview:true}))))
  const campaign={id:'fixture-campaign',position:'Homepage hero',enabled:true,title:'Campaign takes precedence',subtitle:'Existing campaign subtitle.',ctaText:'Explore',ctaLink:'/shop',image:''}
  assert.match(render([campaign]),/Campaign takes precedence/);assert.doesNotMatch(render([campaign]),/Default settings heading/)
  assert.match(render([{...campaign,enabled:false}]),/Default settings heading/)
  assert.match(render([]),/Explore Best Sellers/)
  assert.match(render([]),/royal-fusion-hero-poster/)
})
