import { adminAuthClient } from './adminAuthClient'

export type ContactStatus = 'Read' | 'Unread'
export interface ContactSummary {
  id: string; name: string; email: string; phone: string; subject: string
  status: ContactStatus; createdAt: string
  excerpt: string
}
export interface ContactMessage extends Omit<ContactSummary, 'excerpt'> { message: string }
export interface ContactStatistics { total: number; unread: number; read: number }
export interface ContactFilters { page: number; pageSize: number; status?: ContactStatus; search?: string; from?: string; to?: string; sort?: 'newest' | 'oldest' | 'sender_asc' | 'sender_desc' }
export interface ContactPage { items: ContactSummary[]; total: number; page: number; pageSize: number }
const base = '/v1/admin/contact-messages'
export const adminContactApi = {
  list(filters: ContactFilters, signal?: AbortSignal) {
    const query = new URLSearchParams({ page: String(filters.page), pageSize: String(filters.pageSize) })
    if (filters.status) query.set('status', filters.status)
    for (const key of ['search', 'from', 'to', 'sort'] as const) if (filters[key]) query.set(key, filters[key])
    return adminAuthClient.protectedRequest<ContactPage>(`${base}?${query}`, { signal })
  },
  summary(signal?: AbortSignal) { return adminAuthClient.protectedRequest<ContactStatistics>(`${base}/summary`, { signal }) },
  get(id: string, signal?: AbortSignal) { return adminAuthClient.protectedRequest<ContactMessage>(`${base}/${encodeURIComponent(id)}`, { signal }) },
  setStatus(id: string, status: ContactStatus, expectedStatus?: ContactStatus) {
    return adminAuthClient.protectedRequest<ContactMessage>(`${base}/${encodeURIComponent(id)}/status`, {
      method: 'PATCH', body: JSON.stringify({ status, ...(expectedStatus ? { expectedStatus } : {}) }),
    })
  },
}
