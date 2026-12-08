import type { PolicyListing } from '../../../shared/contracts/policyV1'

/** A backend flag cannot certify which compiled frontend a visitor has loaded. */
export function policyDeliveryPresentation(data: PolicyListing, frontendEnabled: boolean) {
  const serverKnown = typeof data.delivery?.enabled === 'boolean'
  const mismatch = serverKnown && data.delivery.enabled !== frontendEnabled
  const cmsSelected = frontendEnabled && serverKnown && data.delivery.enabled ? data.summary.cmsSelected : 0
  return {
    serverKnown, mismatch, staticCount: frontendEnabled ? 0 : data.summary.total,
    cmsSelected, unavailable: frontendEnabled ? data.summary.total - cmsSelected : 0,
    source(item: PolicyListing['items'][number]) {
      if (!frontendEnabled) return 'Static Content'
      return serverKnown && data.delivery.enabled ? item.source : 'CMS Unavailable'
    },
  }
}
