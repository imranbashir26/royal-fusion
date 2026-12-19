import express from 'express'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

export function createGatewayApp({ gateway, secret, secure = true }) {
  const app = express(); app.disable('x-powered-by'); app.set('trust proxy', false)
  app.use(helmet())
  app.use((_req, res, next) => { res.set({ 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' }); next() })
  app.use((req, res, next) => {
    const address = req.socket.remoteAddress
    if (secure && !req.socket.encrypted && !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address)) return res.status(403).json({ error: 'HTTPS_REQUIRED' })
    const actual = Buffer.from(req.get('Authorization') || ''), expected = Buffer.from('Bearer ' + secret)
    if (req.get('Origin') || actual.length !== expected.length || !timingSafeEqual(actual, expected)) return res.status(401).json({ error: 'UNAUTHORIZED' })
    next()
  })
  app.use(rateLimit({ windowMs: 60000, limit: 60, standardHeaders: true, legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ error: 'RATE_LIMITED' }) }))
  app.use(express.json({ limit: '1kb' }))
  const run = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next)
  app.get('/status', (_req, res) => res.json(gateway.status()))
  app.post('/operation', run(async (req, res) => {
    const parsed = z.object({ operation: z.enum(['connect', 'disconnect', 'qr']) }).strict().safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST' })
    const op = parsed.data.operation
    res.json(op === 'qr' ? await gateway.qr() : await gateway[op]())
  }))
  app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND' }))
  app.use((error, _req, res, _next) => res.status(error.type === 'entity.too.large' ? 413 : error.type === 'entity.parse.failed' ? 400 : 503).json({ error: 'GATEWAY_UNAVAILABLE' }))
  return app
}
