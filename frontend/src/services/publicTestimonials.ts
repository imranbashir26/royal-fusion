import { API_BASE_URL } from './apiClient'

export interface PublicTestimonial {
  id: string; name: string; city: string; rating: number; text: string; createdAt: string
  product: string; productSlug: string; productImage: string; imageCover: boolean
}
export const TESTIMONIAL_REFRESH_MS = 30000
export const TESTIMONIAL_MAX_AGE_MS = 60000
export async function getPublicTestimonials(signal: AbortSignal): Promise<PublicTestimonial[]> {
  const controller = new AbortController(), cancel = () => controller.abort()
  signal.addEventListener('abort', cancel, { once: true }); if (signal.aborted) cancel()
  const timeout = window.setTimeout(cancel, 8000)
  try {
    const response = await fetch(`${API_BASE_URL}/v1/public/testimonials`, { signal: controller.signal, credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' } })
    if (!response.ok) throw new Error()
    const result: unknown = await response.json()
    if (!result || typeof result !== 'object' || !('data' in result) || !Array.isArray(result.data)) throw new Error()
    return result.data.map((value: unknown) => {
      if (!value || typeof value !== 'object') throw new Error()
      const r = value as Record<string, unknown>
      for (const key of ['id','name','city','text','createdAt','product','productSlug','productImage']) if (typeof r[key] !== 'string') throw new Error()
      if (!(r.name as string).trim() || !(r.text as string).trim() || !Number.isInteger(r.rating) || Number(r.rating) < 1 || Number(r.rating) > 5
        || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(r.productSlug as string) || typeof r.imageCover !== 'boolean') throw new Error()
      // Project only the display contract; no customer identifiers or internal flags.
      return { id: r.id as string, name: r.name as string, city: r.city as string, rating: r.rating as number,
        text: r.text as string, createdAt: r.createdAt as string, product: r.product as string,
        productSlug: r.productSlug as string, productImage: r.productImage as string, imageCover: r.imageCover }
    })
  } catch { throw new Error('Testimonials are temporarily unavailable.') }
  finally { window.clearTimeout(timeout); signal.removeEventListener('abort', cancel) }
}
