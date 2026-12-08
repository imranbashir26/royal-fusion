const editableCollectionFields = [
  'name',
  'slug',
  'description',
  'bannerSecureUrl',
  'bannerCloudinaryPublicId',
  'bannerAltText',
  'image',
  'imageUrl',
  'displayOrder',
  'featured',
  'active',
  'status',
  'seoTitle',
  'seoDescription',
] as const

export function toCollectionPayload(form: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  for (const field of editableCollectionFields) {
    if (Object.hasOwn(form, field)) payload[field] = form[field]
  }
  for (const field of ['bannerSecureUrl', 'image', 'imageUrl']) {
    const value = payload[field]
    if (Array.isArray(value)) {
      if (value.length > 1 || (value.length === 1 && typeof value[0] !== 'string')) {
        throw new Error('Select one collection banner image before saving.')
      }
      payload[field] = value[0] ?? ''
    }
  }
  if (payload.displayOrder !== undefined && payload.displayOrder !== '') {
    payload.displayOrder = Number(payload.displayOrder)
  }
  if (payload.featured !== undefined) {
    payload.featured = Boolean(payload.featured)
  }
  if (payload.active !== undefined) {
    payload.active = Boolean(payload.active)
  }
  // The canonical field, including an explicit clear, takes precedence over DTO aliases.
  if (payload.bannerSecureUrl !== undefined) {
    delete payload.image
    delete payload.imageUrl
  } else if (typeof payload.image === 'string' && payload.image) {
    payload.bannerSecureUrl = payload.image
  } else if (typeof payload.imageUrl === 'string') {
    payload.bannerSecureUrl = payload.imageUrl
  }
  return payload
}

export function collectionErrorMessage(error: unknown): string {
  if (!(error instanceof Error) || !('status' in error)) {
    return error instanceof Error ? error.message : 'Collection request failed.'
  }
  const status = Number(error.status)
  const code = 'code' in error ? String((error as { code: unknown }).code) : ''
  if(code==='COLLECTION_COUNTS_UNAVAILABLE')return error.message
  if (['INVALID_BANNER_REQUEST', 'INVALID_BANNER_SOURCE', 'INVALID_BANNER_REFERENCE', 'BANNER_SOURCE_NOT_FOUND', 'BANNER_LOOKUP_UNAVAILABLE', 'BANNER_METHOD_NOT_ALLOWED'].includes(code)) {
    return error.message
  }
  switch (status) {
    case 400:
      return 'Check the collection fields, name, and slug before saving.'
    case 401:
      return 'Your session has expired. Sign in again to continue.'
    case 403:
      return code === 'CSRF_INVALID'
        ? 'The request could not be verified. Refresh the page and try again.'
        : 'You do not have permission to manage collections.'
    case 404:
      return 'This collection no longer exists. Refresh the list.'
    case 409:
      return 'A collection with this slug already exists. Choose a unique slug.'
    default:
      return 'The collection service is unavailable. Try again later.'
  }
}

export function collectionBannerErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'Saved banner photography could not be loaded.'
  if (!('status' in error)) return error.message
  const status = Number(error.status)
  const code = 'code' in error ? String(error.code) : ''
  if (['INVALID_BANNER_REQUEST', 'INVALID_BANNER_SOURCE', 'INVALID_BANNER_REFERENCE', 'BANNER_SOURCE_NOT_FOUND', 'BANNER_LOOKUP_UNAVAILABLE', 'BANNER_METHOD_NOT_ALLOWED'].includes(code)) return error.message
  if (status === 401 || status === 403) return collectionErrorMessage(error)
  if ((status === 400 && code === 'INVALID_REQUEST') || status === 404 || status === 405) {
    return 'The banner lookup route is unavailable or outdated. Restart the backend with the updated Collections API, then select the product again. No collection save is required.'
  }
  return 'Saved product photography is temporarily unavailable. Try the banner selector again; collection metadata has not been submitted.'
}
