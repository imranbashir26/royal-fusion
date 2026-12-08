import { adminAuthClient } from './adminAuthClient'

export type EditorialStatus = 'published' | 'draft' | 'changes'
export interface EditorialArticle {
  id: string; title: string; slug: string | null
  author: string | null; authorId: string | null; category: string | null; categoryId: string | null
  imageUrl: string | null; imageAlt: string; status: EditorialStatus
  publishedAt: string | null; updatedAt: string | null; viewPath: string | null; editUrl: string
}
export interface BlogFilters {
  page: number; pageSize: number; search: string; status: EditorialStatus | 'all'
  author: string; category: string
  sort: 'updated_desc' | 'updated_asc' | 'published_desc' | 'title_asc' | 'title_desc'
}
export interface EditorialPage {
  items: EditorialArticle[]
  summary: { total: number; published: number; drafts: number; unpublishedChanges: number }
  facets: { authors: Array<{ id: string; name: string }>; categories: Array<{ id: string; name: string }> }
  pagination: { page: number; pageSize: number; total: number; totalPages: number }
  connection: { status: 'connected'; checkedAt: string; projectId: string; dataset: string }
  studio: { baseUrl: string; createUrl: string }
}
export const adminBlogsApi = {
  list(filters: BlogFilters, signal?: AbortSignal) {
    const query = new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, String(value)]))
    return adminAuthClient.protectedRequest<EditorialPage>(`/v1/admin/blogs?${query}`, { signal, cache: 'no-store' })
  },
}
