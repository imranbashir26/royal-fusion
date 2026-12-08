// Dedicated PG17 cluster; never imports dotenv, application runtime or remote configuration.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { randomUUID } from 'node:crypto'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const args=process.argv.slice(2)
const bin=args[args.indexOf('--pg-bin')+1]
if(!args.includes('--pg-bin')||!bin)throw Error('Specify --pg-bin with existing PostgreSQL 17 binaries')
const suffix=process.platform==='win32'?'.exe':''
const root=fileURLToPath(new URL('../../..',import.meta.url))
const output=fs.mkdtempSync(path.join(os.tmpdir(),'rf-settings014-disposable-'))
const cluster=path.join(output,'pgdata'),marker=randomUUID()
const socketDir=process.platform==='win32'?null:path.join(output,'pgsocket')
const environment=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG|SUPABASE|DATABASE_URL/i.test(k)))
const run=(name,argv)=>{
  // Windows server children can retain captured pipe handles after pg_ctl exits.
  const fd=name==='pg_ctl'?fs.openSync(path.join(output,'pg_ctl.log'),'a'):null
  try{return execFileSync(path.join(bin,name+suffix),argv,{encoding:'utf8',windowsHide:true,timeout:45000,
    env:environment,...(fd!==null?{stdio:['ignore',fd,fd]}:{})})}finally{if(fd!==null)fs.closeSync(fd)}
}
const version=run('postgres',['--version']).trim()
if(!/PostgreSQL\) 17\./.test(version))throw Error('PostgreSQL 17 is required')
const server=net.createServer()
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
const port=server.address().port
await new Promise(resolve=>server.close(resolve))
let started=false,result
try {
  run('initdb',['-D',cluster,'-U','postgres','--auth=trust','--encoding=UTF8','--locale=C'])
  fs.writeFileSync(path.join(cluster,'settings014-owned-marker'),marker)
  if(socketDir){
    if(!/^\/[A-Za-z0-9_./-]+$/.test(socketDir)||Buffer.byteLength(socketDir+'/.s.PGSQL.'+port)>=100)throw Error('Unsafe disposable socket path')
    fs.mkdirSync(socketDir,{mode:0o700});fs.chmodSync(socketDir,0o700)
  }
  started=true
  run('pg_ctl',['start','-D',cluster,'-l',path.join(output,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port}${socketDir?' -k '+socketDir:''}`,'-w','-t','20'])
  const configFile=path.join(output,'fixture.json')
  fs.writeFileSync(configFile,JSON.stringify({cluster,marker,port,version}))
  result=spawnSync(process.execPath,['--test','--test-reporter=tap','--test-concurrency=1','backend/server/tests/settings014-disposable.test.js'],{
    cwd:root,env:{...environment,RF_SETTINGS014_FIXTURE_INPUT:configFile},windowsHide:true,
    encoding:'utf8',timeout:180000,maxBuffer:8e6})
  const log=(result.stdout??'')+(result.stderr??'')
  fs.writeFileSync(path.join(output,'focused-tests.log'),log)
  console.log(log)
  fs.writeFileSync(path.join(output,'result.json'),JSON.stringify({version,port,status:result.status,
    error:result.error?.message??null,remoteAccess:false,output},null,2))
} finally {
  if(started){
    if(fs.readFileSync(path.join(cluster,'settings014-owned-marker'),'utf8')!==marker)throw Error('Owned cluster marker changed; refusing stop')
    if(fs.existsSync(path.join(cluster,'postmaster.pid')))run('pg_ctl',['stop','-D',cluster,'-m','fast','-w','-t','20'])
  }
}
console.log(`Disposable cluster stopped. Evidence: ${output}`)
process.exitCode=result?.status===0?0:1
