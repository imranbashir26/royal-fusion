import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { policyRelease } from '../../../shared/policyPages.js'
import { createAdminIdentity, sendCode } from '../middleware/authSecurity.js'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import { createPolicyEditorialService, createPolicyPublicService, PolicyReadError } from '../services/policySource.js'
import { SanityEditorialReadError } from '../services/sanityEditorialSource.js'

const noQuery = req => Object.keys(req.query).length === 0
function readonly(router) {
  router.use((_req, res, next) => { res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' }); next() })
  router.use((req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method)) return next()
    res.set('Allow', 'GET, HEAD, OPTIONS')
    return req.method === 'OPTIONS' ? res.sendStatus(204) : res.status(405).json({ error: { code: 'POLICY_READ_ONLY', message: 'Policy writes are not available through this API.' } })
  })
}
function failure(error, req, res) {
  const safe = error instanceof PolicyReadError || error instanceof SanityEditorialReadError ? error : new PolicyReadError()
  res.status(safe.status).json({ error: { code: safe.code, message: safe.message, requestId: req.requestId } })
}
export function createAdminPoliciesV1Router(runtime, { sourceFactory = createPolicyEditorialService, environment = process.env } = {}) {
  const router = Router()
  router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); res.vary('Cookie'); next() })
  router.use(createAdminIdentity(runtime))
  // No existing staff permission authorizes policies. Only the existing Owner
  // wildcard is accepted; seo.manage/blogs.manage/homepage.manage do not imply it.
  router.use((req, res, next) => req.administrator.permissions.includes('*') ? next() : sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId))
  readonly(router)
  router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next() })
  router.use(rateLimit({ windowMs: 60000, limit: 45, standardHeaders: true, legacyHeaders: false }))
  router.get('/', async (req, res) => {
    try { if (!noQuery(req)) throw new PolicyReadError('POLICY_INVALID_REQUEST'); res.json({ data: await sourceFactory({ environment }).list() }) }
    catch (error) { failure(error, req, res) }
  })
  router.get('/:key/preview', async (req, res) => {
    try { if (!noQuery(req)) throw new PolicyReadError('POLICY_INVALID_REQUEST'); res.json({ data: await sourceFactory({ environment }).preview(req.params.key) }) }
    catch (error) { failure(error, req, res) }
  })
  return router
}
export function createPublicPoliciesV1Router({ enabled = policyRelease.publicDeliveryEnabled, sourceFactory = createPolicyPublicService, environment = process.env } = {}) {
  const router = Router(); readonly(router)
  router.get('/:key', async (req, res) => {
    if (!enabled) return res.status(404).json({ error: { code: 'POLICY_DELIVERY_DISABLED', message: 'CMS policy delivery is not enabled.' } })
    try { if (!noQuery(req)) throw new PolicyReadError('POLICY_INVALID_REQUEST'); res.json({ data: await sourceFactory({ environment }).get(req.params.key) }) }
    catch (error) { failure(error, req, res) }
  })
  return router
}
