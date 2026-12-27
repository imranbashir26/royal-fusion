import 'dotenv/config'
import bcrypt from 'bcryptjs'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { authRouter } from './routes/auth.js'
import { createAuthV1Router } from './routes/authV1.js'
import { createCustomerAccountV1Router } from './routes/customerAccountV1.js'
import {GuestConfirmationService} from './services/guestConfirmationService.js'
import {GuestOrderViewService} from './services/guestOrderViewService.js'
import {createGuestOrderViewsV1Router} from './routes/guestOrderViewsV1.js'
import {createGuestConfirmationOperationsV1Router} from './routes/guestConfirmationOperationsV1.js'
import { createWhatsAppAdminV1Router } from './routes/whatsappAdminV1.js'
import {claimBodyParser} from './routes/guestOrderClaimsV1.js'
import { adminRouter } from './routes/admin.js'
import { createAdminProductsV1Router } from './routes/adminProductsV1.js'
import { createAdminCategoriesV1Router } from './routes/adminCategoriesV1.js'
import { createAdminCollectionsV1Router } from './routes/adminCollectionsV1.js'
import { createAdminPromotionsV1Router, createPublicPromotionsV1Router } from './routes/promotionsV1.js'
import { createAdminMediaV1Router } from './routes/adminMediaV1.js'
import { createAdminFragranceFinderV1Router, createPublicFragranceFinderV1Router } from './routes/fragranceFinderV1.js'
import { createAdminReviewsV1Router, createPublicReviewsV1Router } from './routes/reviewsV1.js'
import { createAdminSettingsV1Router } from './routes/settingsV1.js'
import { createAdminContactV1Router, createPublicContactV1Router } from './routes/contactV1.js'
import { createAdminFragranceRequestsRouter, createPublicFragranceRequestsRouter } from './routes/fragranceRequestsV1.js'
import { createAdminPhase3V1Router } from './routes/adminPhase3V1.js'
import { createOrdersV1Router } from './routes/ordersV1.js'
import { createOrdersV2Router } from './routes/ordersV2.js'
import { checkoutPolicyFromEnvironment } from './services/checkoutExecutionPolicy.js'
import { createAdminOrdersV1Router } from './routes/adminOrdersV1.js'
import { createAdminReportsV1Router } from './routes/adminReportsV1.js'
import { createAdminBlogsV1Router } from './routes/adminBlogsV1.js'
import { createAdminPoliciesV1Router, createPublicPoliciesV1Router } from './routes/policiesV1.js'
import { createAdminTestimonialsV1Router, createPublicTestimonialsV1Router } from './routes/testimonialsV1.js'
import { mediaRouter } from './routes/media.js'
import { createTesterPacksV2Router } from './routes/testerPacksV2.js'
import { createCatalogPricesV2Router } from './routes/catalogPricesV2.js'
import {createSaleSchedulingPolicy,saleSchedulingConfigured} from './services/saleSchedulingPolicy.js'
import { publicRouter } from './routes/public.js'
import { mountSanityBlogApi } from './services/blogActivation.js'
import { createSiteDiscoveryRouter } from './routes/siteDiscovery.js'
import { configuredSiteDiscoveryLoader } from './services/siteDiscoverySource.js'
import { metadataCanonicalOrigin } from '../../shared/metadataPolicy.js'
import { updateDb, nowIso } from './utils/database.js'
import { validateRuntimeEnv } from './utils/env.js'
import { sanitizeBody } from './utils/sanitize.js'
import { createAuthRuntime } from './auth/runtime.js'
import { AUTH_ERROR_CODES } from './auth/contracts.js'
import { getAuthReadiness, isAllowedCorsOrigin } from './auth/config.js'
import {
  authErrorHandler,
  createRedactedErrorHandler,
  createRedactedRequestLogger,
  requestContext,
} from './middleware/authSecurity.js'
import {
  checkSupabaseConnectivity,
  getDatabaseProvider,
  isSupabaseConfigured,
} from './services/supabaseClient.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const port = Number(process.env.PORT || 4177)

