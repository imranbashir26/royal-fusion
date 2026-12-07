// Isolated browser preview. No dotenv, external database, proxies or write endpoints.
import {createServer} from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import {AdminReportsService} from '../../../backend/server/services/adminReportsService.js'
import {fixtureClient} from '../../../backend/server/tests/support/reportsFixture.js'
const reads={reports:0,inventory:0,inFlight:0,maxInFlight:0,mutations:0},now=new Date('2026-11-16T12:00:00Z')
const variants=Array.from({length:43},(_,i)=>({id:`variant-${String(i).padStart(3,'0')}`,product_id:'baraan',option_value:`Fixture size ${i}`,sku:`FIXTURE-${String(i).padStart(3,'0')}`,stock_quantity:i%8===0?0:i%5+1,active:true}))
const service=new AdminReportsService(fixtureClient({product_variants:variants}),{warn(){}})
const server=await createServer({root:process.cwd(),configFile:false,envDir:false,logLevel:'error',cacheDir:'node_modules/.vite-reports-preview',server:{host:'127.0.0.1',port:5199,strictPort:true},define:{'import.meta.env.VITE_API_URL':JSON.stringify('/api')},plugins:[react(),tailwind(),{
 name:'isolated-reports',configureServer(vite){vite.middlewares.use(async(req,res,next)=>{
  const url=new URL(req.url,'http://fixture.invalid')
  if(url.pathname==='/__fixture/evidence'){res.setHeader('Content-Type','text/html');return res.end(`<pre>${JSON.stringify(reads)}</pre><a href="/admin/reports?scenario=delayed">Delayed reports</a>`)}
  if(url.pathname.startsWith('/api/')){
   res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store')
   if(req.method!=='GET'){reads.mutations++;res.statusCode=405;return res.end('{}')}
   if(url.pathname==='/api/v1/auth/session')return res.end(JSON.stringify({data:{authenticated:true,csrfToken:'fixture',identity:{id:'fixture',email:'operator@example.invalid',emailVerified:true},administrator:{userId:'fixture',role:'Admin',roleKey:'admin',name:'Fixture Operator',permissions:['*']}}}))
   const scenario=new URL(req.headers.referer||'http://fixture.invalid').searchParams.get('scenario'),report=url.pathname==='/api/v1/admin/reports',inventory=url.pathname==='/api/v1/admin/reports/inventory'
   if(!report&&!inventory){res.statusCode=404;return res.end('{}')}
   if(report){reads.reports++;reads.inFlight++;reads.maxInFlight=Math.max(reads.maxInFlight,reads.inFlight)}else reads.inventory++
   try{if(scenario==='delayed')await new Promise(resolve=>setTimeout(resolve,2500));const q=Object.fromEntries(url.searchParams)
    const data=report?await(scenario==='empty'?new AdminReportsService(fixtureClient({orders:[]})):service).report({period:q.period||'monthly',offset:Number(q.offset||0),from:q.from,to:q.to},['*'],now):await service.inventoryAlerts({page:Number(q.page||1),pageSize:Number(q.pageSize||20),search:q.search||'',stock:q.stock||'all',type:q.type||'all',export:q.export==='true'})
    res.end(JSON.stringify({data}))
   }catch(e){res.statusCode=503;res.end(JSON.stringify({error:{code:e.message,message:'Fixture report unavailable.'}}))}finally{if(report)reads.inFlight--}return
  }
  if(url.pathname!=='/admin/reports')return next()
  res.setHeader('Content-Type','text/html');res.end(await vite.transformIndexHtml(req.url,'<div id="root"></div><script type="module" src="/@id/reports-preview"></script>'))
 })},resolveId(id){if(id==='reports-preview')return id},load(id){if(id!=='reports-preview')return;return `
 import React from 'react';import {createRoot} from 'react-dom/client';import {BrowserRouter,Routes,Route} from 'react-router-dom';import {AdminAuthProvider} from '/src/admin/AdminAuthProvider.tsx';import {AdminLayout} from '/src/admin/AdminLayout.tsx';import {AdminReportsWorkspace} from '/src/admin/AdminReportsWorkspace.tsx';import '/src/index.css';
 const h=React.createElement,links=[['Populated reports','/admin/reports'],['Delayed background reports','/admin/reports?scenario=delayed'],['Empty reports','/admin/reports?scenario=empty'],['Fixture evidence','/__fixture/evidence']];
 const controls=h('nav',{'aria-label':'Fixture controls',className:'mb-4 flex flex-wrap gap-4 text-sm'},links.map(([text,href])=>h('a',{href,key:href},text)),h('button',{type:'button',onClick:()=>{window.dispatchEvent(new Event('focus'));document.dispatchEvent(new Event('visibilitychange'))}},'Simulate return to tab'),h('button',{type:'button',onClick:()=>setTimeout(()=>window.dispatchEvent(new Event('focus')),1800)},'Refresh after scrolling'));
 createRoot(document.getElementById('root')).render(h(AdminAuthProvider,null,h(BrowserRouter,null,h(Routes,null,h(Route,{element:h(AdminLayout)},h(Route,{path:'*',element:h(React.Fragment,null,controls,h(AdminReportsWorkspace))}))))));`}
}]})
await server.listen();console.log('Isolated Reports preview: http://127.0.0.1:5199/admin/reports')
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();process.exit(0)})
