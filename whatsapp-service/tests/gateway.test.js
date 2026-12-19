import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { Gateway } from '../src/gateway.js'
import { gatewayConfig } from '../src/config.js'
import { sealAuth, openAuth } from '../src/auth-store.js'
import { formatOrder, normalizePhone } from '../src/format.js'
import { WhatsAppWorker } from '../src/worker.js'
import { createGatewayApp } from '../src/http.js'
import { DisconnectReason } from '@whiskeysockets/baileys'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const flush = () => new Promise(resolve => setImmediate(resolve))
const deferred = () => {
  let resolve
  const promise = new Promise(r => { resolve = r })
  return { promise, resolve }
}
function lifecycleFixture(t) {
  const f = { sockets: [], active: new Set(), maximumActive: 0, timers: [], clears: 0, saves: 0, checks: 0,
    ownership: async () => {}, clear: async () => {}, logout: async () => {}, factoryFailure: false }
  const store = { state: { creds: { registered: true } },
    assertOwnership: async () => { f.checks++; await f.ownership() },
    saveCreds: async () => { f.saves++ }, clear: async () => { f.clears++; await f.clear() } }
  f.gateway = new Gateway({ store, rpc: async () => {}, schedule: callback => { f.timers.push(callback) }, socketFactory: () => {
    if (f.factoryFailure) throw Error('PRIVATE_FACTORY_ERROR')
    const socket = { ev: new EventEmitter(), registeredAtCreation: store.state.creds.registered,
      user: { id: '12025550100:1@s.whatsapp.net' }, end: () => f.active.delete(socket), logout: () => f.logout() }
    f.sockets.push(socket); f.active.add(socket); f.maximumActive = Math.max(f.maximumActive, f.active.size)
    return socket
  } })
  f.store = store
  t.after(() => { f.gateway.halt(); assert.equal(f.active.size, 0) })
  return f
}
test('concurrent lifecycle regression serializes connect, reconnect, logout, disconnect and shutdown', async t => {
  await t.test('original two-Connect race acquires ownership once and creates exactly one socket', async t => {
    const f = lifecycleFixture(t), gate = deferred(); f.ownership = () => gate.promise
    const first = f.gateway.connect(), second = f.gateway.connect()
    await flush()
    assert.equal(f.checks, 1); assert.equal(f.gateway.status().state, 'connecting'); assert.equal(f.sockets.length, 0)
    gate.resolve(); await Promise.all([first, second])
    assert.equal(f.checks, 1); assert.equal(f.sockets.length, 1); assert.equal(f.maximumActive, 1)
  })
  await t.test('disconnect cancels an awaited open; following connect waits for auth clear', async t => {
    const f = lifecycleFixture(t), ownership = deferred(), clear = deferred()
    f.ownership = () => ownership.promise; f.clear = () => clear.promise
    const opening = f.gateway.connect(); await flush()
    const disconnecting = f.gateway.disconnect(), connecting = f.gateway.connect()
    ownership.resolve(); await flush()
    assert.equal(f.sockets.length, 0); assert.equal(f.clears, 1)
    clear.resolve(); await Promise.all([opening, disconnecting, connecting])
    assert.equal(f.sockets.length, 1); assert.equal(f.sockets[0].registeredAtCreation, false); assert.equal(f.maximumActive, 1)
  })
  await t.test('a queued connect is cancelled when disconnect precedes its first await', async t => {
    const f = lifecycleFixture(t)
    await Promise.all([f.gateway.connect(), f.gateway.disconnect()])
    assert.equal(f.sockets.length, 0); assert.equal(f.gateway.status().state, 'logout_unconfirmed')
    await f.gateway.connect(); assert.equal(f.sockets.length, 1)
  })
  await t.test('connect cannot replace a socket while remote logout is pending', async t => {
    const f = lifecycleFixture(t), logout = deferred(); await f.gateway.connect(); f.logout = () => logout.promise
    const disconnecting = f.gateway.disconnect(); await flush()
    const connecting = f.gateway.connect(); await flush()
    assert.equal(f.sockets.length, 1); assert.equal(f.active.size, 1)
    logout.resolve(); await Promise.all([disconnecting, connecting])
    assert.equal(f.sockets.length, 2); assert.equal(f.active.has(f.sockets[0]), false); assert.equal(f.maximumActive, 1)
  })
  for (const boundary of ['ownership', 'factory']) await t.test(`${boundary} failure releases lifecycle ownership and permits manual recovery`, async t => {
    const f = lifecycleFixture(t)
    if (boundary === 'ownership') f.ownership = async () => { throw Error('PRIVATE_OWNERSHIP_ERROR') }
    else f.factoryFailure = true
    await assert.rejects(f.gateway.connect(), error => error.message === 'GATEWAY_CONNECTION_UNAVAILABLE')
    assert.equal(f.gateway.status().state, 'disconnected'); assert.equal(f.active.size, 0)
    f.ownership = async () => {}; f.factoryFailure = false
    await f.gateway.connect(); assert.equal(f.sockets.length, 1); assert.equal(f.maximumActive, 1)
  })
  await t.test('manual connect fences an already-fired reconnect callback and stale socket events', async t => {
    const f = lifecycleFixture(t); await f.gateway.connect()
    const old = f.sockets[0]
    old.ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 408 } } } }); await flush()
    assert.equal(f.active.size, 0); assert.equal(f.timers.length, 1)
    const connecting = f.gateway.connect(); f.timers[0](); await connecting; await flush()
    old.ev.emit('connection.update', { connection: 'open' }); old.ev.emit('creds.update'); await flush()
    assert.equal(f.sockets.length, 2); assert.equal(f.maximumActive, 1); assert.equal(f.saves, 0)
    assert.equal(f.gateway.status().state, 'connecting')
    f.gateway.halt(); f.timers[0](); await flush(); assert.equal(f.sockets.length, 2)
  })
  await t.test('provider logout clears auth before fresh pairing can acquire the lifecycle', async t => {
    const f = lifecycleFixture(t), clear = deferred(); await f.gateway.connect(); f.clear = () => clear.promise
    f.sockets[0].ev.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: DisconnectReason.loggedOut } } } }); await flush()
    const connecting = f.gateway.connect(); await flush(); assert.equal(f.sockets.length, 1); assert.equal(f.active.size, 0)
    clear.resolve(); await connecting
    assert.equal(f.sockets[1].registeredAtCreation, false); assert.equal(f.maximumActive, 1)
  })
  await t.test('failed remote logout closes the old socket and releases the queue without clearing auth', async t => {
    const f = lifecycleFixture(t); await f.gateway.connect(); f.logout = async () => { throw Error('PRIVATE_LOGOUT_ERROR') }
    await assert.rejects(f.gateway.disconnect(), error => error.message === 'LOGOUT_UNCONFIRMED')
    assert.equal(f.gateway.status().state, 'logout_unconfirmed'); assert.equal(f.active.size, 0); assert.equal(f.clears, 0)
    assert.equal(f.store.state.creds.registered, true)
    await f.gateway.connect(); assert.equal(f.sockets.length, 2); assert.equal(f.maximumActive, 1)
  })
  await t.test('shutdown fences an in-flight ownership check and rejects future connects', async t => {
    const f = lifecycleFixture(t), gate = deferred(); f.ownership = () => gate.promise
    const opening = f.gateway.connect(); await flush(); f.gateway.halt(); gate.resolve(); await opening
    assert.equal(f.sockets.length, 0); assert.equal(f.gateway.status().state, 'disconnected')
    await assert.rejects(f.gateway.connect(), /GATEWAY_STOPPED/)
  })
  await t.test('shutdown immediately closes a socket whose remote logout is still pending', async t => {
    const f = lifecycleFixture(t), logout = deferred(); await f.gateway.connect(); f.logout = () => logout.promise
    const disconnecting = f.gateway.disconnect(); await flush(); assert.equal(f.active.size, 1)
    f.gateway.halt(); assert.equal(f.active.size, 0); assert.equal(f.gateway.status().state, 'disconnected')
    logout.resolve(); await disconnecting
    assert.equal(f.clears, 0); await assert.rejects(f.gateway.connect(), /GATEWAY_STOPPED/)
  })
})
test('startup errors regression never prints synthetic credentials and exits nonzero safely', async t => {
  const root = fileURLToPath(new URL('../../', import.meta.url)), entry = fileURLToPath(new URL('../src/index.js', import.meta.url))
  const base = {}
  for (const key of ['PATH', 'Path', 'SystemRoot', 'ComSpec', 'WINDIR', 'PATHEXT']) if (process.env[key]) base[key] = process.env[key]
  const password = 'WA019_SYNTHETIC_DATABASE_PASSWORD', secret = 'WA019_SYNTHETIC_GATEWAY_SECRET_1234567890', authKey = Buffer.alloc(32, 19).toString('base64'), serviceKey = 'WA019_SYNTHETIC_SERVICE_KEY'
  const configured = { ...base, WHATSAPP_GATEWAY_ENABLED: 'true', WHATSAPP_GATEWAY_SECRET: secret, WHATSAPP_AUTH_KEY_BASE64: authKey,
    WHATSAPP_AUTH_DATABASE_URL: `postgres://fixture:${password}@database.invalid/fixture`, SUPABASE_URL: 'https://fixture.invalid', SUPABASE_SERVICE_ROLE_KEY: serviceKey }
  for (const [name, patch, code] of [
    ['original malformed database URL', { WHATSAPP_AUTH_DATABASE_URL: `postgres://fixture:${password}@localhost:notaport/fixture` }, 'DATABASE_URL_INVALID'],
    ['invalid database protocol', { WHATSAPP_AUTH_DATABASE_URL: `https://fixture:${password}@database.invalid/fixture` }, 'DATABASE_URL_INVALID'],
    ['unsafe database TLS override', { WHATSAPP_AUTH_DATABASE_URL: configured.WHATSAPP_AUTH_DATABASE_URL + '?sslmode=no-verify' }, 'DATABASE_TLS_INVALID'],
    ['invalid authentication key', { WHATSAPP_AUTH_KEY_BASE64: 'WA019_SYNTHETIC_INVALID_AUTH_KEY' }, 'AUTH_KEY_INVALID'],
    ['invalid port', { WHATSAPP_GATEWAY_PORT: 'WA019_SYNTHETIC_INVALID_PORT' }, 'PORT_INVALID'],
  ]) await t.test(name, () => {
    const env = { ...configured, ...patch }
    const child = spawnSync(process.execPath, [entry], { cwd: root, env, encoding: 'utf8', windowsHide: true, timeout: 15000 })
    assert.equal(child.error, undefined); assert.equal(child.signal, null); assert.equal(child.status, 1)
    assert.equal(child.stdout, '')
    assert.match(child.stderr, new RegExp(`^WhatsApp gateway startup failed \\[configuration: ${code}\\]\\. Check private configuration, database availability and session ownership\\.\\r?\\n$`))
    for (const value of [password, secret, authKey, serviceKey, env.WHATSAPP_AUTH_DATABASE_URL, ...Object.values(patch)]) assert.equal((child.stdout + child.stderr).includes(value), false, 'Sensitive input must never appear in startup output')
    assert(!child.stderr.includes('file://')); assert(!child.stderr.includes('TypeError'))
  })
  await t.test('disabled startup ignores invalid private configuration without connecting', () => {
    const child = spawnSync(process.execPath, [entry], { cwd: root, env: { ...configured, WHATSAPP_GATEWAY_ENABLED: 'false', WHATSAPP_AUTH_DATABASE_URL: 'invalid' }, encoding: 'utf8', windowsHide: true, timeout: 15000 })
    assert.equal(child.error, undefined); assert.equal(child.status, 0); assert.equal(child.stderr, '')
    assert.equal(child.stdout.trim(), 'WhatsApp gateway disabled.')
  })
})
test('disabled configuration and worker perform no network or storage work', async () => {
  assert.deepEqual(gatewayConfig({}), { enabled:false })
  assert.throws(()=>gatewayConfig({WHATSAPP_GATEWAY_ENABLED:'true'}))
  let calls=0;await new WhatsAppWorker({rpc:()=>calls++,transport:{}}).cycle();assert.equal(calls,0)
})
test('remote database TLS cannot be weakened through URL query options',()=>{
  const env={WHATSAPP_GATEWAY_ENABLED:'true',WHATSAPP_GATEWAY_SECRET:'s'.repeat(32),WHATSAPP_AUTH_KEY_BASE64:Buffer.alloc(32,1).toString('base64'),WHATSAPP_AUTH_DATABASE_URL:'postgres://fixture:fixture@db.example.invalid/fixture',SUPABASE_URL:'https://fixture.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture'}
  assert.equal(gatewayConfig(env).ssl.rejectUnauthorized,true)
  assert.throws(()=>gatewayConfig({...env,WHATSAPP_AUTH_DATABASE_URL:env.WHATSAPP_AUTH_DATABASE_URL+'?sslmode=no-verify'}))
})
test('auth envelope restores Buffer data and rejects wrong key/name or changed data',()=>{
  const key=Buffer.alloc(32,19),value={privateKey:Buffer.from('FIXTURE_ONLY')},sealed=sealAuth(key,'session:a',value)
  assert.deepEqual(openAuth(key,'session:a',sealed),value)
  assert(!JSON.stringify(sealed).includes('FIXTURE_ONLY'))
  assert.throws(()=>openAuth(key,'session:b',sealed));assert.throws(()=>openAuth(Buffer.alloc(32,20),'session:a',sealed))
  assert.throws(()=>openAuth(key,'session:a',{...sealed,tag:Buffer.alloc(16).toString('base64')}))
})
test('bounded formatter retains saved total/payment/delivery and excludes non-whitelisted fields',()=>{
  const snapshot={order:{order_number:'RF-FIXTURE',created_at:'2026-12-19T00:00:00Z',customer_name:'Fixture',customer_phone:'+1 (202) 555-0100',total:'4321.25',currency:'PKR',payment_method:'Bank Transfer',shipping_address:'Fictional address',shipping_city:'Fixture City',shipping_province:'Fixture Province',claim_code:'SECRET'},items:Array.from({length:100},(_,i)=>({product_name:'Perfume '+i+'x'.repeat(150),quantity:2,size:'50 ml',components:[]}))}
  const r=formatOrder(snapshot)
  assert(r.text.length<=4000);assert(r.text.includes('PKR 4321.25'));assert(r.text.includes('more product/component lines'));assert(r.text.includes('not payment verification'));assert(r.text.includes('Fictional address'));assert(!r.text.includes('SECRET'))
  assert.equal(normalizePhone('0300-1234567'),'923001234567');assert.equal(normalizePhone('0012025550100'),'12025550100')
  assert.throws(()=>normalizePhone('abc+12025550100'));assert.throws(()=>formatOrder({...snapshot,order:{...snapshot.order,total:'NaN'}}))
})
test('simulated QR, bounded reconnect, restoration, logout and fresh pairing without provider sockets',async()=>{
  const sockets=[],scheduled=[];let clears=0,saves=0
  const store={state:{creds:{registered:true}},assertOwnership:async()=>{},saveCreds:async()=>saves++,clear:async()=>clears++}
  const gateway=new Gateway({store,rpc:async()=>{},qrEncoder:async()=> 'data:image/png;base64,RklYVFVSRQ==',schedule:fn=>{scheduled.push(fn);return 0},socketFactory:()=>{
    const s={ev:new EventEmitter(),user:{id:'12025550100:1@s.whatsapp.net'},end(){},logout:async()=>{}};sockets.push(s);return s
  }})
  await gateway.connect();assert.equal(sockets.length,1)
  sockets[0].ev.emit('connection.update',{qr:'PRIVATE_QR'});await flush();assert.equal(gateway.status().state,'pairing');assert((await gateway.qr()).image)
  assert(!JSON.stringify(gateway.status()).includes('PRIVATE_QR'))
  sockets[0].ev.emit('connection.update',{connection:'open'});await flush();assert.equal(gateway.status().number,'12025550100');assert.equal((await gateway.qr()).image,null);assert(saves>0)
  for(let i=0;i<6;i++){
    sockets.at(-1).ev.emit('connection.update',{connection:'close',lastDisconnect:{error:{output:{statusCode:408}}}});await flush()
    if(i<5){scheduled.shift()();await flush()}
  }
  assert.equal(scheduled.length,0);assert.equal(gateway.status().state,'disconnected');assert.equal(gateway.status().reconnects,5)
  await gateway.connect();sockets.at(-1).ev.emit('connection.update',{connection:'close',lastDisconnect:{error:{output:{statusCode:DisconnectReason.loggedOut}}}});await flush()
  assert.equal(clears,1);assert.equal(gateway.status().state,'logged_out');assert.equal(store.state.creds.registered,false)
  await gateway.connect();assert.equal(gateway.status().state,'connecting');await gateway.disconnect();assert.equal(clears,2)
})
test('server acknowledgements do not become delivery; only matching outgoing receipt evidence is forwarded',async()=>{
  const calls=[],sock={ev:new EventEmitter(),end(){}}
  const gateway=new Gateway({store:{state:{creds:{}},assertOwnership:async()=>{}},rpc:async(...args)=>calls.push(args),socketFactory:()=>sock})
  await gateway.connect()
  const key={id:'fixture',remoteJid:'12025550100@s.whatsapp.net',fromMe:true}
  sock.ev.emit('messages.update',[{key,update:{status:2}}]);await flush();assert.equal(calls.length,0)
  sock.ev.emit('messages.update',[{key:{...key,fromMe:false},update:{status:3}}]);await flush();assert.equal(calls.length,0)
  sock.ev.emit('messages.update',[{key,update:{status:3}}]);await flush();assert.equal(calls[0][3].evidence,'delivery')
  gateway.halt()
})
test('private HTTP gateway rejects missing secrets/Origin, bounds payloads and sanitizes errors',async t=>{
  const secret='fixture_secret_'.repeat(3)
  const gateway={status:()=>({state:'disconnected',number:null,reconnects:0}),connect:async()=>{throw Error('PRIVATE_SESSION_DATA')}}
  const app=createGatewayApp({gateway,secret}),server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)))
  const base='http://127.0.0.1:'+server.address().port,auth={Authorization:'Bearer '+secret}
  assert.equal((await fetch(base+'/status')).status,401)
  assert.equal((await fetch(base+'/status',{headers:{...auth,Origin:'https://fixture.invalid'}})).status,401)
  assert.equal((await fetch(base+'/status',{headers:auth})).status,200)
  const response=await fetch(base+'/operation',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({operation:'connect'})})
  assert.equal(response.status,503);assert(!(await response.text()).includes('PRIVATE_SESSION_DATA'));assert.equal(response.headers.get('cache-control'),'private, no-store')
  assert.equal((await fetch(base+'/operation',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({operation:'connect',text:'arbitrary'})})).status,400)
  assert.equal((await fetch(base+'/operation',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:'x'.repeat(2048)})).status,413)
  let limited=false
  for(let i=0;i<65;i++){const r=await fetch(base+'/status',{headers:auth});if(r.status===429){limited=true;break}}
  assert.equal(limited,true)
})
