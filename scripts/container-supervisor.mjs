import { spawn } from 'node:child_process'

// The web process defines container health. Optional gateway failures never kill it.
// No rolling handover bypass: competing gateways must still obtain the DB lock.
export function supervise({ env = process.env, launch = spawn, timers = globalThis,
  finish = code => { process.exitCode = code }, log = message => console.error(message) } = {}) {
  let stopping = false, backend, gateway, restart, deadline, attempts = 0, result = 0
  const gatewayEnabled = env.WHATSAPP_GATEWAY_ENABLED === 'true'
  const backendEnv = { ...env }
  delete backendEnv.WHATSAPP_AUTH_DATABASE_URL
  delete backendEnv.WHATSAPP_AUTH_KEY_BASE64
  const gatewayNames = new Set(['PATH','HOME','USERPROFILE','SYSTEMROOT','SystemRoot','WINDIR','TEMP','TMP',
    'NODE_ENV','NODE_EXTRA_CA_CERTS','SSL_CERT_FILE','SSL_CERT_DIR',
    'WHATSAPP_GATEWAY_ENABLED','WHATSAPP_WORKER_ENABLED','WHATSAPP_GATEWAY_SECRET',
    'WHATSAPP_AUTH_DATABASE_URL','WHATSAPP_AUTH_KEY_BASE64','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'])
  const gatewayEnv = Object.fromEntries(Object.entries(env).filter(([key]) => gatewayNames.has(key)))
  gatewayEnv.WHATSAPP_GATEWAY_PORT = '4188'
  const done = () => {
    if (stopping && !backend && !gateway) {
      timers.clearTimeout(deadline); finish(result)
    }
  }
  const stop = (code = 0) => {
    if (stopping) return
    stopping = true; result = code; timers.clearTimeout(restart)
    deadline = timers.setTimeout(() => {
      backend?.kill('SIGKILL'); gateway?.kill('SIGKILL')
    }, 20000)
    gateway?.kill('SIGTERM'); backend?.kill('SIGTERM'); done()
  }
  const startGateway = () => {
    if (stopping) return
    let child
    try { child = launch(process.execPath, ['whatsapp-service/src/index.js'], { env: gatewayEnv, stdio: 'inherit' }) }
    catch { retry(); return }
    gateway = child
    child.once('error', () => { log('WhatsApp child process unavailable.'); /* close follows error */ })
    child.once('close', () => { gateway = undefined; if (stopping) done(); else retry() })
  }
  const retry = () => {
    if (stopping) return
    // Finite budget, including fast startup failures and deployment lock contention.
    // Do not reset on a brief successful start: a flapping gateway must stop retrying.
    if (attempts >= 8) { log('WhatsApp gateway recovery exhausted; API remains available. Restart container after private diagnosis.'); return }
    const delay = Math.min(1000 * 2 ** attempts++, 30000)
    log('WhatsApp gateway unavailable; bounded recovery scheduled.')
    restart = timers.setTimeout(startGateway, delay)
  }
  try {
    backend = launch(process.execPath, ['backend/server/index.js'], { env: backendEnv, stdio: 'inherit' })
    backend.once('error', () => { log('API child process unavailable.') })
    backend.once('close', () => { backend = undefined; if (stopping) done(); else stop(1) })
    if (gatewayEnabled) startGateway()
  } catch { log('Container startup unavailable.'); backend = undefined; stop(1) }
  return { stop }
}
