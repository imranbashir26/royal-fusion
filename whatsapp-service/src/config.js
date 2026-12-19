const safeCodes = new Set(['DATABASE_URL_INVALID', 'DATABASE_TLS_INVALID', 'GATEWAY_SECRET_INVALID', 'AUTH_KEY_INVALID', 'SUPABASE_CONFIGURATION_INVALID', 'PORT_INVALID'])
export class GatewayConfigError extends Error {
  constructor(code) { super('INVALID_GATEWAY_CONFIGURATION'); this.code = safeCodes.has(code) ? code : 'CONFIGURATION_INVALID' }
}
export function gatewayConfig(env = process.env) {
  const enabled = env.WHATSAPP_GATEWAY_ENABLED === 'true'
  if (!enabled) return { enabled: false }
  const secret = env.WHATSAPP_GATEWAY_SECRET || ''
  const key = Buffer.from(env.WHATSAPP_AUTH_KEY_BASE64 || '', 'base64')
  let url
  try { url = new URL(env.WHATSAPP_AUTH_DATABASE_URL || '') }
  catch { throw new GatewayConfigError('DATABASE_URL_INVALID') }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname) throw new GatewayConfigError('DATABASE_URL_INVALID')
  if ([...url.searchParams.keys()].some(k => k.toLowerCase().startsWith('ssl'))) throw new GatewayConfigError('DATABASE_TLS_INVALID')
  if (secret.length < 32) throw new GatewayConfigError('GATEWAY_SECRET_INVALID')
  if (key.length !== 32) throw new GatewayConfigError('AUTH_KEY_INVALID')
  if (!env.SUPABASE_SERVICE_ROLE_KEY || !/^https:\/\//.test(env.SUPABASE_URL || '')) throw new GatewayConfigError('SUPABASE_CONFIGURATION_INVALID')
  const port = Number(env.WHATSAPP_GATEWAY_PORT || 4188)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new GatewayConfigError('PORT_INVALID')
  return { enabled, secret, key, databaseUrl: url.href, ssl: local ? false : { rejectUnauthorized: true },
    supabaseUrl: env.SUPABASE_URL, supabaseKey: env.SUPABASE_SERVICE_ROLE_KEY, port,
    workerEnabled: env.WHATSAPP_WORKER_ENABLED === 'true' }
}
