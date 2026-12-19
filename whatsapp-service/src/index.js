import { Client } from 'pg'
import { createClient } from '@supabase/supabase-js'
import { gatewayConfig, GatewayConfigError } from './config.js'
import { createAuthStore } from './auth-store.js'
import { createWorkerRpc } from './rpc.js'
import { Gateway } from './gateway.js'
import { WhatsAppWorker } from './worker.js'
import { createGatewayApp } from './http.js'

async function main() {
  let client, gateway, server, timer, closing = false, phase = 'configuration'
  const shutdown = async (failed = false) => {
    if (failed) process.exitCode = 1
    if (closing) return
    closing = true; clearInterval(timer); gateway?.halt()
    try { server?.close() } catch { /* Sanitized shutdown. */ }
    try { await client?.end() } catch { /* Sanitized shutdown. */ }
  }
  try {
    // URL parsing and all other initialization belong inside this safe boundary.
    const config = gatewayConfig()
    if (!config.enabled) { console.info('WhatsApp gateway disabled.'); return }
    process.once('SIGINT', () => { void shutdown() }); process.once('SIGTERM', () => { void shutdown() })
    phase = 'database'
    client = new Client({ connectionString: config.databaseUrl, ssl: config.ssl, connectionTimeoutMillis: 10000,
      query_timeout: 10000, application_name: 'royal_fusion_whatsapp_gateway' })
    await client.connect()
    if (closing) return
    const privilege = (await client.query("select rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or pg_has_role(current_user,'postgres','MEMBER') privileged from pg_roles where rolname=current_user")).rows[0]
    if (!privilege || privilege.privileged) throw Error('DEDICATED_AUTH_LOGIN_REQUIRED')
    phase = 'session storage'
    const store = await createAuthStore(client, config.key, () => { void shutdown(true) })
    if (closing) return
    const supabase = createClient(config.supabaseUrl, config.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const rpc = createWorkerRpc(supabase)
    gateway = new Gateway({ store, rpc, workerEnabled: config.workerEnabled })
    phase = 'connection restoration'
    // Restore a previously paired session only. Fresh pairing requires Owner connect.
    if (store.state.creds.registered) await gateway.connect()
    if (closing) return
    const worker = new WhatsAppWorker({ rpc, transport: gateway, enabled: config.workerEnabled })
    timer = setInterval(() => { void worker.cycle() }, 5000)
    phase = 'HTTP listener'
    server = createGatewayApp({ gateway, secret: config.secret }).listen(config.port, '127.0.0.1')
    server.on('error', () => { void shutdown(true) })
  } catch (error) {
    if (closing) return
    // Only internally chosen stages and fixed configuration codes may be logged.
    // Never interpolate provider messages, URL inputs, errors, stacks or causes.
    const category = error instanceof GatewayConfigError ? error.code : 'STARTUP_UNAVAILABLE'
    console.error(`WhatsApp gateway startup failed [${phase}: ${category}]. Check private configuration, database availability and session ownership.`)
    await shutdown(true)
  }
}
await main()
