import { adminAuthClient } from './adminAuthClient'
import type { CollectionBannerOption } from './adminCollectionsApi'

export type PromotionPlacement = 'homepage_hero' | 'announcement_bar'
export interface PromotionInput {
  name: string; slug: string; type: 'banner' | 'campaign' | 'featured_section'; title: string; subtitle: string; body: string;
  ctaText: string; ctaUrl: string; placement: PromotionPlacement; imageUrl: string; imagePublicId: string; imageAlt: string;
  active: boolean; startsAt: string | null; endsAt: string | null; displayOrder: number
}
export interface Promotion extends PromotionInput { id: string; updatedAt: string; createdAt: string; status: 'Inactive' | 'Scheduled' | 'Live' | 'Expired'; validity: 'Current' | 'Scheduled' | 'Expired' }
export interface PromotionSummary { total: number; live: number; scheduled: number; inactive: number; expired: number; asOf: string }
export interface PromotionFilters { page: number; pageSize: number; search: string; placement: 'All' | PromotionPlacement; activation: 'All' | 'Active' | 'Inactive'; validity: 'All' | 'Current' | 'Scheduled' | 'Expired' | 'Unscheduled' }
export interface PromotionPage { items: Promotion[]; total: number; page: number; pageSize: number; asOf: string }
const base = '/v1/admin/promotions'
export const adminPromotionsApi = {
  list: (filters: PromotionFilters, signal?: AbortSignal) => adminAuthClient.protectedRequest<PromotionPage>(`${base}?${new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, String(value)]))}`, { signal }),
  summary: (signal?: AbortSignal) => adminAuthClient.protectedRequest<PromotionSummary>(`${base}/summary`, { signal }),
  get: (id: string) => adminAuthClient.protectedRequest<Promotion>(`${base}/${encodeURIComponent(id)}`),
  imageOptions: (productId: string) => adminAuthClient.protectedRequest<CollectionBannerOption[]>(`${base}/image-options?${new URLSearchParams({ productId })}`),
  create: (input: PromotionInput) => adminAuthClient.protectedRequest<Promotion>(base, { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: PromotionInput & { expectedUpdatedAt: string }) => adminAuthClient.protectedRequest<Promotion>(`${base}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(input) }),
}
