import assert from 'node:assert/strict'
import test from 'node:test'
import {createPackSchema,updatePackSchema} from '../schemas/testerCatalog.js'
import {TesterCatalogService} from '../services/testerCatalogService.js'

const product={name:'Discovery',slug:'discovery',sku:'RF-DISCOVERY',image:'/discovery.webp',scentFamily:'Woody'}
const create=definition=>({product,definition:{mode:'configurable',...definition}})

test('admin schema accepts configurable minimums 2, 3 and 5 with no business maximum',()=>{
  for(const minimumUnits of [2,3,5]) {
    assert.equal(createPackSchema.safeParse(create({minimumUnits,maximumUnits:null})).success,true)
    assert.equal(updatePackSchema.safeParse({product:{},definition:{minimumUnits},expectedRevision:'1',expectedDefinitionRevision:'2'}).success,true)
  }
  assert.equal(createPackSchema.safeParse(create({})).success,true,'legacy creation defaults to 2 in the existing writer')
  assert.equal(createPackSchema.safeParse(create({minimumUnits:5,maximumUnits:5})).success,true)
  assert.equal(createPackSchema.safeParse(create({minimumUnits:5,maximumUnits:6})).success,true)
})

test('admin schema rejects invalid minimums and impossible maximums; fixed rules stay intact',()=>{
  for(const minimumUnits of [null,0,1,-1,2.5,'3','',NaN,Infinity,2147483648]) {
    assert.equal(createPackSchema.safeParse(create({minimumUnits})).success,false,String(minimumUnits))
  }
  assert.equal(createPackSchema.safeParse(create({minimumUnits:5,maximumUnits:4})).success,false)
  assert.equal(updatePackSchema.safeParse({product:{},definition:{minimumUnits:5,maximumUnits:4},expectedRevision:'1',expectedDefinitionRevision:'2'}).success,false)
  const fixed={product,definition:{mode:'fixed',fixedRegularPrice:500}}
  assert.equal(createPackSchema.safeParse(fixed).success,true)
  assert.equal(createPackSchema.safeParse({...fixed,definition:{...fixed.definition,minimumUnits:3}}).success,false)
  assert.equal(createPackSchema.safeParse({...fixed,definition:{...fixed.definition,minimumUnits:null}}).success,true)
})

test('isolated save passes configured minimum to existing RPC, reloads it and retains revision guards',async()=>{
  const stored={id:'pack-fixture',mode:'configurable',minimumUnits:2,maximumUnits:null,fixedRegularPrice:null,fixedSalePrice:null,fixedSaleStartsAt:null,fixedSaleEndsAt:null,catalogRevision:'1',definitionRevision:'1'}
  const calls=[]
  const client={rpc:async(name,args)=>{
    calls.push({name,args})
    stored.minimumUnits=args.p_definition.minimumUnits
    stored.definitionRevision=String(Number(stored.definitionRevision)+1)
    return {data:{product:{id:stored.id}},error:null}
  }}
  const service=new TesterCatalogService(client,{error(){}},{saleScheduling:{assertAllowed:async()=>{}}})
  service.get=async()=>({...stored})
  const actor={userId:'admin-fixture',requestId:'minimum-fixture'}
  const save=minimumUnits=>service.save(stored.id,{product:{},definition:{minimumUnits},expectedRevision:stored.catalogRevision,expectedDefinitionRevision:stored.definitionRevision},actor)

  assert.equal((await save(3)).minimumUnits,3)
  assert.equal(calls[0].name,'save_tester_pack')
  assert.equal(calls[0].args.p_definition.minimumUnits,3)
  assert.equal(calls[0].args.p_expected_definition_revision,'1')
  assert.equal((await service.get(stored.id)).definitionRevision,'2')
  assert.equal((await save(5)).minimumUnits,5)
  assert.equal((await service.get(stored.id)).definitionRevision,'3')
  await assert.rejects(()=>service.save(stored.id,{product:{},definition:{minimumUnits:2},expectedRevision:'1',expectedDefinitionRevision:'1'},actor),{code:'CATALOG_STALE'})
  await assert.rejects(()=>service.save(stored.id,{product:{},definition:{minimumUnits:2,maximumUnits:1},expectedRevision:'1',expectedDefinitionRevision:'3'},actor),{code:'INVALID_REQUEST'})
  assert.equal(calls.length,2,'invalid and stale writes never reach the RPC')
})
