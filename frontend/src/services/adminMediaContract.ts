export interface UploadMediaResult {
  url: string
  secureUrl: string
  publicId: string
  mediaType: string
  width?: number
  height?: number
  format?: string
  productId: string | null
  uploadToken?: string
  mediaId?: string
  catalogRevision?: string
  posterUrl?: string
}

export interface UploadMediaOptions {
  productId?: string
  mediaType: 'main' | 'gallery' | 'card' | 'cardHover' | 'video'
  altText?: string
  displayOrder?: number
  replaceId?: string
  replaceUrl?: string
  expectedRevision?: string
  onProgress?: (percent: number) => void
}

export interface DeleteMediaOptions {
  productId: string
  mediaId?: string
  secureUrl?: string
}

export function secureMediaUrl(result: UploadMediaResult): string {
  if (!/^https:\/\/res\.cloudinary\.com\//.test(result.secureUrl || '')) {
    throw new Error('Upload did not return a secure Cloudinary URL.')
  }
  return result.secureUrl
}

export function mediaErrorMessage(error: unknown): string {
  if (error && typeof error === 'object') {
    const err = error as { status?: number; code?: string; message?: string }
    if (err.code === 'CSRF_INVALID') return 'Security token expired. Please refresh the page.'
    if (err.code === 'CLOUDINARY_NOT_CONFIGURED') return 'Cloudinary is not configured on this server.'
    if (err.code === 'INVALID_IMAGE_BYTES') return 'Invalid image file. The file signature does not match.'
    if (err.code === 'FILE_TOO_LARGE') return 'Image file exceeds the 5MB size limit.'
    if (err.code === 'VIDEO_TOO_LARGE') return 'Video exceeds the 20 MB size limit.'
    if (err.code === 'UNSUPPORTED_MEDIA_TYPE') return 'Invalid image file. Only JPEG, PNG, and WebP images are supported.'
    if (err.code === 'INVALID_VIDEO_BYTES') return 'Invalid video file. Use an H.264 MP4.'
    if (err.status === 401) return 'Session expired. Please sign in again.'
    if (err.status === 403) return 'You do not have permission to manage media.'
    if (err.status === 404) return 'The specified product or media was not found.'
    if (err.status === 413) return 'Image exceeds 5 MB or video exceeds 20 MB.'
    if (err.status === 415) return 'Invalid file. Use JPEG, PNG, WebP, or H.264 MP4 as appropriate.'
    return err.message || 'Media operation failed.'
  }
  if (error instanceof Error) return error.message
  return 'A media error occurred. Please try again.'
}
