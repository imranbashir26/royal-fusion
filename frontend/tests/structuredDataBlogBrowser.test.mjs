import assert from 'node:assert/strict'
import test from 'node:test'
import {blogPage,origin} from './support/blogBrowserHarness.mjs'
import {blogDocuments,canonicalOrigin} from './support/blogFixtures.mjs'

test('actual React Article graph follows native public data, survives rerender once and clears for noindex/missing/private routes',async t=>{
  const documents=blogDocuments();documents.find(row=>row._id==='post-b').noIndex=true
  const {page,state}=await blogPage(t,{documents})
  await page.goto(origin+'/blogs/fragrance-journal')
  await page.waitForFunction(()=>document.head.dataset.seoState==='ready'&&!!document.querySelector('#rf-route-structured-data'))
  const graph=await page.locator('#rf-route-structured-data').evaluate(script=>JSON.parse(script.textContent)),article=graph['@graph'].find(node=>node['@type']==='Article')
  assert.equal(article.url,canonicalOrigin+'/blogs/fragrance-journal');assert.equal(article.headline,'Fragrance journal')
  assert.equal(article.author.name,'Royal Fusion Editorial');assert.equal(article.dateModified,'2026-10-09T12:00:00.000Z')
  assert.match(article.image[0],/^https:\/\/cdn\.sanity\.io\/images\/6n1y88j4\/production\//)
  assert.equal(await page.locator('#rf-route-structured-data').count(),1)
  const reads=state.requests.length;await page.getByRole('button',{name:'Fixture rerender'}).click()
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  assert.equal(await page.locator('#rf-route-structured-data').count(),1);assert.equal(state.requests.length,reads)
  await page.getByRole('link',{name:'Fixture second article',exact:true}).click()
  await page.waitForFunction(()=>document.head.dataset.seoState==='ready'&&document.querySelector('meta[name=robots]')?.content==='noindex,follow')
  assert.equal(await page.locator('#rf-route-structured-data').count(),0)
  for(const path of ['/blogs/missing-article','/admin/login']){
    await page.evaluate(path=>{history.pushState({key:crypto.randomUUID(),idx:10},'',path);dispatchEvent(new PopStateEvent('popstate'))},path)
    await page.waitForFunction(()=>document.querySelector('meta[name=robots]')?.content.includes('noindex')&&!document.querySelector('#rf-route-structured-data'))
    assert.equal(await page.locator('script[data-rf-structured-data]').count(),0)
  }
})
