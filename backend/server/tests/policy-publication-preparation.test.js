import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {parse,evaluate} from 'groq-js'
import {policyPages,policyRelease} from '../../../shared/policyPages.js'
import {seoDiscoveryRelease} from '../../../shared/seoDiscoveryRelease.js'
import {policyMetadata} from '../../../shared/metadataPolicy.js'
import {createPolicyPublicService,policyDocument} from '../services/policySource.js'
import {generateSiteSitemap} from '../services/siteDiscovery.js'
import {createSiteDiscoveryLoader} from '../services/siteDiscoverySource.js'
import {publicPrototypeSettings} from '../utils/publicStorefrontSettings.js'
import express from 'express'
import {createPublicPoliciesV1Router} from '../routes/policiesV1.js'
import {createPolicyEditorialService} from '../services/policySource.js'
import {blockExternalBlogTestNetwork} from './support/sanityBlogFixtures.js'
let network
before(()=>{network=blockExternalBlogTestNetwork()});after(()=>{network.restore();assert.deepEqual(network.attempts,[])})
const origin='https://royalfusion.vercel.app',environment={CLIENT_ORIGIN:origin}
const body=[{_type:'block',_key:'text',style:'normal',children:[{_type:'span',_key:'one',marks:[],text:'Isolated fixture policy.'}],markDefs:[]}]
const documents=()=>policyPages.map(page=>({_id:page.id,_type:'policyPage',route:page.path,title:page.title,_rev:'fixture',_updatedAt:'2026-12-01T10:00:00Z',effectiveDate:'2026-12-01',body:structuredClone(body)}))
const empty=()=>({products:[],packs:[],articles:[],seo:[]})
function service(records=documents(),reject=false){
 const calls=[]
 return {calls,source:createPolicyPublicService({environment,clientFactory:config=>{
  assert.equal(config.token,undefined);assert.equal(config.perspective,'published');assert.equal(config.useCdn,false)
  return {fetch:async(query,params,options)=>{calls.push(query);assert.equal(options.perspective,'published');assert.equal(options.useCdn,false)
   if(reject)throw Error('PRIVATE');return (await evaluate(parse(query,{params}),{dataset:records,params})).get()}}
 }})}
}
const cms=async source=>({...empty(),policySource:'cms',policies:await source.snapshotPublished()})

test('one bounded published snapshot excludes native drafts/releases and preserves exact canonical identities',async()=>{
 const records=documents();records.push({...records[0],_id:'drafts.policy.privacy-policy',title:'PRIVATE DRAFT'}, {...records[0],_id:'versions.release.policy.privacy-policy'})
 const fixture=service(records),snapshot=await cms(fixture.source)
 assert.equal(fixture.calls.length,1);assert.equal(snapshot.policies.length,4)
 const xml=generateSiteSitemap(snapshot,{policyCmsDelivery:true})
 for(const page of policyPages){assert(xml.includes('<loc>'+origin+page.path+'</loc><lastmod>2026-12-01T10:00:00.000Z</lastmod>'))}
 assert.doesNotMatch(xml,/PRIVATE|drafts|versions|Isolated fixture/)
 assert.equal((xml.match(/<loc>/g)||[]).length,11)
})

test('missing, unpublished, malformed and unavailable CMS policies fail the complete snapshot without static substitution',async()=>{
 const variants=[[],documents().slice(1),documents().map((d,i)=>i?d:{...d,_id:'drafts.'+d._id}),
  documents().map((d,i)=>i?d:{...d,_id:'unexpected-id'}),documents().map((d,i)=>i?d:{...d,route:'/terms'}),
  [...documents(),documents()[0]],documents().map((d,i)=>i?d:{...d,effectiveDate:null}),
  documents().map((d,i)=>i?d:{...d,body:[{_type:'html',html:'PRIVATE'}]}),documents().map((d,i)=>i?d:{...d,_updatedAt:'bad'})]
 for(const records of variants)await assert.rejects(service(records).source.snapshotPublished())
 await assert.rejects(service(documents(),true).source.snapshotPublished(),error=>!error.message.includes('PRIVATE'))
 assert.throws(()=>generateSiteSitemap(empty(),{policyCmsDelivery:true}))
})

