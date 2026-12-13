import { Router, json } from 'express'
import rateLimit from 'express-rate-limit'
import { createHash } from 'node:crypto'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import { createAdminIdentity, createOriginGuard, sendCode } from '../middleware/authSecurity.js'
import { fragranceRequestSchema, fragranceRequestListSchema, fragranceRequestIdSchema } from '../schemas/fragranceRequests.js'
import { FragranceRequestError, FragranceRequestsService } from '../services/fragranceRequestsService.js'

const parse = (schema, input) => { const result = schema.safeParse(input); if (!result.success) throw new FragranceRequestError(400, 'INVALID_FRAGRANCE_REQUEST', 'Please check the request fields and contact information.'); return result.data }
const route = handler => (req, res, next) => Promise.resolve().then(() => handler(req, res)).catch(next)
const noStore = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() }
const limit = options => rateLimit({ windowMs: 3600000, limit: 5, standardHeaders: true, legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: { code: 'FRAGRANCE_REQUEST_RATE_LIMITED', message: 'Please wait before submitting another request.', requestId: req.requestId } }), ...options })
export function createPublicFragranceRequestsRouter(runtime) {
  const router = Router(), service = new FragranceRequestsService(runtime.repository.client)
  router.use(noStore)
  router.post('/', createOriginGuard(runtime.config), limit(), json({ limit: '8kb' }), (req, _res, next) => {
    try { req.fragranceRequest = parse(fragranceRequestSchema, req.body); next() } catch (error) { next(error) }
  }, limit({ keyGenerator: req => createHash('sha256').update(req.fragranceRequest.email).digest('hex') }), route(async (req, res) => {
    res.status(201).json({ data: await service.submit(req.fragranceRequest), meta: { requestId: req.requestId } })
  }))
  router.use(errors)
  return router
}
export function createAdminFragranceRequestsRouter(runtime) {
  const router = Router(), service = new FragranceRequestsService(runtime.repository.client)
  router.use(noStore, createAdminIdentity(runtime), (req, res, next) => {
    const permissions = req.administrator.permissions
    if (!permissions.includes('*') && !permissions.includes('contact_messages.manage')) return sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId)
    next()
  })
  router.get('/', route(async (req, res) => res.json({ data: await service.list(parse(fragranceRequestListSchema, req.query)) })))
  router.get('/statistics', route(async (_req, res) => res.json({ data: await service.statistics() })))
  router.get('/:id', route(async (req, res) => res.json({ data: await service.get(parse(fragranceRequestIdSchema, req.params.id)) })))
  router.use(errors)
  return router
}
function errors(error, req, res, next) {
  if (Object.values(AUTH_ERROR_CODES).includes(error?.code)) return next(error)
  if (error.type === 'entity.too.large') error = new FragranceRequestError(413, 'FRAGRANCE_REQUEST_TOO_LARGE', 'Request is too large.')
  if (error.type === 'entity.parse.failed' || error.status === 415) error = new FragranceRequestError(400, 'INVALID_FRAGRANCE_REQUEST', 'Please check the request fields.')
  if (!(error instanceof FragranceRequestError)) error = new FragranceRequestError(500, 'FRAGRANCE_REQUEST_ERROR', 'The request could not be completed. Please retry with the same details.')
  res.status(error.status).json({ error: { code: error.code, message: error.message, requestId: req.requestId } })
}
