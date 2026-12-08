import { adminAuthClient } from './adminAuthClient'
import type { UploadMediaOptions, UploadMediaResult, DeleteMediaOptions } from './adminMediaContract'
export type { UploadMediaOptions, UploadMediaResult, DeleteMediaOptions } from './adminMediaContract'
export { mediaErrorMessage, secureMediaUrl } from './adminMediaContract'

export const adminMediaApi = {
  async upload(file: File, options: UploadMediaOptions): Promise<UploadMediaResult> {
    const formData = new FormData()
    formData.append('file', file)
    if (options.productId) formData.append('productId', options.productId)
    formData.append('mediaType', options.mediaType)
    if (options.altText) formData.append('altText', options.altText)
    if (typeof options.displayOrder === 'number') {
      formData.append('displayOrder', String(options.displayOrder))
    }
    if (options.replaceId) formData.append('replaceId', options.replaceId)
    if (options.replaceUrl) formData.append('replaceUrl', options.replaceUrl)
    if (options.expectedRevision) formData.append('expectedRevision', options.expectedRevision)

    if (options.onProgress) return adminAuthClient.protectedUpload<UploadMediaResult>('/v1/admin/media', formData, options.onProgress)
    return adminAuthClient.protectedRequest<UploadMediaResult>('/v1/admin/media', {
      method: 'POST',
      body: formData,
    })
  },

  capabilities(): Promise<{ mediaV2: boolean; imageLimits: Record<string, number>; videoLimits: Record<string, number> }> {
    return adminAuthClient.protectedRequest('/v1/admin/media/capabilities')
  },

  list(productId: string): Promise<{ images: number; videos: number; limits: { images: number; videos: number }; catalogRevision: string; items: Array<{
    id: string; url: string; publicId: string; mediaType: 'image' | 'video'; altText: string; displayOrder: number; isPrimary: boolean; posterUrl?: string
  }> }> {
    return adminAuthClient.protectedRequest(`/v1/admin/media/product/${encodeURIComponent(productId)}`)
  },

  reorderVideos(productId: string, mediaIds: string[]): Promise<{ catalogRevision: string }> {
    return adminAuthClient.protectedRequest('/v1/admin/media/video-order', {
      method: 'PATCH', body: JSON.stringify({ productId, mediaIds }),
    })
  },

  async claim(productId: string, uploadToken: string): Promise<{ success: boolean; catalogRevision?: string }> {
    return adminAuthClient.protectedRequest<{ success: boolean; catalogRevision?: string }>('/v1/admin/media/staged/claim', {
      method: 'POST',
      body: JSON.stringify({ productId, uploadToken }),
    })
  },

  async deleteStaged(uploadToken: string): Promise<{ success: boolean }> {
    return adminAuthClient.protectedRequest<{ success: boolean }>('/v1/admin/media/staged', {
      method: 'DELETE',
      body: JSON.stringify({ uploadToken }),
    })
  },

  async delete(
    options: DeleteMediaOptions
  ): Promise<{ success: boolean; productId: string; removedUrl?: string; catalogRevision?: string }> {
    return adminAuthClient.protectedRequest<{ success: boolean; productId: string; removedUrl?: string; catalogRevision?: string }>(
      '/v1/admin/media',
      {
        method: 'DELETE',
        body: JSON.stringify(options),
      }
    )
  },
}
