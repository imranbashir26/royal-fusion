import { adminAuthClient } from './adminAuthClient'
import type { PolicyDocument, PolicyListing } from '../../../shared/contracts/policyV1'

export const adminPoliciesApi = {
  list(signal?: AbortSignal) { return adminAuthClient.protectedRequest<PolicyListing>('/v1/admin/policies', { signal, cache: 'no-store' }) },
  preview(key: string, signal?: AbortSignal) { return adminAuthClient.protectedRequest<PolicyDocument>(`/v1/admin/policies/${encodeURIComponent(key)}/preview`, { signal, cache: 'no-store' }) },
}
