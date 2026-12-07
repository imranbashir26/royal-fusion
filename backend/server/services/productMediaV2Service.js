import { validateImageFile, MediaSecurityError } from '../utils/imageSecurity.js'
import { validateVideoFile, VideoSecurityError } from '../utils/videoSecurity.js'
import { MediaApiError, ProductMediaAdminService } from './productMediaAdminService.js'
import { CloudinaryServiceError } from './cloudinaryService.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const IMAGE_SLOTS = new Set(['main', 'gallery', 'card', 'cardHover'])
const DEFINITIVE_ATTACH_CODES = new Set(['22023', '23505', '23514', '42501', 'P0001', 'P0002', 'PGRST202'])

async function attachWithLostResponseRecovery(client, args) {
  let ambiguous = false
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await client.rpc('attach_product_media_v2', args)
      if (result.data?.id && !result.error) return { ...result, outcome: 'confirmed' }
      if (result.error && DEFINITIVE_ATTACH_CODES.has(result.error.code)) {
        return { ...result, outcome: ambiguous ? 'ambiguous' : 'rejected' }
      }
      ambiguous = true
    } catch (error) {
      ambiguous = true
      if (attempt === 1) return { error, outcome: 'ambiguous' }
    }
  }
  return { error: new Error('Attachment outcome unresolved'), outcome: 'ambiguous' }
}

function mediaDatabaseError(error) {
  const message = String(error?.message ?? '')
  if (message.includes('PRODUCT_IMAGE_LIMIT') || message.includes('PRODUCT_VIDEO_LIMIT')) {
    return new MediaApiError(409, 'MEDIA_LIMIT_REACHED', 'This product has reached its image or video allowance.')
  }
  if (message.includes('CATALOG_STALE')) return new MediaApiError(409, 'CATALOG_STALE', 'Product media changed. Reopen the product and try again.')
  if (message.includes('MEDIA_ALREADY_OWNED')) return new MediaApiError(409, 'MEDIA_ALREADY_CLAIMED', 'This media belongs to another product.')
  if (message.includes('MAIN_IMAGE_REQUIRED')) return new MediaApiError(409, 'MAIN_IMAGE_REQUIRED', 'Replace the main image before deleting it.')
  if (message.includes('INVALID_VIDEO_ORDER')) return new MediaApiError(400, 'INVALID_VIDEO_ORDER', 'Video order does not match this product.')
  if (message.includes('INVALID_MEDIA_ATTACHMENT') || message.includes('INVALID_MEDIA_REPLACEMENT') || message.includes('MEDIA_NOT_REFERENCED')) {
    return new MediaApiError(400, 'INVALID_MEDIA_REQUEST', 'Media attachment or replacement is invalid.')
  }
  if (message.includes('PRODUCT_NOT_FOUND') || message.includes('MEDIA_NOT_FOUND')) return new MediaApiError(404, 'MEDIA_NOT_FOUND', 'Product or media was not found.')
  if (error?.code === 'PGRST202' || message.includes('attach_product_media_v2') || message.includes('remove_product_media_v2')) {
    return new MediaApiError(503, 'MEDIA_MIGRATION_REQUIRED', 'The media database migration is not available.')
  }
  return new MediaApiError(503, 'MEDIA_SERVICE_ERROR', 'The media operation could not be completed.')
}

