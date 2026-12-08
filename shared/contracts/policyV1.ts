import type { BlogTextBlock } from './blogV1'
import type { FixedPolicy } from '../policyPages.js'

export interface PolicyDocument {
  id: string; key: string; path: FixedPolicy['path']; title: string
  effectiveDate: string; updatedAt: string; revision: string; body: BlogTextBlock[]
}
export interface PolicyListing {
  items: Array<FixedPolicy & { cmsStatus: 'missing' | 'draft' | 'published' | 'changes'; effectiveDate: string | null; publishedEffectiveDate: string | null; updatedAt: string | null; revision: string | null; editUrl: string | null; previewAvailable: boolean; source: 'Static Content' | 'CMS Published' | 'CMS Unavailable' }>
  summary: { total: number; published: number; publishedOnly: number; draftOnly: number; unpublishedChanges: number; missing: number; drafts: number; static: number; cmsSelected: number; unavailable: number }
  delivery: { enabled: boolean; scope: 'server-configuration' }
  studio: { baseUrl: string; editingEnabled: boolean }
  connection: { checkedAt: string }
}
