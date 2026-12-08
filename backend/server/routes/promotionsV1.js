import { Router } from 'express'
import { z } from 'zod'
import { createAdminIdentity, createOriginGuard, requireAuthenticatedCsrf, sendCode } from '../middleware/authSecurity.js'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import { PromotionsService, PromotionError } from '../services/promotionsService.js'
import { promotionIdSchema, emptyPromotionQuery, promotionListSchema, createPromotionSchema, updatePromotionSchema } from '../schemas/promotions.js'

const route = action => (req, res, next) => Promise.resolve().then(() => action(req, res)).catch(next)
const parse = (schema, input) => {
  const result = schema.safeParse(input)
  if (!result.success) throw new PromotionError(400, 'INVALID_PROMOTION_REQUEST', result.error.issues.map(issue => `${issue.path.join('.') || 'request'}: ${issue.message}`).join(' ').slice(0, 600))
  return result.data
}
function errors(error, req, res, next) {
  if (Object.values(AUTH_ERROR_CODES).includes(error?.code)) return next(error)
  if (!(error instanceof PromotionError)) error = new PromotionError(503, 'PROMOTIONS_UNAVAILABLE', 'Campaign service is temporarily unavailable.')
  res.status(error.status).json({ error: { code: error.code, message: error.message, requestId: req.requestId } })
}
export function createAdminPromotionsV1Router(runtime, { client = runtime.repository.client, logger = console, now } = {}) {
  const router = Router(), service = new PromotionsService(client, logger, now)
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  router.use(createAdminIdentity(runtime), (req, res, next) => {
    const keys = req.administrator.permissions
    if (!keys.includes('*') && !keys.includes('homepage.manage')) return sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId)
    next()
  })
  router.get('/', route(async (req, res) => res.json({ data: await service.list(parse(promotionListSchema, req.query)) })))
  router.get('/summary', route(async (req, res) => { parse(emptyPromotionQuery, req.query); res.json({ data: await service.summary() }) }))
  router.get('/image-options', route(async (req, res) => {
    const keys = req.administrator.permissions
    if (!keys.includes('*') && !keys.includes('products.read') && !keys.includes('catalog.read')) return sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId)
    const { productId } = parse(z.strictObject({ productId: promotionIdSchema }), req.query)
    res.json({ data: await service.imageOptions(productId) })
  }))
  router.get('/:id', route(async (req, res) => { parse(emptyPromotionQuery, req.query); res.json({ data: await service.get(parse(promotionIdSchema, req.params.id)) }) }))
  const secure = [createOriginGuard(runtime.config), requireAuthenticatedCsrf(runtime.config)]
  const actor = req => ({ userId: req.administrator.userId, requestId: req.requestId })
  router.post('/', ...secure, route(async (req, res) => { parse(emptyPromotionQuery, req.query); res.status(201).json({ data: await service.save(null, parse(createPromotionSchema, req.body), actor(req)) }) }))
  router.put('/:id', ...secure, route(async (req, res) => { parse(emptyPromotionQuery, req.query); res.json({ data: await service.save(parse(promotionIdSchema, req.params.id), parse(updatePromotionSchema, req.body), actor(req)) }) }))
  // No permanent deletion or activation shortcut. Deactivation is a revisioned edit.
  router.use(errors)
  return router
}
export function createPublicPromotionsV1Router(runtime, { client = runtime.repository.client, logger = console, now } = {}) {
  const router = Router(), service = new PromotionsService(client, logger, now)
  router.use((_req, res, next) => { res.set({ 'Cache-Control': 'no-store, max-age=0', Pragma: 'no-cache', Expires: '0' }); next() })
  router.get('/', route(async (req, res) => { parse(emptyPromotionQuery, req.query); res.json({ data: await service.publicList() }) }))
  router.use(errors)
  return router
}
