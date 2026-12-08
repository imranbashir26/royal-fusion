import type { PublicTesterPack } from './publicTesterPacksApi'

/** Display state only. Purchasing still requires the authoritative checkout quote. */
export function testerPackAvailability(pack: PublicTesterPack) {
  const purchasingDisabled = pack.status !== 'Published' || !pack.active
    || pack.manualAvailable !== true || pack.orderingEnabled === false || pack.purchasable === false
  if (purchasingDisabled) return { label: 'Currently Unavailable', canPurchase: false } as const
  // A general availability flag is not evidence of an inventory shortage.
  if (pack.stockAvailable === false) return { label: 'Sold Out', canPurchase: false } as const
  if (!pack.available) return { label: 'Currently Unavailable', canPurchase: false } as const
  return { label: 'In Stock', canPurchase: true } as const
}
