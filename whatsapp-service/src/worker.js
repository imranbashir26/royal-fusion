import { randomUUID } from 'node:crypto'
import { formatOrder } from './format.js'

export class WhatsAppWorker {
  #running = false
  constructor({ rpc, transport, enabled = false }) { this.rpc = rpc; this.transport = transport; this.enabled = enabled }
  async cycle() {
    if (!this.enabled || this.#running) return
    this.#running = true
    let job, begun = false
    try {
      const attempt = randomUUID()
      // Claim also expires sending leases while offline/paused. Do not start a
      // new transport call unless the gateway is connected after preparation.
      job = await this.rpc('claim', null, attempt)
      if (!job) return
      if (!this.transport.ready()) return await this.rpc('result', job.id, attempt, { state: 'failed', code: 'GATEWAY_OFFLINE' })
      let content
      try { content = job.text_body ? { text: job.text_body, recipient: job.recipient } : formatOrder(job.snapshot) }
      catch { return await this.rpc('result', job.id, attempt, { state: 'failed', code: 'INVALID_SNAPSHOT' }) }
      await this.rpc('prepare', job.id, attempt, content)
      let exists
      try { exists = await this.transport.resolve(content.recipient) }
      catch { return await this.rpc('result', job.id, attempt, { state: 'failed', code: 'PRE_SEND_FAILURE' }) }
      if (!exists) return await this.rpc('result', job.id, attempt, { state: 'failed', code: 'RECIPIENT_UNAVAILABLE' })
      await this.transport.assertOwnership()
      if (!this.transport.ready()) return await this.rpc('result', job.id, attempt, { state: 'failed', code: 'GATEWAY_OFFLINE' })
      const key = this.transport.messageKey(content.recipient)
      // Any uncertainty from this point is held for review, including a lost
      // begin response. Never retry begin or the provider request automatically.
      begun = true
      const permit = await this.rpc('begin', job.id, attempt, key)
      if (permit?.state !== 'sending' || permit.id !== job.id || permit.attempt_id !== attempt || permit.provider_id !== key.id || permit.provider_jid !== key.jid
        || Date.parse(permit.lease_until) - Date.now() < 15000) return
      const result = await this.transport.send(content.recipient, content.text, key.id)
      if (result?.key?.id !== key.id || result.key.remoteJid !== key.jid || result.key.fromMe !== true) throw Error('UNACKNOWLEDGED')
      await this.rpc('result', job.id, attempt, { state: 'sent' })
    } catch {
      if (job) {
        try { await this.rpc('result', job.id, job.attempt_id, { state: begun ? 'uncertain' : 'failed', code: begun ? 'SEND_UNCERTAIN' : 'PRE_SEND_FAILURE' }) } catch { /* Durable sending lease expires to uncertain. */ }
      }
    } finally { this.#running = false }
  }
}