export class ProductMediaV2Service extends ProductMediaAdminService {
  async uploadProductMedia({ productId, mediaType, file, altText = '', displayOrder, replaceId, replaceUrl, expectedRevision, actor }) {
    if (!productId) {
      if (mediaType === 'video') throw new MediaApiError(400, 'PRODUCT_REQUIRED', 'Save the product before adding videos.')
      return super.uploadProductMedia({ productId, mediaType, file, altText, displayOrder, actor })
    }
    if (!UUID.test(productId)) throw new MediaApiError(400, 'INVALID_REQUEST', 'Product ID is invalid.')
    if (mediaType !== 'video' && !IMAGE_SLOTS.has(mediaType)) throw new MediaApiError(400, 'INVALID_MEDIA_TYPE', 'Choose an image slot or video.')
    if (!file?.buffer) throw new MediaApiError(400, 'MISSING_FILE', 'Choose an image or MP4 video.')
    try {
      if (mediaType === 'video') validateVideoFile(file)
      else validateImageFile(file)
    } catch (error) {
      if (error instanceof VideoSecurityError || error instanceof MediaSecurityError) {
        throw new MediaApiError(error.status, error.code, error.message)
      }
      throw error
    }
    const client = this.requireClient()
    const { data: product, error } = await client.from('products')
      .select('id,name,commerce_kind,catalog_revision').eq('id', productId).maybeSingle()
    if (error) throw mediaDatabaseError(error)
    if (!product) throw new MediaApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.')
    if (mediaType !== 'video' && ['tester', 'tester_pack'].includes(product.commerce_kind)) {
      throw new MediaApiError(409, 'STAGED_MEDIA_REQUIRED', 'Use a staged image upload and revisioned tester catalog save.')
    }
    let uploaded
    let attached = false
    let attachmentOutcome = 'not_attempted'
    try {
      uploaded = mediaType === 'video'
        ? await this.cloudinaryService.uploadVideoBuffer(file.buffer, { productId })
        : await this.uploadToCloudinary(file, productId, mediaType)
      if (!/^https:\/\/res\.cloudinary\.com\//.test(uploaded?.secureUrl || '') ||
        !uploaded?.publicId?.startsWith(`royal-fusion/products/${productId}/`) ||
        mediaType === 'video' && (uploaded.resourceType !== 'video' || uploaded.format !== 'mp4' ||
          !Number.isFinite(Number(uploaded.duration)) || Number(uploaded.duration) <= 0 || Number(uploaded.duration) > 30)) {
        throw new MediaApiError(502, 'INVALID_MEDIA_RESULT', 'Media provider returned an invalid upload result.')
      }
      const attachArgs = {
        p_product_id: productId, p_public_id: uploaded.publicId, p_secure_url: uploaded.secureUrl,
        p_media_type: mediaType === 'video' ? 'video' : 'image',
        p_slot: mediaType, p_alt_text: altText,
        p_display_order: displayOrder ?? null, p_replace_id: replaceId ?? null,
        p_expected_revision: expectedRevision ?? null, p_replace_url: replaceUrl ?? null,
      }
      const { data, error: attachError, outcome } = await attachWithLostResponseRecovery(client, attachArgs)
      attachmentOutcome = outcome
      if (attachError) throw mediaDatabaseError(attachError)
      if (!data?.id) throw new MediaApiError(503, 'MEDIA_SERVICE_ERROR', 'Media attachment was not confirmed.')
      attached = true
      await this.cleanupRetiredBatch(client, data, mediaType)
      await this.audit(mediaType === 'video' ? 'product_media.video_upload' : 'product_media.upload',
        { productId, publicId: uploaded.publicId, secureUrl: uploaded.secureUrl, mediaType }, actor)
      return { ...uploaded, mediaId: data.id, mediaType, productId, catalogRevision: data.catalogRevision,
        posterUrl: mediaType === 'video' ? uploaded.secureUrl.replace(/\.mp4(?:\?.*)?$/i, '.jpg') : undefined }
    } catch (caught) {
      if (!attached && uploaded?.publicId) {
        await this.cleanupFailedUpload(client, uploaded.publicId,
          mediaType === 'video' ? 'video' : 'image', uploaded.secureUrl, productId, attachmentOutcome)
      }
      if (caught instanceof MediaApiError) throw caught
      if (caught instanceof CloudinaryServiceError) throw new MediaApiError(caught.status, caught.code, caught.message)
      throw mediaDatabaseError(caught)
    }
  }

