// Isolated browser fixture: real Admin UI + Contact router/service, disposable PostgreSQL only.
// Run from frontend: node tests/support/contactAdminPreview.mjs. Never proxies to localhost:4177/Supabase.
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import express from 'express'
import cookieParser from 'cookie-parser'
import { contactDatabase } from '../../../backend/server/tests/support/contactDatabase.js'
import { createAdminContactV1Router } from '../../../backend/server/routes/contactV1.js'
import { createAuthConfig } from '../../../backend/server/auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../../../backend/server/auth/cookies.js'
import { authErrorHandler, requestContext } from '../../../backend/server/middleware/authSecurity.js'

const fixture = await contactDatabase(), actor = '00000000-0000-4000-8000-000000000001'
await fixture.db.query('insert into auth.users (id) values ($1)', [actor])
for (let index = 1; index <= 24; index++) await fixture.db.query(`insert into contact_messages
  (id,name,email,subject,message,status,created_at) values ($1,$2,$3,$4,$5,$6,$7)`, [
  `00000000-0000-4000-8000-${String(index).padStart(12,'0')}`, `Fixture Sender ${String(index).padStart(2,'0')}`,
  `fixture${index}@example.invalid`, index % 2 ? 'Fragrance advice' : 'Gift inquiry',
  index === 1 ? 'Original fixture message.\n<script>alert("text only")</script>\nPlease advise on a winter gift.' : `Fixture inquiry ${index}. Please advise on fragrance selection.`,
  index % 2 ? 'Unread' : 'Read', new Date(Date.UTC(2026,11,2,0,0,25-index)).toISOString(),
])
const evidence = { requests: 0, writes: 0, maxConcurrentLists: 0 }, counters = { lists: 0 }
let api
const server = await createServer({ configFile: false, envDir: false, root: process.cwd(),
  cacheDir: 'node_modules/.vite-contact-admin-preview', logLevel: 'error',
  define: { 'import.meta.env.VITE_API_URL': JSON.stringify('/api') },
  server: { host: '127.0.0.1', port: 5198, strictPort: true }, plugins: [react(), tailwind(), {
    name: 'isolated-contact-preview',
    configureServer(vite) { vite.middlewares.use((req,res,next) => {
      if (req.url.startsWith('/api/')) return api(req,res,next)
      if (req.url.startsWith('/__fixture/evidence')) { res.setHeader('Content-Type','text/html'); return res.end(`<pre>${JSON.stringify(evidence)}</pre><a href="/admin/contact-messages">Inbox</a>`) }
      if (!req.url.startsWith('/admin/contact-messages')) return next()
      const html = '<div id="root"></div><script type="module" src="/@id/contact-preview"></script>'
      vite.transformIndexHtml(req.url,html).then(result => {res.setHeader('Content-Type','text/html');res.end(result)})
    }) },
    resolveId(id) { if (id === 'contact-preview') return id },
    load(id) { if (id === 'contact-preview') return `
      import React from 'react'; import {createRoot} from 'react-dom/client';
      import {BrowserRouter,Routes,Route} from 'react-router-dom';
      import {AdminAuthProvider} from '/src/admin/AdminAuthProvider.tsx';
      import {AdminLayout} from '/src/admin/AdminLayout.tsx';
      import {AdminContactMessagesPage} from '/src/admin/AdminContactMessagesPage.tsx';
      import '/src/index.css';
      const h=React.createElement;
      const links=[['Populated inbox','/admin/contact-messages'],['Empty inbox','/admin/contact-messages?scenario=empty'],['Permission denied','/admin/contact-messages?scenario=denied'],['Expired session','/admin/contact-messages?scenario=expired'],['Delayed background reads','/admin/contact-messages?scenario=delayed'],['Fixture evidence','/__fixture/evidence']];
      const content=h(React.Fragment,null,h('nav',{'aria-label':'Isolated fixture scenarios',className:'mb-4 flex flex-wrap gap-4 text-sm'},links.map(([text,href])=>h('a',{key:href,href},text))),h(AdminContactMessagesPage));
      createRoot(document.getElementById('root')).render(h(AdminAuthProvider,null,h(BrowserRouter,null,h(Routes,null,h(Route,{element:h(AdminLayout)},h(Route,{path:'*',element:content}))))));` },
  }],
})
await server.listen()
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
const config = createAuthConfig({ NODE_ENV:'test',CLIENT_ORIGIN:origin,AUTH_CSRF_SECRET:'isolated-contact-fixture-secret-1234567890',ADMIN_AUTH_PROVIDER:'prototype',CUSTOMER_AUTH_PROVIDER:'prototype',ENABLE_ADMIN_MFA:'false' })
const names = getAuthCookieNames(config), csrf = getSessionCsrfToken('handle',config)
const runtime = { config, repository:{client:fixture.client}, sessionService:{ restore:async () => ({record:{sessionClass:'administrator',mfaAssurance:'aal2'},identity:{id:actor,assuranceLevel:'aal2'}}) }, adminAuthorization:{resolve:async () => ({userId:actor,permissions:['contact_messages.manage']})} }
api = express(); api.use(requestContext,cookieParser())
api.use((req,res,next) => {
  const scenario = new URL(req.headers.referer || origin).searchParams.get('scenario')
  if (req.path === '/api/v1/auth/session') {
    res.setHeader('Set-Cookie',[`${names.access}=${actor}; Path=/`,`${names.refresh}=refresh; Path=/`,`${names.session}=handle; Path=/`,`${names.csrf}=${csrf}; Path=/`])
    return res.json({data:{authenticated:true,csrfToken:csrf,identity:{id:actor,email:'operator@example.invalid',emailVerified:true},administrator:{userId:actor,name:'Fixture Operator',role:'Admin',roleKey:'admin',permissions:['contact_messages.manage']}}})
  }
  if (!req.path.startsWith('/api/v1/admin/contact-messages')) return res.sendStatus(404)
  evidence.requests++
  if (scenario === 'denied' || scenario === 'expired') return res.status(scenario === 'denied' ? 403 : 401).json({error:{code:scenario === 'denied' ? 'PERMISSION_DENIED':'SESSION_EXPIRED',message:'Fixture access denied.'}})
  if (scenario === 'empty') return res.json({data:req.path.endsWith('/summary')?{total:0,unread:0,read:0}:{items:[],total:0,page:1,pageSize:20}})
  if (req.method === 'PATCH') evidence.writes++
  if (req.path === '/api/v1/admin/contact-messages') { counters.lists++; evidence.maxConcurrentLists=Math.max(evidence.maxConcurrentLists,counters.lists);res.once('finish',()=>counters.lists--);res.once('close',()=>{if(!res.writableFinished)counters.lists--}) }
  if (scenario === 'delayed' && req.method === 'GET') return setTimeout(next,1200)
  next()
})
api.use('/api/v1/admin/contact-messages',createAdminContactV1Router(runtime));api.use(authErrorHandler(config));api.use((_req,res)=>res.sendStatus(404))
console.log(`Isolated Contact Admin preview: ${origin}/admin/contact-messages`)
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,async()=>{await server.close();await fixture.db.close();process.exit(0)})
