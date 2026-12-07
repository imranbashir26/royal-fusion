// Owned loopback PostgreSQL 17 cluster only. No dotenv/application/remote config.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import {randomUUID,createHash} from 'node:crypto'
import {execFileSync,spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const args=process.argv.slice(2),bin=args[args.indexOf('--pg-bin')+1]
if(args.length!==2||args[0]!=='--pg-bin'||!bin)throw Error('Use --pg-bin with existing PostgreSQL 17 binaries')
const suffix=process.platform==='win32'?'.exe':'',root=fileURLToPath(new URL('../../..',import.meta.url))
const output=fs.mkdtempSync(path.join(os.tmpdir(),'rf-seo015-disposable-')),cluster=path.join(output,'pgdata'),marker=randomUUID()
const socketDir=process.platform==='win32'?null:path.join(output,'pgsocket')
const environment=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG|SUPABASE|DATABASE|SANITY|RF_.*FIXTURE|RF_.*CONFIG/i.test(k)))
const run=(name,argv)=>{
  const fd=name==='pg_ctl'?fs.openSync(path.join(output,'pg_ctl.log'),'a'):null
  try{return execFileSync(path.join(bin,name+suffix),argv,{encoding:'utf8',windowsHide:true,timeout:45000,env:environment,
    ...(fd===null?{}:{stdio:['ignore',fd,fd]})})}finally{if(fd!==null)fs.closeSync(fd)}
}
const version=run('postgres',['--version']).trim()
if(!/PostgreSQL\) 17\./.test(version))throw Error('PostgreSQL 17 required')
const listener=net.createServer()
await new Promise((resolve,reject)=>listener.once('error',reject).listen(0,'127.0.0.1',resolve))
const port=listener.address().port
await new Promise(resolve=>listener.close(resolve))
if([4177,5173,3333,5432].includes(port))throw Error('Refusing application/default port')
let started=false,result
try{
  // Throwaway bootstrap only: avoid slow Windows initial file syncing. Runtime
  // transaction/lock behavior is unchanged; this is not a crash-durability test.
  run('initdb',['-D',cluster,'-U','postgres','--auth=trust','--encoding=UTF8','--locale=C','--no-sync'])
  fs.writeFileSync(path.join(cluster,'seo015-owned-marker'),marker)
  if(socketDir){
    if(!/^\/[A-Za-z0-9_./-]+$/.test(socketDir)||Buffer.byteLength(socketDir+'/.s.PGSQL.'+port)>=100)throw Error('Unsafe disposable socket path')
    fs.mkdirSync(socketDir,{mode:0o700});fs.chmodSync(socketDir,0o700)
  }
  started=true
  run('pg_ctl',['start','-D',cluster,'-l',path.join(output,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port}${socketDir?' -k '+socketDir:''}`,'-w','-t','20'])
  const input=path.join(output,'fixture.json')
  fs.writeFileSync(input,JSON.stringify({cluster,marker,port,version,output}))
  result=spawnSync(process.execPath,['--test','--test-reporter=tap','--test-concurrency=1','backend/server/tests/seo015-disposable.test.js'],{
    cwd:root,env:{...environment,RF_SEO015_FIXTURE_INPUT:input},windowsHide:true,encoding:'utf8',timeout:180000,maxBuffer:8e6})
  const log=(result.stdout??'')+(result.stderr??'')
  fs.writeFileSync(path.join(output,'focused-tests.log'),log);console.log(log)
  const migration=fs.readFileSync(path.join(root,'backend/supabase/release-migrations/015_guarded_seo_writer.sql'))
  fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({version,port,status:result.status,error:result.error?.message??null,
    migrationSha256:createHash('sha256').update(migration).digest('hex'),remoteAccess:false,output},null,2))
}finally{
  if(started){
    if(fs.readFileSync(path.join(cluster,'seo015-owned-marker'),'utf8')!==marker)throw Error('Owned marker changed; refusing stop')
    if(fs.existsSync(path.join(cluster,'postmaster.pid')))run('pg_ctl',['stop','-D',cluster,'-m','fast','-w','-t','20'])
  }
}
console.log(`Disposable cluster stopped. Evidence: ${output}`)
process.exitCode=result?.status===0?0:1
