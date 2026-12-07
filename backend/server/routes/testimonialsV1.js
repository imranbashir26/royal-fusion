import { Router } from 'express'
import { z } from 'zod'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import { createAdminIdentity, createOriginGuard, requireAuthenticatedCsrf, sendCode } from '../middleware/authSecurity.js'
import { reviewIdSchema, reviewProductSearchSchema } from '../schemas/reviewsV1.js'
import { ReviewApiError } from '../services/reviewsV1Service.js'
import { TestimonialsService } from '../services/testimonialsService.js'

const listSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().pipe(z.union([z.literal(10), z.literal(20), z.literal(50)])).default(20),
  search: z.string().trim().max(120).refine(value => !/[\u0000-\u001f\u007f]/.test(value)).default(''),
  productId: z.uuid().optional(), rating: z.coerce.number().int().min(1).max(5).optional(),
  featured: z.enum(['all','featured','not_featured']).default('all'),
  sort: z.enum(['newest','oldest','rating_high','rating_low']).default('newest'),
})
const updateSchema = z.strictObject({ featured: z.boolean(), expectedUpdatedAt: z.string().datetime({ offset: true }) })
const parse = (schema, input) => { const value = schema.safeParse(input); if (!value.success) throw new ReviewApiError(400, 'INVALID_TESTIMONIAL_REQUEST', 'Check the testimonial request and saved revision.'); return value.data }
const route = handler => (req, res, next) => Promise.resolve(handler(req, res)).catch(next)
function errors(error, req, res, next) {
  // Session errors must reach the established auth handler (401/403), so the
  // browser clears private records rather than treating expiry as a stale 503.
  if (!(error instanceof ReviewApiError)) return next(error)
  res.status(error.status).json({ error: { code: error.code, message: error.message, requestId: req.requestId } })
}
const headers = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() }

export function createPublicTestimonialsV1Router(runtime, { client = runtime.repository.client, logger = console } = {}) {
  const router = Router(), service = new TestimonialsService(client, logger)
  router.use(headers)
  router.get('/', route(async (req, res) => { parse(z.strictObject({}), req.query); res.json({ data: await service.publicList() }) }))
  router.use(errors)
  return router
}
export function createAdminTestimonialsV1Router(runtime, { client = runtime.repository.client, logger = console } = {}) {
  const router = Router(), service = new TestimonialsService(client, logger)
  router.use(headers, createAdminIdentity(runtime))
  router.use((req, res, next) => req.administrator.permissions.some(key => key === '*' || key === 'homepage.manage')
    ? next() : sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId))
  router.get('/', route(async (req, res) => res.json({ data: await service.list(parse(listSchema, req.query)) })))
  router.get('/products', route(async (req, res) => res.json({ data: await service.filterProducts(parse(reviewProductSearchSchema, req.query)) })))
  router.get('/:id', route(async (req, res) => res.json({ data: await service.getPreview(parse(reviewIdSchema, req.params.id)) })))
  router.patch('/:id', createOriginGuard(runtime.config), requireAuthenticatedCsrf(runtime.config), route(async (req, res) => {
    const id = parse(reviewIdSchema, req.params.id), input = parse(updateSchema, req.body)
    res.json({ data: await service.curate(id, input, { userId: req.administrator.userId, requestId: req.requestId }) })
  }))
  router.use(errors)
  return router
}