test('generator revalidates CMS identity, source, canonical and complete bodies; honors existing noindex eligibility',async()=>{
 const snapshot=await cms(service().source)
 for(const mutate of [s=>{s.policySource='static'},s=>{s.policies.pop()},s=>{s.policies[0].id='drafts.policy.privacy-policy'},
  s=>{s.policies[0].canonicalUrl='https://evil.invalid/privacy-policy'},s=>{s.policies[0].key='wrong'},
  s=>{s.policies[0].body=[]},s=>{s.policies[0].revision=''},s=>{s.policies[0].updatedAt=null}]){
  const bad=structuredClone(snapshot);mutate(bad);assert.throws(()=>generateSiteSitemap(bad,{policyCmsDelivery:true}))
 }
 snapshot.seo=[{slug:'/privacy-policy',active:true,robots:'noindex,follow'}]
 assert.doesNotMatch(generateSiteSitemap(snapshot,{policyCmsDelivery:true}),/<loc>https:\/\/royalfusion.vercel.app\/privacy-policy/)
})

test('disabled delivery preserves byte-identical static policy behavior and makes no policy read',async()=>{
 let policyReads=0
 const client={from(){const q={};for(const method of ['select','eq','in','order','range'])q[method]=()=>q
  q.abortSignal=async()=>({data:[],count:0,error:null});return q}}
 const options={client,blogs:{snapshotSummaries:async()=>[]},policies:{snapshotPublished:async()=>{policyReads++;throw Error('unavailable')}}}
 const loader=createSiteDiscoveryLoader({...options,policyCmsDelivery:false})
 assert.equal(generateSiteSitemap(await loader(new AbortController().signal)),generateSiteSitemap(empty()))
 assert.equal(policyReads,0)
 await assert.rejects(createSiteDiscoveryLoader({...options,policyCmsDelivery:true})(new AbortController().signal))
 assert.equal(policyReads,1)
 const successful=createSiteDiscoveryLoader({...options,policies:service().source,policyCmsDelivery:true})
 assert.match(generateSiteSitemap(await successful(new AbortController().signal),{policyCmsDelivery:true}),/<lastmod>/)
})

test('approved retention is consistent in Markdown and Portable Text, with no dates or deletion automation',async()=>{
 const root=new URL('../../../',import.meta.url),base=new URL('docs/policy-content-review/revised/',root)
 const md=await readFile(new URL('privacy-policy.md',base),'utf8'),proposal=JSON.parse(await readFile(new URL('sanity-content.proposed.json',base),'utf8'))
 assert.equal(proposal.review.retentionPolicyApproved,true);assert.equal(proposal.review.contentDecisionsFinalized,true)
 for(const doc of proposal.proposedDocuments){
  assert(!Object.hasOwn(doc,'effectiveDate'));assert(!Object.hasOwn(doc,'_rev'));assert(!Object.hasOwn(doc,'_updatedAt'))
  policyDocument({...doc,_rev:'fixture-only',_updatedAt:'2026-12-01T00:00:00Z',effectiveDate:'2026-12-01'},doc._id.replace('drafts.policy.',''))
 }
 const text=proposal.proposedDocuments[0].body.flatMap(b=>b.children?.map(c=>c.text)||[]).join(' ')
 for(const wording of ['6 years after the relevant tax period','While active, subject to legitimate deletion requests','2 years after resolution','Until resolved and applicable retention obligations are satisfied','No automated deletion process is implemented']){
  assert(md.includes(wording));assert(text.includes(wording))
 }
 assert.doesNotMatch(md,/This draft does not specify a retention period/)
})

