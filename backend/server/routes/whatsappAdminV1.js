import { Router, json } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { createAdminIdentity, createOriginGuard, requireAuthenticatedCsrf, requireRecentAuthentication, sendCode } from '../middleware/authSecurity.js'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import { WhatsAppAdminService, WhatsAppError } from '../services/whatsappAdminService.js'

export function createWhatsAppAdminV1Router(runtime, service = new WhatsAppAdminService({ client: runtime.repository.client })) {
  const router = Router(), run = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next)
  const ctx = req => ({ actorId: req.auth.identity.id, requestId: req.requestId })
  router.use((_req, res, next) => { res.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }); next() })
  router.use(createAdminIdentity(runtime), (req, res, next) => req.administrator.permissions.includes('*') ? next() : sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId))
  router.use(rateLimit({ windowMs: 60000, limit: 60, standardHeaders: true, legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: { code: 'WHATSAPP_RATE_LIMITED', message: 'Please wait before trying again.' } }) }))
  router.get('/status', run(async (_req, res) => {
    try { res.json({ data: await service.gateway() }) }
    catch { res.json({ data: { state: 'unavailable', number: null, reconnects: 0 } }) }
  }))
  router.get('/history', run(async (req, res) => {
    const parsed = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) }).strict().safeParse(req.query)
    if (!parsed.success) return res.status(400).json({ error: { code: 'WHATSAPP_INVALID_REQUEST', message: 'Invalid history page.' } })
    res.json({ data: await service.rpc('history', ctx(req), { payload: parsed.data }) })
  }))
  router.use(createOriginGuard(runtime.config), requireAuthenticatedCsrf(runtime.config), requireRecentAuthentication(runtime.config), json({ limit: '1kb' }))
  const revision = z.string().regex(/^(0|[1-9][0-9]{0,18})$/).refine(v => BigInt(v) <= 9223372036854775807n)
  const actionSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('toggle'), enabled: z.boolean(), revision }).strict(),
    z.object({ action: z.literal('retry'), id: z.uuid(), revision }).strict(),
    z.object({ action: z.literal('test'), id: z.uuid() }).strict(),
    z.object({ action: z.literal('gateway'), operation: z.enum(['connect','disconnect','qr']) }).strict(),
  ])
  router.post('/action', run(async (req, res) => {
    const parsed = actionSchema.safeParse(req.body)
    if (!req.is('application/json') || !parsed.success || Buffer.byteLength(JSON.stringify(req.body)) > 1024) return res.status(400).json({ error: { code: 'WHATSAPP_INVALID_REQUEST', message: 'Invalid WhatsApp action.' } })
    const input = parsed.data
    if (input.action === 'gateway') {
      // Mandatory durable audit must commit before disclosing QR or mutating session.
      await service.rpc('gateway', ctx(req), { payload: { operation: input.operation } })
      return res.json({ data: await service.gateway(input.operation) })
    }
    if (input.action === 'test') {
      const status = await service.gateway()
      if (status.state !== 'connected' || !status.number) throw new WhatsAppError()
      return res.json({ data: await service.rpc('test', ctx(req), { id: input.id, payload: { recipient: status.number } }) })
    }
    if (input.action === 'toggle' && input.enabled && !service.configured) throw new WhatsAppError()
    const data = await service.rpc(input.action, ctx(req), { ...('id' in input ? { id: input.id } : {}), revision: input.revision,
      payload: input.action === 'toggle' ? { enabled: input.enabled } : {} })
    res.json({ data })
  }))
  router.use((error, req, res, next) => {
    if (Object.values(AUTH_ERROR_CODES).includes(error.code)) return next(error)
    const known = error instanceof WhatsAppError
    res.status(known ? error.status : error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 503)
      .json({ error: { code: known ? error.code : 'WHATSAPP_UNAVAILABLE', message: known ? error.message : 'WhatsApp is temporarily unavailable.', requestId: req.requestId } })
  })
  return router
}