  async claimStagedMedia({ productId, uploadToken, actor }) {
    if (!UUID.test(productId || '')) throw new MediaApiError(400, 'INVALID_REQUEST', 'Product ID is invalid.')
    const staged = this.verifyStagedMedia(uploadToken, actor)
    const client = this.requireClient()
    const { data, error: attachError } = await attachWithLostResponseRecovery(client, {
      p_product_id: productId, p_public_id: staged.publicId, p_secure_url: staged.secureUrl,
      p_media_type: 'image', p_slot: staged.mediaType,
      p_alt_text: '', p_display_order: null, p_replace_id: null, p_expected_revision: null, p_replace_url: null,
      p_claim_only: true,
    })
    if (attachError) throw mediaDatabaseError(attachError)
    if (!data?.id) throw new MediaApiError(503, 'MEDIA_SERVICE_ERROR', 'Media attachment was not confirmed.')
    await this.cleanupRetiredBatch(client, data, 'image')
    await this.audit('product_media.claim', { productId, publicId: staged.publicId, secureUrl: staged.secureUrl }, actor)
    return { success: true, productId, secureUrl: staged.secureUrl, catalogRevision: data.catalogRevision }
  }

  async deleteProductMedia({ productId, mediaId, secureUrl, actor }) {
    if (!UUID.test(productId || '') || !mediaId && !secureUrl) throw new MediaApiError(400, 'INVALID_REQUEST', 'Product and media are required.')
    const client = this.requireClient()
    let query = client.from('product_media').select('id,product_id,media_type,secure_url,cloudinary_public_id').eq('product_id', productId)
    query = mediaId ? query.eq('id', mediaId) : query.eq('secure_url', secureUrl)
    const { data: row, error } = await query.maybeSingle()
    if (error) throw mediaDatabaseError(error)
    if (!row) throw new MediaApiError(404, 'MEDIA_NOT_FOUND', 'Media not found.')
    const { data, error: removeError } = await client.rpc('remove_product_media_v2', { p_product_id: productId, p_media_id: row.id })
    if (removeError) throw mediaDatabaseError(removeError)
    await this.cleanupRetired(client, data.publicId, row.media_type, row.secure_url)
    await this.audit('product_media.delete', { productId, mediaId: row.id, publicId: row.cloudinary_public_id }, actor)
    return { success: true, productId, removedUrl: row.secure_url, catalogRevision: data.catalogRevision }
  }

  async listProductMedia(productId) {
    if (!UUID.test(productId || '')) throw new MediaApiError(400, 'INVALID_REQUEST', 'Product ID is invalid.')
    const client = this.requireClient()
    const { data: product, error: productError } = await client.from('products')
      .select('id,commerce_kind,main_image_url,gallery_urls,card_image_url,card_hover_image_url,catalog_revision')
      .eq('id', productId).maybeSingle()
    if (productError) throw mediaDatabaseError(productError)
    if (!product) throw new MediaApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.')
    const { data: rows, error } = await client.from('product_media')
      .select('id,secure_url,cloudinary_public_id,media_type,alt_text,display_order,is_primary')
      .eq('product_id', productId).order('display_order', { ascending: true })
    if (error) throw mediaDatabaseError(error)
    const images = new Set([product.main_image_url, ...(product.gallery_urls ?? []), product.card_image_url, product.card_hover_image_url].filter(Boolean))
    const videos = (rows ?? []).filter((row) => row.media_type === 'video')
    return { images: images.size, videos: videos.length,
      limits: product.commerce_kind === 'standard' ? { images: 10, videos: 2 } : { images: 5, videos: 1 },
      items: (rows ?? []).map((row) => ({ id: row.id, url: row.secure_url,
        publicId: row.cloudinary_public_id, mediaType: row.media_type, altText: row.alt_text,
        displayOrder: row.display_order, isPrimary: row.is_primary,
        posterUrl: row.media_type === 'video' ? row.secure_url.replace(/\.mp4(?:\?.*)?$/i, '.jpg') : undefined })),
      catalogRevision: String(product.catalog_revision) }
  }

