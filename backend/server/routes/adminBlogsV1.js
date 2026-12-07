import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import { createAdminIdentity, sendCode } from '../middleware/authSecurity.js'
import { createSanityEditorialReadService, editorialListSchema, SanityEditorialReadError } from '../services/sanityEditorialSource.js'

export function createAdminBlogsV1Router(runtime, { sourceFactory = createSanityEditorialReadService, environment = process.env, logger = console } = {}) {
  const router = Router()
  router.use((_req, res, next) => { res.set({ 'Cache-Control': 'private, no-store', Pragma: 'no-cache' }); res.vary('Cookie'); next() })
  router.use(createAdminIdentity(runtime))
  router.use((req, res, next) => {
    if (!req.administrator.permissions.some(key => key === '*' || key === 'blogs.manage')) return sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId)
    next()
  })
  router.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }))
  router.get('/', async (req, res) => {
    const parsed = editorialListSchema.safeParse(req.query)
    if (!parsed.success) return res.status(400).json({ error: { code: 'SANITY_READ_INVALID', message: 'Check the article filters.', requestId: req.requestId } })
    try { res.json({ data: await sourceFactory({ environment }).list(parsed.data) }) }
    catch (error) {
      const safe = error instanceof SanityEditorialReadError ? error : new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')
      try { logger.warn?.({ event: 'sanity.editorial.read_failed', code: safe.code, requestId: req.requestId }) } catch { /* Never log provider errors. */ }
      res.status(safe.status).json({ error: { code: safe.code, message: safe.message, requestId: req.requestId } })
    }
  })
  router.all('/', (_req, res) => res.set('Allow', 'GET, HEAD, OPTIONS').status(405).json({ error: { code: 'SANITY_READ_ONLY', message: 'Editorial content is managed in Sanity Studio.' } }))
  return router
}
