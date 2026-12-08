import { adminAuthClient } from './adminAuthClient'
import { isSettingsRevision } from '../../../shared/storeSettings.js'
import type { SettingsRevision, SettingsContentContext } from '../../../shared/storeSettings.js'

export type SettingsSection = 'settings' | 'homepage' | 'shipping' | 'payments'
export interface AdminSettingsData {
  settings: Record<string, unknown>
  homepage: Record<string, unknown>
  shipping: Record<string, unknown>
  payments: Array<{ name: 'Cash on Delivery' | 'Bank Transfer'; active: boolean }>
  revision: SettingsRevision | null
  writeAccess: { enabled: boolean; code: string }
  validationContext: SettingsContentContext
}
export interface AdminSettingsMutation {
  contractVersion: 14
  section: SettingsSection
  changed: boolean
  revision: SettingsRevision
  validationContext: SettingsContentContext
  updatedAt: string | null
  auditId: string | null
  requestId: string
}
export interface AdminShippingConfiguration {
  methods: Array<{ code: string; name: string; active: boolean; fee: number; freeShippingThreshold: number | null; displayOrder: number }>
  rateCount: number
}

export const adminSettingsApi = {
  get(signal?: AbortSignal) { return adminAuthClient.protectedRequest<AdminSettingsData>('/v1/admin/settings', { signal }) },
  async shippingConfiguration(signal?: AbortSignal) {
    const data = await adminAuthClient.protectedRequest<AdminShippingConfiguration>('/v1/admin/settings/shipping-configuration', { signal })
    if (!data || !Array.isArray(data.methods) || data.methods.length > 100 || !Number.isInteger(data.rateCount) || data.rateCount < 0 || data.rateCount > 500
      || data.methods.some(row => !row || typeof row.code !== 'string' || typeof row.name !== 'string' || typeof row.active !== 'boolean'
        || typeof row.fee !== 'number' || !Number.isFinite(row.fee) || row.fee < 0
        || row.freeShippingThreshold !== null && (typeof row.freeShippingThreshold !== 'number' || !Number.isFinite(row.freeShippingThreshold) || row.freeShippingThreshold < 0))) {
      throw new Error('Authoritative shipping configuration could not be validated.')
    }
    return data
  },
  update(section: SettingsSection, patch: Record<string, unknown> | AdminSettingsData['payments'], expectedRevision: SettingsRevision) {
    if (!isSettingsRevision(expectedRevision)) throw new Error('Reload settings before saving; no valid revision is available.')
    return adminAuthClient.protectedRequest<AdminSettingsMutation>(`/v1/admin/settings/${section}`, {
      method: 'PUT', body: JSON.stringify({ patch, expectedRevision }),
    })
  },
}
