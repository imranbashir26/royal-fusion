import { API_BASE_URL } from './apiClient'
import { adminAuthClient } from './adminAuthClient'

export type RequestedProductType = 'Perfume' | 'Attar'
export interface FragranceRequestPayload { productType: RequestedProductType; fragranceName: string; brandName: string; customerName: string; email: string; whatsapp: string }
export interface FragranceRequestRow extends Omit<FragranceRequestPayload, 'email' | 'whatsapp'> { id: string; createdAt: string; email?: string; whatsapp?: string }
export interface FragranceRequestPage { items: FragranceRequestRow[]; total: number; page: number; pageSize: number }
export interface FragranceDemand { brand: string; fragrance?: string; total: number; perfume: number; attar: number }
export interface FragranceRequestStatistics { total: number; perfume: number; attar: number; fragrances: FragranceDemand[]; brands: FragranceDemand[] }
export async function submitFragranceRequest(payload: FragranceRequestPayload, submissionKey: string) {
  const response = await fetch(`${API_BASE_URL}/v1/public/fragrance-requests`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, submissionKey }) })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(typeof body?.error?.message === 'string' ? body.error.message : 'Your request could not be confirmed. Please retry with the same details.')
  if (typeof body?.data?.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.data.id) || typeof body.data.createdAt !== 'string' || !Number.isFinite(Date.parse(body.data.createdAt))) throw new Error('Your request could not be confirmed. Please retry with the same details.')
  return body.data as { id: string; createdAt: string }
}
const base = '/v1/admin/fragrance-requests'
export const adminFragranceRequestsApi = {
  list(filters: { page: number; pageSize: number; search: string; productType: string }, signal: AbortSignal) {
    const query = new URLSearchParams({ page: String(filters.page), pageSize: String(filters.pageSize) })
    if (filters.search) query.set('search', filters.search)
    if (filters.productType) query.set('productType', filters.productType)
    return adminAuthClient.protectedRequest<FragranceRequestPage>(`${base}?${query}`, { signal })
  },
  statistics(signal: AbortSignal) { return adminAuthClient.protectedRequest<FragranceRequestStatistics>(`${base}/statistics`, { signal }) },
  get(id: string, signal: AbortSignal) { return adminAuthClient.protectedRequest<FragranceRequestRow>(`${base}/${encodeURIComponent(id)}`, { signal }) },
}
