import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { spawn } from 'node:child_process'
import { supervise } from '../container-supervisor.mjs'

function fixture(enabled = true) {
  const children=[], pending=new Map(), delays=[], exits=[], logs=[]
  let sequence=0
  const timers={setTimeout(fn,ms){const id=++sequence;pending.set(id,fn);delays.push(ms);return id},clearTimeout(id){pending.delete(id)}}
  const env={WHATSAPP_GATEWAY_ENABLED:String(enabled),WHATSAPP_WORKER_ENABLED:'false',
    WHATSAPP_AUTH_KEY_BASE64:'synthetic-key',WHATSAPP_AUTH_DATABASE_URL:'synthetic-db',
    AUTH_CSRF_SECRET:'synthetic-api-only',WHATSAPP_GATEWAY_SECRET:'synthetic-bearer',WHATSAPP_GATEWAY_PORT:'9999'}
  const launch=(exe,args,options)=>{
    const child=new EventEmitter();child.signals=[];child.kill=s=>child.signals.push(s)
    children.push({child,exe,args,options});return child
  }
  const supervisor=supervise({env,launch,timers,finish:c=>exits.push(c),log:s=>logs.push(s)})
  return {children,pending,delays,exits,logs,supervisor,tick(){const [id,fn]=pending.entries().next().value;pending.delete(id);fn()}}
}
test('disabled gateway starts only API and strips auth-store secrets',()=>{
  const f=fixture(false);assert.equal(f.children.length,1)
  assert.equal(f.children[0].options.env.WHATSAPP_AUTH_DATABASE_URL,undefined)
  assert.equal(f.children[0].options.env.WHATSAPP_AUTH_KEY_BASE64,undefined)
  f.supervisor.stop();f.children[0].child.emit('close',0)
  assert.deepEqual(f.exits,[0]);assert.equal(f.pending.size,0)
})
test('gateway crash recovery is finite, sanitized and never stops the API',()=>{
  const f=fixture();const api=f.children[0].child
  assert.equal(f.children[1].options.env.AUTH_CSRF_SECRET,undefined)
  assert.equal(f.children[1].options.env.WHATSAPP_GATEWAY_PORT,'4188')
  assert.equal(f.children[1].options.env.WHATSAPP_WORKER_ENABLED,'false')
  for(let i=0;i<9;i++){
    f.children.at(-1).child.emit('close',1)
    if(i<8)f.tick()
  }
  assert.deepEqual(f.delays,[1000,2000,4000,8000,16000,30000,30000,30000])
  assert.equal(f.pending.size,0);assert.deepEqual(api.signals,[]);assert.deepEqual(f.exits,[])
  assert.ok(f.logs.at(-1).includes('recovery exhausted'))
})
test('API crash stops gateway; SIGTERM drain precedes bounded SIGKILL',()=>{
  const f=fixture();f.children[0].child.emit('close',1)
  assert.deepEqual(f.children[1].child.signals,['SIGTERM']);assert.deepEqual(f.exits,[])
  f.tick();assert.deepEqual(f.children[1].child.signals,['SIGTERM','SIGKILL'])
  f.children[1].child.emit('close',null);assert.deepEqual(f.exits,[1])
})
test('shutdown cancels scheduled gateway restart and waits for children',()=>{
  const f=fixture();f.children[1].child.emit('close',1)
  f.supervisor.stop();f.supervisor.stop()
  assert.equal(f.pending.size,1)
  f.children[0].child.emit('close',0)
  assert.equal(f.pending.size,0);assert.deepEqual(f.exits,[0]);assert.equal(f.children.length,2)
})
test('spawn error followed by close recovers optional gateway',()=>{
  const f=fixture();f.children[1].child.emit('error',Error('SYNTHETIC_SECRET'));f.children[1].child.emit('close',-2)
  f.tick();assert.equal(f.children.length,3)
  assert.ok(!f.logs.join('').includes('SYNTHETIC_SECRET'))
})

test('real child gateway failure leaves API alive; supervisor drains remaining child', {timeout:10000},async t=>{
  const children=[],ready=[]
  let finished
  const completion=new Promise(resolve=>{finished=resolve})
  const supervisor=supervise({env:{WHATSAPP_GATEWAY_ENABLED:'true'},log:()=>{},finish:finished,
    launch:()=>{
      const child=spawn(process.execPath,['--input-type=module','-e',`
        const timer=setInterval(()=>{},1000);
        process.on('SIGTERM',()=>{clearInterval(timer);process.disconnect()});
        process.on('message',()=>process.exit(1));process.send('ready');
      `],{stdio:['ignore','ignore','ignore','ipc']})
      children.push(child);ready.push(new Promise(resolve=>child.once('message',resolve)))
      return child
    }})
  t.after(()=>{supervisor.stop();for(const child of children)if(child.exitCode===null)child.kill('SIGKILL')})
  await Promise.all(ready)
  const crashed=new Promise(resolve=>children[1].once('close',resolve))
  children[1].send('crash');await crashed
  assert.equal(children[0].exitCode,null)
  supervisor.stop();assert.equal(await completion,0)
  // Windows implements kill(SIGTERM) as termination, without a JS signal handler.
  if(process.platform==='win32')assert.equal(children[0].signalCode,'SIGTERM')
  else assert.equal(children[0].exitCode,0)
})
