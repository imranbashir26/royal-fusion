import { randomUUID } from 'node:crypto'
export function createWorkerRpc(client) {
  return async (action, id = null, attempt = null, payload = {}) => {
    const result = await client.rpc('whatsapp_worker_019', { p_action: action, p_id: id, p_attempt: attempt,
      p_payload: payload, p_request_id: 'wa_' + randomUUID() }).abortSignal(AbortSignal.timeout(10000))
    if (result.error) throw Error('WHATSAPP_STORAGE_UNAVAILABLE')
    return result.data
  }
}