const authConfig = validateRuntimeEnv()
const checkoutPolicy = checkoutPolicyFromEnvironment({
  NODE_ENV: authConfig.environment,
  CHECKOUT_ORDERING_ENABLED: process.env.CHECKOUT_ORDERING_ENABLED,
})
const authRuntime = createAuthRuntime({ config: authConfig })
const guestConfirmations = new GuestConfirmationService({client:authRuntime.repository.client,linkingEnabled:authConfig.guestOrderLinkingEnabled})
const guestViews = new GuestOrderViewService({client:authRuntime.repository.client})
const saleScheduling = createSaleSchedulingPolicy(authRuntime.repository.client, {enabled: saleSchedulingConfigured(process.env)})
if (authConfig.trustProxy) app.set('trust proxy', 1)

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}))
app.use(requestContext)
if (authConfig.environment !== 'test') app.use(createRedactedRequestLogger())
app.use(cors({
  origin(origin, callback) {
    if (isAllowedCorsOrigin(origin, authConfig)) return callback(null, true)
    return callback(Object.assign(new Error('Origin not allowed by CORS.'), {
      status: 403,
      code: AUTH_ERROR_CODES.ORIGIN_NOT_ALLOWED,
    }))
  },
  credentials: true,
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'X-RF-CSRF', 'X-Request-ID', 'Authorization'],
}))
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 400,
  standardHeaders: true,
  legacyHeaders: false
}))
await mountSanityBlogApi(app)
// New discovery delivery remains unpublished. Do not change publication holds or
// hosting document rewrites without a separately approved indexing release.
let discoveryLoader
app.use(createSiteDiscoveryRouter({
  canonicalReady: () => authConfig.allowedOrigins[0] === metadataCanonicalOrigin,
  loadSnapshot: signal => {
    discoveryLoader ??= configuredSiteDiscoveryLoader({ client: authRuntime.repository.client })
    return discoveryLoader(signal)
  },
}))
app.use('/api/v1/public/contact', cookieParser(), createPublicContactV1Router(authRuntime))
app.use('/api/v1/public/fragrance-requests', cookieParser(), createPublicFragranceRequestsRouter(authRuntime))
app.use('/api/v1/admin/fragrance-requests', cookieParser(), createAdminFragranceRequestsRouter(authRuntime))
app.use('/api/v1/admin/contact-messages', cookieParser(), createAdminContactV1Router(authRuntime))
for (const resource of ['customers', 'coupons', 'seo']) {
  app.use(`/api/v1/admin/${resource}`, cookieParser(), createAdminPhase3V1Router(authRuntime, resource))
}
app.use('/api/v2/admin/tester-packs', express.json({ limit: '32kb' }))
app.use('/api/v2/public/checkout/quote', express.json({ limit: '32kb' }))
app.use('/api/v2/public/orders', express.json({ limit: '32kb' }))
app.use((error,req,res,next)=>{
  if (['/api/v2/public/checkout/quote','/api/v2/public/orders'].includes(req.path.replace(/\/+$/,'').toLowerCase())
      && (error.type === 'entity.parse.failed' || error.type === 'entity.too.large')) {
    return res.status(error.status ?? 400).json({error:{code:'INVALID_CHECKOUT_REQUEST',message:'Please check your checkout information.',requestId:req.requestId}})
  }
  next(error)
})
// Claim credentials belong only in this bounded JSON body, never parser error text.
app.use('/api/v1/public/order-view',cookieParser(),createGuestOrderViewsV1Router(authRuntime,guestViews))
app.use('/api/v1/customer/order-claims',...claimBodyParser())
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use('/api/v1/auth', createAuthV1Router(authRuntime))
app.use('/api/v1/customer', createCustomerAccountV1Router(authRuntime))
app.use(sanitizeBody)
app.use('/api/v2/admin/tester-packs', createTesterPacksV2Router(authRuntime, {saleScheduling,checkoutPolicy}))
app.use('/api/v2/public/tester-packs', createTesterPacksV2Router(authRuntime, { publicOnly: true,checkoutPolicy }))
app.use('/api/v2/public/catalog', createCatalogPricesV2Router(authRuntime))
app.use('/api/v1/admin/products', createAdminProductsV1Router(authRuntime, {saleScheduling}))
app.use('/api/v1/admin/categories', createAdminCategoriesV1Router(authRuntime))
app.use('/api/v1/admin/collections', createAdminCollectionsV1Router(authRuntime))
app.use('/api/v1/admin/promotions', createAdminPromotionsV1Router(authRuntime))
app.use('/api/v1/public/promotions', createPublicPromotionsV1Router(authRuntime))
app.use('/api/v1/admin/media', createAdminMediaV1Router(authRuntime))
app.use('/api/v1/admin/fragrance-finder', createAdminFragranceFinderV1Router(authRuntime))
app.use('/api/v1/public/fragrance-finder', createPublicFragranceFinderV1Router(authRuntime))
app.use('/api/v1/admin/reviews', createAdminReviewsV1Router(authRuntime))
app.use('/api/v1/public/reviews', createPublicReviewsV1Router(authRuntime))
app.use('/api/v1/admin/settings', createAdminSettingsV1Router(authRuntime))
  app.use('/api/v1/public', createOrdersV1Router(authRuntime,{checkoutPolicy}))
