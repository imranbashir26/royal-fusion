import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import { createAdminIdentity, sendCode } from '../middleware/authSecurity.js'
import { AdminReportsService } from '../services/adminReportsService.js'

const querySchema = z.strictObject({
  period: z.enum(['weekly', 'monthly', 'yearly', 'custom']).default('monthly'),
  offset: z.coerce.number().int().min(-120).max(0).default(0),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
})
const inventorySchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).refine(value => !/[\u0000-\u001f\u007f]/.test(value)).default(''),
  stock: z.enum(['all', 'low', 'out']).default('all'),
  type: z.enum(['all', 'Perfume', 'Attar', 'Tester']).default('all'),
  export: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
})

export function createAdminReportsV1Router(runtime, { client = runtime.repository.client, logger = console } = {}) {
  const router = Router()
  const service = new AdminReportsService(client, logger)
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
  router.use(createAdminIdentity(runtime))
  router.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }))
  const failed = (error, req, res) => {
    const code = ['INVALID_REPORT_PERIOD', 'REPORT_LIMIT_EXCEEDED', 'REPORT_DATA_INVALID'].includes(error?.message) ? error.message : 'REPORT_UNAVAILABLE'
    logger.warn?.({ event: 'admin_report.request_failed', requestId: req.requestId, category: code })
    res.status(code === 'INVALID_REPORT_PERIOD' ? 400 : code === 'REPORT_LIMIT_EXCEEDED' ? 422 : 503).json({ error: { code,
      message: code === 'REPORT_LIMIT_EXCEEDED' ? 'The report exceeds the 10,000-record safety limit. Choose a shorter period; no partial figures are shown.' : code === 'INVALID_REPORT_PERIOD' ? 'Check the reporting period.' : code === 'REPORT_DATA_INVALID' ? 'Saved financial values could not be reconciled. Reporting was stopped.' : 'Reporting data is temporarily unavailable.', requestId: req.requestId } })
  }
  router.get('/inventory', async (req, res) => {
    const permissions = req.administrator.permissions
    if (!permissions.includes('*') && (!permissions.includes('orders.read') || !permissions.includes('products.read'))) return sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId)
    const parsed = inventorySchema.safeParse(req.query)
    if (!parsed.success) return res.status(400).json({ error: { code: 'INVALID_INVENTORY_FILTER', message: 'Check the inventory filters.', requestId: req.requestId } })
    try { res.json({ data: await service.inventoryAlerts(parsed.data) }) } catch (error) { failed(error, req, res) }
  })
  router.get('/', async (req, res) => {
    if (!req.administrator.permissions.some(key => key === '*' || key === 'orders.read')) return sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId)
    const parsed = querySchema.safeParse(req.query)
    if (!parsed.success) return res.status(400).json({ error: { code: 'INVALID_REPORT_PERIOD', message: 'Check the reporting period.', requestId: req.requestId } })
    try {
      const data = await service.report(parsed.data, req.administrator.permissions)
      res.json({ data, meta: { requestId: req.requestId } })
    } catch (error) {
      failed(error, req, res)
    }
  })
  return router
}