test('staged copy targets current sources/hashes and legacy suppression leaves historical records unchanged',async()=>{
 const root=new URL('../../../',import.meta.url),proposal=JSON.parse(await readFile(new URL('docs/policy-content-review/revised/coordinated-content-corrections.proposed.json',root),'utf8'))
 assert.equal(proposal.status,'prepared-not-applied')
 // Private prototype data is recovery evidence, never a CI artifact. The synthetic
 // legacy projection below verifies suppression and exact historical preservation.
 assert.deepEqual(proposal.privateRecoverySourceHashes,{'backend/server/data/db.json':'61664cd58cb95e73239db3e2e1446460910f396481ec494c14f03bd370f522b1'})
 for(const [path,hash]of Object.entries(proposal.preparationSourceHashes))assert.equal(createHash('sha256').update((await readFile(new URL(path,root),'utf8')).replaceAll('\r\n','\n')).digest('hex'),hash)
 for(const correction of proposal.corrections){
  assert((await readFile(new URL(correction.source,root),'utf8')).includes(correction.expectedCurrentText))
  if(correction.source.endsWith('ProductDetailsPage.tsx'))assert.equal(correction.proposedText,'See our Returns, Refunds & Exchanges Policy for eligibility and conditions.')
  else assert(correction.proposedText.includes('98%')||correction.proposedText.includes('5,000 or more after discounts, excluding delivery charges'))
  if(correction.source.endsWith('faqs.ts'))assert(correction.proposedText.includes('perfumes and attars'))
  if(correction.selector.includes('policyMetadata')){assert.equal(correction.source,'shared/metadataPolicy.js');assert(correction.proposedText.length<=160)}
 }
 // Existing public wording remains held; only the proposal is revised.
 assert(policyMetadata['/shipping-policy'].description.includes('strictly over'))
 assert(policyMetadata['/returns-refunds'].description.includes('97–98%'))
 const legacy={shipping:{returnPolicyText:proposal.legacyRetirement.expectedCurrentText,defaultShippingFee:250},editablePages:[{slug:'return-policy',content:proposal.legacyRetirement.expectedCurrentText},{slug:'other',content:'Keep'}]}
 const original=JSON.stringify(legacy),publicView={...publicPrototypeSettings(legacy),editablePages:structuredClone(legacy.editablePages)}
 for(const rule of proposal.legacyRetirement.projectionRules){if(rule.action==='omit-from-public-projection')delete publicView.shipping.returnPolicyText
  else if(rule.action==='exclude-slug')publicView.editablePages=publicView.editablePages.filter(p=>p.slug!==rule.slug);else assert.fail('Unknown staged rule')}
 assert(!JSON.stringify(publicView).includes('7-day'));assert.equal(JSON.stringify(legacy),original);assert.equal(publicView.shipping.defaultShippingFee,250)
 assert.deepEqual(policyRelease,{studioEditingEnabled:true,publicDeliveryEnabled:false});assert.deepEqual(seoDiscoveryRelease,{sitemap:false,robots:false})
})

