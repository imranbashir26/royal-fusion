import { Router } from 'express'
import multer from 'multer'
import { AUTH_ERROR_CODES } from '../auth/contracts.js'
import {
  createAdminIdentity,
  createOriginGuard,
  requireAuthenticatedCsrf,
  sendCode,
} from '../middleware/authSecurity.js'
import {
  ProductMediaAdminService,
  MediaApiError,
} from '../services/productMediaAdminService.js'
import { CloudinaryService } from '../services/cloudinaryService.js'
import { ProductMediaV2Service } from '../services/productMediaV2Service.js'

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
    files: 1,
  },
})
const mediaV2Upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 } })

export function createAdminMediaV1Router(
  runtime,
  {
    client = runtime.repository?.client,
    logger = console,
    cloudinaryService = new CloudinaryService({ logger }),
  } = {}
) {
  const router = Router({ mergeParams: true })
  const mediaV2 = process.env.MEDIA_V2_ENABLED === 'true'
  const service = mediaV2
    ? new ProductMediaV2Service(client, cloudinaryService, logger, runtime.config.csrfSecret)
    : new ProductMediaAdminService(client, cloudinaryService, logger, runtime.config.csrfSecret)
  const originGuard = createOriginGuard(runtime.config)
  const csrf = requireAuthenticatedCsrf(runtime.config)

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })

  router.use(createAdminIdentity(runtime))

  function permit(allowedPermissions) {
    return (req, res, next) => {
      const keys = req.administrator?.permissions || []
      const authorized =
        keys.includes('*') ||
        allowedPermissions.some((perm) => keys.includes(perm))

      if (!authorized) {
        return sendCode(res, AUTH_ERROR_CODES.PERMISSION_DENIED, req.requestId)
      }
      next()
    }
  }

  function handleFileUpload(req, res, next) {
    ;(mediaV2 ? mediaV2Upload : imageUpload).single('file')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({
              error: {
                code: 'FILE_TOO_LARGE',
                message: mediaV2 ? 'Image exceeds 5 MB or video exceeds 20 MB.' : 'Image exceeds maximum allowed size of 5MB.',
                requestId: req.requestId,
              },
            })
          }
          return res.status(400).json({
            error: {
              code: 'INVALID_FILE_UPLOAD',
              message: err.message,
              requestId: req.requestId,
            },
          })
        }
        return next(err)
      }
      next()
    })
  }

  router.get('/capabilities', permit(['products.read', 'products.manage', 'media.commerce.manage']), route(async (req, res) => {
    res.json({ data: { mediaV2, imageLimits: { standard: 10, tester: 5, testerPack: 5 },
      videoLimits: mediaV2 ? { standard: 2, tester: 1, testerPack: 1 } : { standard: 0, tester: 0, testerPack: 0 } },
      meta: { requestId: req.requestId } })
  }))

  router.get('/product/:productId', permit(['products.read', 'products.manage', 'media.commerce.manage']), route(async (req, res) => {
    if (!mediaV2) throw new MediaApiError(503, 'MEDIA_MIGRATION_REQUIRED', 'Product media v2 is not enabled.')
    const data = await service.listProductMedia(req.params.productId)
    res.json({ data, meta: { requestId: req.requestId } })
  }))

  router.patch('/video-order', permit(['products.manage', 'media.commerce.manage']), originGuard, csrf, route(async (req, res) => {
    if (!mediaV2) throw new MediaApiError(503, 'MEDIA_MIGRATION_REQUIRED', 'Product media v2 is not enabled.')
    const data = await service.reorderVideos({ productId: req.body?.productId, mediaIds: req.body?.mediaIds,
      actor: { userId: req.administrator.userId, requestId: req.requestId } })
    res.json({ data, meta: { requestId: req.requestId } })
  }))

  // Upload endpoint: POST /api/v1/admin/media
  router.post(
    '/',
    permit(['products.manage', 'media.commerce.manage']),
    originGuard,
    csrf,
    handleFileUpload,
    route(async (req, res) => {
      if (!req.file) {
        throw new MediaApiError(400, 'MISSING_FILE', 'No image file was provided.')
      }

      const productId = req.body?.productId || req.params?.productId
      const mediaType = req.body?.mediaType
      const altText = req.body?.altText || ''
      const displayOrder = req.body?.displayOrder
        ? Number(req.body.displayOrder)
        : undefined

      const result = await service.uploadProductMedia({
        productId,
        mediaType,
        file: req.file,
        altText,
        displayOrder,
        replaceId: req.body?.replaceId,
        replaceUrl: req.body?.replaceUrl,
        expectedRevision: req.body?.expectedRevision,
        actor: {
          userId: req.administrator.userId,
          requestId: req.requestId,
        },
      })

      res.status(201).json({
        data: result,
        meta: { requestId: req.requestId },
      })
    })
  )

  router.post(
    '/staged/claim',
    permit(['products.manage', 'media.commerce.manage']),
    originGuard,
    csrf,
    route(async (req, res) => {
      const result = await service.claimStagedMedia({
        productId: req.body?.productId,
        uploadToken: req.body?.uploadToken,
        actor: { userId: req.administrator.userId, requestId: req.requestId },
      })
      res.json({ data: result, meta: { requestId: req.requestId } })
    })
  )

  router.delete(
    '/staged',
    permit(['products.manage', 'media.delete', 'media.commerce.manage']),
    originGuard,
    csrf,
    route(async (req, res) => {
      const result = await service.deleteStagedMedia({
        uploadToken: req.body?.uploadToken,
        actor: { userId: req.administrator.userId, requestId: req.requestId },
      })
      res.json({ data: result, meta: { requestId: req.requestId } })
    })
  )

  // Delete endpoint: DELETE /api/v1/admin/media or /api/v1/admin/media/:mediaId
  router.delete(
    '/',
    permit(['products.manage', 'media.delete', 'media.commerce.manage']),
    originGuard,
    csrf,
    route(async (req, res) => {
      const productId = req.body?.productId || req.query?.productId || req.params?.productId
      const mediaId = req.body?.mediaId || req.query?.mediaId
      const secureUrl = req.body?.secureUrl || req.query?.secureUrl

      const result = await service.deleteProductMedia({
        productId,
        mediaId,
        secureUrl,
        actor: {
          userId: req.administrator.userId,
          requestId: req.requestId,
        },
      })

      res.json({
        data: result,
        meta: { requestId: req.requestId },
      })
    })
  )

  router.delete(
    '/:mediaId',
    permit(['products.manage', 'media.delete', 'media.commerce.manage']),
    originGuard,
    csrf,
    route(async (req, res) => {
      const productId = req.body?.productId || req.query?.productId || req.params?.productId
      const mediaId = req.params.mediaId
      const secureUrl = req.body?.secureUrl || req.query?.secureUrl

      const result = await service.deleteProductMedia({
        productId,
        mediaId,
        secureUrl,
        actor: {
          userId: req.administrator.userId,
          requestId: req.requestId,
        },
      })

      res.json({
        data: result,
        meta: { requestId: req.requestId },
      })
    })
  )

  // Centralized media error handler
  router.use((error, req, res, next) => {
    if (!(error instanceof MediaApiError)) return next(error)
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        requestId: req.requestId,
      },
    })
  })

  return router
}

function route(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res)).catch(next)
}
