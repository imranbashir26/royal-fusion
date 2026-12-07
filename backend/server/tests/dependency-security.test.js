import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import express from 'express'
import {gzipSync} from 'node:zlib'
import {z} from 'zod'
import {createRedactedErrorHandler,requestContext} from '../middleware/authSecurity.js'

const require = createRequire(import.meta.url)
const proxyAddress = require('proxy-addr')
const { parse, quote } = require('shell-quote')
const qs = require('qs')
const { Address4, Address6 } = require('ip-address')

test('mapped IPv6 trust prefixes cannot accidentally trust unrelated IPv4 clients', () => {
  for (const prefix of ['::ffff:10.0.0.0/8', '::/1']) {
    const trust = proxyAddress.compile(prefix)
    assert.equal(trust('203.0.113.9'), false, prefix)
    assert.equal(trust('10.1.2.3'), false, prefix)
  }
  const intended = proxyAddress.compile('::ffff:10.0.0.0/104')
  assert.equal(intended('10.1.2.3'), true)
  assert.equal(intended('::ffff:10.1.2.3'), true)
  assert.equal(intended('203.0.113.9'), false)
})

test('Express default and existing numeric one-hop trust retain their client-IP contracts', () => {
  const app = express()
  const request = { connection: { remoteAddress: '10.0.0.2' }, headers: { 'x-forwarded-for': '203.0.113.1, 198.51.100.24' } }
  assert.equal(proxyAddress(request, app.get('trust proxy fn')), '10.0.0.2')
  app.set('trust proxy', 1)
  assert.equal(proxyAddress(request, app.get('trust proxy fn')), '198.51.100.24')
  assert.deepEqual(proxyAddress.all(request, app.get('trust proxy fn')), ['10.0.0.2', '198.51.100.24'])
})

test('shell quoting rejects line terminators after a comment without executing a command', () => {
  assert.throws(() => quote(['echo', 'ok', { comment: 'fixture' }, 'value\ninjected;#']), /line terminators/)
  const command = ['npm', 'run', 'dev:backend']
  assert.deepEqual(parse(quote(command)), command)
})

test('query-string round trips do not invoke an attacker-supplied constructor.isBuffer', () => {
  const hostile = qs.parse('constructor[isBuffer]=true', { plainObjects: true })
  assert.equal(qs.stringify(hostile), 'constructor%5BisBuffer%5D=true')
  assert.equal(qs.parse('page=1&search=oud').search, 'oud')
})

test('IP parsing rejects ambiguous IPv4 octets and oversized IPv6 input safely', () => {
  assert.throws(() => new Address4('010.0.0.1'), /leading zeroes/)
  assert.equal(new Address4('10.0.0.1').correctForm(), '10.0.0.1')
  assert.throws(() => new Address6('!'.repeat(10000)), error => error.name === 'AddressError' && error.message.length < 128 && error.parseMessage === undefined)
})

test('oversized constrained collections reject before visiting elements or expanding validation errors',async()=>{
 let visits=0
 const member=z.string().superRefine(()=>{visits++}),schema=z.array(member).max(2)
 const result=schema.safeParse(Array(10000).fill('fixture'))
 assert.equal(result.success,false);assert.equal(visits,0)
 assert.equal(result.error.issues.length,1);assert.equal(result.error.issues[0].code,'too_big')
 const asyncResult=await schema.safeParseAsync(Array(10000).fill('fixture'))
 assert.equal(asyncResult.success,false);assert.equal(visits,0);assert.equal(asyncResult.error.issues.length,1)
 assert.deepEqual(schema.parse(['allowed']),['allowed']);assert.equal(visits,1)
})

test('updated JSON parser retains gzip support, bounds expanded bodies and recovers after corrupt compression',async t=>{
 const app=express();app.use(requestContext,express.json({limit:'1kb'}))
 app.post('/fixture',(req,res)=>res.json({name:req.body.name}));app.get('/health',(_req,res)=>res.json({ok:true}))
 app.use(createRedactedErrorHandler({error(){}}))
 const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve))
 t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
 const base=`http://127.0.0.1:${server.address().port}`
 const send=body=>fetch(base+'/fixture',{method:'POST',headers:{'Content-Type':'application/json','Content-Encoding':'gzip'},body})
 const valid=await send(gzipSync(JSON.stringify({name:'fixture'})))
 assert.equal(valid.status,200);assert.deepEqual(await valid.json(),{name:'fixture'})
 const oversized=await send(gzipSync(JSON.stringify({name:'x'.repeat(5000)})))
 assert.equal(oversized.status,413);assert.match(oversized.headers.get('cache-control'),/no-store/)
 const invalid=await send(Buffer.concat([gzipSync('{}'),Buffer.from('invalid trailer')]))
 assert.equal(invalid.status,400);assert.equal((await invalid.json()).message,'The request could not be completed.')
 assert.equal((await fetch(base+'/health')).status,200)
})

test('comma-format query serialization tolerates a non-callable own toString without process failure',()=>{
 const result=qs.stringify({value:[{toString:'fixture'}]},{arrayFormat:'comma'})
 assert.equal(typeof result,'string')
})