app.use('/api/v2/public', createOrdersV2Router(authRuntime,{checkoutPolicy}))
  app.use('/api/v1/admin/orders', createAdminOrdersV1Router(authRuntime))
app.use('/api/v1/admin/order-confirmations',createGuestConfirmationOperationsV1Router(authRuntime,guestConfirmations,guestViews))
app.use('/api/v1/admin/whatsapp', createWhatsAppAdminV1Router(authRuntime))
app.use('/api/v1/admin/reports', createAdminReportsV1Router(authRuntime))
app.use('/api/v1/admin/blogs', createAdminBlogsV1Router(authRuntime))
app.use('/api/v1/admin/policies', createAdminPoliciesV1Router(authRuntime))
app.use('/api/v1/public/policies', createPublicPoliciesV1Router())
app.use('/api/v1/admin/testimonials', createAdminTestimonialsV1Router(authRuntime))
app.use('/api/v1/public/testimonials', createPublicTestimonialsV1Router(authRuntime))
app.use('/api/v1/admin/products/:productId/media', createAdminMediaV1Router(authRuntime))
app.use('/uploads', express.static(path.resolve(__dirname, 'uploads')))

app.get('/api/health', async (_req, res) => {
  const authReadiness = getAuthReadiness(authConfig)
  res.json({
    status: 'ok',
    databaseProvider: getDatabaseProvider(),
    supabaseConfigured: isSupabaseConfigured(),
    supabaseConnectivity: await checkSupabaseConnectivity(),
    authenticationConfigured: authReadiness.configured,
    authenticationStatus: authReadiness.status,
  })
})

app.use('/api/public', publicRouter)
if (authConfig.environment !== 'production' && authConfig.adminProvider === 'prototype') {
  app.use('/api/admin/auth', authRouter)
  app.use('/api/admin/media', mediaRouter)
  app.use('/api/admin', adminRouter)
}

app.use(authErrorHandler(authConfig))
app.use(createRedactedErrorHandler())

await maybeCreateFirstAdmin(authConfig)

const server = app.listen(port, () => {
  guestConfirmations.start()
  guestViews.worker.start()
  console.log(`Royal Fusion API running on http://127.0.0.1:${port}`)
})

let shuttingDown = false
function shutdown() {
  if (shuttingDown) return
  shuttingDown = true
  guestConfirmations.stop()
  guestViews.worker.stop()
  const deadline = setTimeout(() => {
    server.closeAllConnections()
    process.exit(1)
  }, 15000)
  deadline.unref()
  server.close(() => { clearTimeout(deadline); process.exit(0) })
  server.closeIdleConnections()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)

async function maybeCreateFirstAdmin(config) {
  if (config.environment === 'production' || config.adminProvider !== 'prototype') return
  const email = process.env.ADMIN_EMAIL
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password) return

  await updateDb(async (db) => {
    if (db.users.length > 0) return
    db.users.push({
      id: 'user-owner',
      name: process.env.ADMIN_NAME || 'Royal Fusion Owner',
      email,
      role: 'Owner/Admin',
      status: 'Active',
      passwordHash: await bcrypt.hash(password, 12),
      createdAt: nowIso(),
      updatedAt: nowIso()
    })
  })
}