test('local acceptance: approved dated policies compose public HTTP, private previews, sitemap and staged legacy projection without source changes',async t=>{
 const root=new URL('../../../',import.meta.url),base=new URL('docs/policy-content-review/revised/',root)
 const approved=JSON.parse(await readFile(new URL('sanity-content.proposed.json',base),'utf8')).proposedDocuments
 const copy=JSON.parse(await readFile(new URL('coordinated-content-corrections.proposed.json',base),'utf8'))
 const published=approved.map((d,i)=>({...structuredClone(d),_id:d._id.slice(7),_rev:'fixture-published-'+i,effectiveDate:'2030-01-15',_updatedAt:'2030-01-15T05:00:00Z'}))
 const drafts=published.map(d=>({...structuredClone(d),_id:'drafts.'+d._id,_rev:'private-fixture',body:[...d.body,{...structuredClone(body[0]),_key:'private-fixture',children:[{_type:'span',_key:'text',marks:[],text:'PRIVATE DATED CONTENT'}]}]}))
 const records=[...published,...drafts],source=service(records).source
 const editorial=createPolicyEditorialService({environment:{...environment,SANITY_STUDIO_URL:'http://127.0.0.1:3333'},readerFactory:()=>({policySnapshot:async()=>({total:8,documents:records})})})
 const app=express();app.use('/policies',createPublicPoliciesV1Router({enabled:true,sourceFactory:()=>source}))
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)))
 for(const page of policyPages){
  const response=await fetch(`http://127.0.0.1:${server.address().port}/policies/${page.key}`)
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store')
  const result=(await response.json()).data;assert.equal(result.effectiveDate,'2030-01-15')
  assert.equal(result.canonicalUrl,origin+page.path);assert.deepEqual(result.body,published.find(d=>d._id===page.id).body)
  assert(!JSON.stringify(result).includes('PRIVATE DATED CONTENT'))
  const preview=await editorial.preview(page.key);assert.equal(preview.effectiveDate,'2030-01-15');assert(JSON.stringify(preview.body).includes('PRIVATE DATED CONTENT'))
 }
 const snapshot={...empty(),policySource:'cms',policies:await source.snapshotPublished()}
 const xml=generateSiteSitemap(snapshot,{policyCmsDelivery:true})
 assert.equal((xml.match(/<loc>/g)||[]).length,11)
 for(const page of policyPages)assert(xml.includes(`<loc>${origin+page.path}</loc><lastmod>2030-01-15T05:00:00.000Z</lastmod>`))
 // Execute transformed *copies* of the actual projection source. Nothing is saved
 // to application modules or the JSON database; unrelated fields remain intact.
 const legacy={products:[],categories:[],blogs:[],reviews:[],banners:[],settings:{brandName:'Royal Fusion'},homepage:{preserve:'yes'},seo:[],payments:[],shipping:{defaultShippingFee:200,freeShippingAbove:5000,returnPolicyText:copy.legacyRetirement.expectedCurrentText},editablePages:[{slug:'return-policy',status:'Published',content:copy.legacyRetirement.expectedCurrentText},{slug:'keep',status:'Published',content:'Keep'}]}
 const original=JSON.stringify(legacy)
 const settingsSource=await readFile(new URL('backend/server/utils/publicStorefrontSettings.js',root),'utf8')
 const target="'shippingPolicyText', 'returnPolicyText',";assert.equal(settingsSource.split(target).length,2)
 const stagedSettings=await import('data:text/javascript,'+encodeURIComponent(settingsSource.replace(target,"'shippingPolicyText',")))
 const routeSource=await readFile(new URL('backend/server/routes/public.js',root),'utf8')
 const expression=routeSource.match(/res\.json\((\{[\s\S]*?\n    \})\)/)?.[1];assert(expression)
 const old="db.editablePages.filter((page) => page.status === 'Published')";assert.equal(expression.split(old).length,2)
 const project=new Function('db','publicSettings','isNormalJsonProduct','return ('+expression.replace(old,"db.editablePages.filter((page) => page.status === 'Published' && page.slug !== 'return-policy')")+')')
 const result=project(legacy,stagedSettings.publicPrototypeSettings(legacy),()=>true)
 assert(!JSON.stringify(result).includes('7-day'));assert.equal(result.editablePages.length,1);assert.equal(result.shipping.defaultShippingFee,200);assert.equal(result.shipping.freeShippingAbove,5000);assert.deepEqual(result.homepage,legacy.homepage)
 assert.equal(JSON.stringify(legacy),original)
 assert.deepEqual(policyRelease,{studioEditingEnabled:true,publicDeliveryEnabled:false});assert.deepEqual(seoDiscoveryRelease,{sitemap:false,robots:false})
})
