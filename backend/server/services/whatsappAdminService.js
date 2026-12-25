import { z } from 'zod'
const statusSchema = z.object({ state: z.enum(['disconnected','connecting','pairing','connected','reconnecting','logged_out','logout_unconfirmed']),
  number: z.string().regex(/^[1-9]\d{7,14}$/).nullable(), reconnects: z.number().int().min(0).max(5), workerEnabled: z.boolean().optional() }).strict()
export class WhatsAppError extends Error {
  constructor(code = 'WHATSAPP_UNAVAILABLE', status = 503) { super(code === 'WHATSAPP_CONFLICT' ? 'The record changed or this retry is not eligible. Refresh and try again.' : 'WhatsApp is unavailable. Check configuration or sign in again.'); this.code = code; this.status = status }
}
export class WhatsAppAdminService {
  constructor({ client, env = process.env, fetcher = fetch } = {}) { this.client = client; this.env = env; this.fetch = fetcher }
  get configured() { return this.env.WHATSAPP_INTEGRATION_ENABLED === 'true' }
  async rpc(action, { actorId, requestId }, { id = null, revision = null, payload = {} } = {}) {
    let result
    try {
      result = await this.client.rpc('whatsapp_admin_019', { p_action: action, p_actor: actorId, p_id: id,
        p_revision: revision, p_payload: payload, p_request_id: requestId }).abortSignal(AbortSignal.timeout(10000))
    } catch { throw new WhatsAppError() }
    if (result.error) throw new WhatsAppError(['WA019_CONFLICT','WA019_RETRY_NOT_ALLOWED'].includes(result.error.message) ? 'WHATSAPP_CONFLICT' : undefined,
      ['WA019_CONFLICT','WA019_RETRY_NOT_ALLOWED'].includes(result.error.message) ? 409 : 503)
    return result.data
  }
  async gateway(operation = null) {
    if (!this.configured) return operation === null ? { state: 'disabled', number: null, reconnects: 0 } : Promise.reject(new WhatsAppError())
    try {
      const url = new URL(this.env.WHATSAPP_GATEWAY_URL)
      // The only production HTTP exception is the fixed, private container listener.
      // Compare the raw base as well: reject URL-normalized aliases and paths.
      const containerLocal = ['http://127.0.0.1:4188','http://127.0.0.1:4188/'].includes(this.env.WHATSAPP_GATEWAY_URL)
      const local = containerLocal || (this.env.NODE_ENV !== 'production' && ['127.0.0.1','localhost','[::1]'].includes(url.hostname))
      if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash
        || !['','/'].includes(url.pathname) || (this.env.WHATSAPP_GATEWAY_SECRET || '').length < 32) throw Error()
      const response = await this.fetch(new URL(operation ? '/operation' : '/status', url), { method: operation ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + this.env.WHATSAPP_GATEWAY_SECRET, ...(operation ? { 'Content-Type': 'application/json' } : {}) },
        ...(operation ? { body: JSON.stringify({ operation }) } : {}), redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000) })
      if (!response.ok) throw Error()
      // Bound even compromised upstream responses; never forward raw errors.
      const reader = response.body.getReader(); let length = 0; const chunks = []
      try { while (true) { const r = await reader.read(); if (r.done) break; length += r.value.length; if (length > 32768) { await reader.cancel(); throw Error() } chunks.push(r.value) } }
      finally { reader.releaseLock() }
      const data = JSON.parse(Buffer.concat(chunks).toString())
      if (operation === 'qr') return z.object({ image: z.string().max(30000).regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).nullable(), expiresAt: z.number().int().nullable() }).strict().parse(data)
      return statusSchema.parse(data)
    } catch { throw new WhatsAppError() }
  }
}