  async reorderVideos({ productId, mediaIds, actor }) {
    if (!UUID.test(productId || '') || !Array.isArray(mediaIds) || mediaIds.some((id) => !UUID.test(id))) {
      throw new MediaApiError(400, 'INVALID_REQUEST', 'A valid product and video order are required.')
    }
    const { data, error } = await this.requireClient().rpc('reorder_product_videos_v2', {
      p_product_id: productId, p_media_ids: mediaIds,
    })
    if (error) throw mediaDatabaseError(error)
    await this.audit('product_media.reorder', { productId, mediaIds }, actor)
    return data
  }

  async cleanupRetired(client, publicId, mediaType, secureUrl) {
    if (!publicId) return
    await this.deferProviderCleanup(client, { publicId, mediaType, secureUrl, outcome: 'retired' })
  }

  async cleanupRetiredBatch(client, result, fallbackMediaType) {
    const assets = Array.isArray(result.retiredAssets) ? result.retiredAssets
      : (result.retiredPublicId ? [{ publicId: result.retiredPublicId }] : [])
    const seen = new Set()
    for (const asset of assets) {
      if (!asset?.publicId || seen.has(asset.publicId)) continue
      seen.add(asset.publicId)
      await this.cleanupRetired(client, asset.publicId, asset.mediaType ?? fallbackMediaType, asset.secureUrl)
    }
  }

  async cleanupFailedUpload(client, publicId, mediaType, secureUrl, productId, outcome = 'ambiguous') {
    await this.deferProviderCleanup(client, { publicId, mediaType, secureUrl, productId, outcome })
  }

  async deferProviderCleanup(client, evidence) {
    let referenceState = 'unknown'
    try {
      referenceState = await this.hasSavedReference(client, evidence.publicId, evidence.secureUrl) ? 'referenced' : 'not_found'
    } catch (error) {
      this.logger.warn?.({ event: 'media.reference_check_failed', ...evidence, message: error.message })
    }
    // A read cannot exclude another in-flight transaction or a still-valid staged token.
    // Preserve even definitive rejections/retirements until attachments are quiesced.
    this.logger.warn?.({ event: 'media.provider_cleanup_deferred', ...evidence, referenceState,
      reason: 'concurrent_or_delayed_attachment_cannot_be_excluded' })
  }

  async hasSavedReference(client, publicId, secureUrl) {
    if (!publicId || !secureUrl) throw new Error('Incomplete asset identity')
    if (await super.hasSavedReference(client, publicId, secureUrl)) return true
    for (const [table, idColumn, urlColumn] of [
      ['categories', 'cloudinary_public_id', 'image_url'],
      ['collections', 'banner_cloudinary_public_id', 'banner_secure_url'],
      ['promotions', 'cloudinary_public_id', 'secure_image_url'],
      ['seo_settings', 'og_image_cloudinary_public_id', 'og_image_secure_url'],
    ]) {
      for (const [column, value] of [[idColumn, publicId], [urlColumn, secureUrl]]) {
        const { data, error } = await client.from(table).select('id').eq(column, value).limit(1)
        if (error) throw error
        if (data?.length) return true
      }
    }
    return false
  }

  async deleteStagedMedia({ uploadToken, actor }) {
    const staged = this.verifyStagedMedia(uploadToken, actor)
    const client = this.requireClient()
    if (await this.hasSavedReference(client, staged.publicId, staged.secureUrl)) {
      throw new MediaApiError(409, 'MEDIA_ALREADY_REFERENCED', 'Media is referenced by saved content.')
    }
    await this.deferProviderCleanup(client, { publicId: staged.publicId,
      secureUrl: staged.secureUrl, mediaType: 'image', outcome: 'staged_cancelled' })
    return { success: true, removedUrl: staged.secureUrl }
  }

  async removeCloudinaryAsset(publicId, mediaType) {
    const result = mediaType === 'video'
      ? await this.cloudinaryService.deleteVideo(publicId) : await this.cloudinaryService.deleteImage(publicId)
    if (['error', 'not_configured', 'rejected_namespace'].includes(result?.result)) {
      throw new MediaApiError(502, 'MEDIA_CLEANUP_FAILED', 'Uploaded media could not be cleaned up automatically.')
    }
    return result
  }
}
