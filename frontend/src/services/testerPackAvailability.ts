import type { PublicTesterPack } from './publicTesterPacksApi'

export function testerPackUnavailableReason(pack: PublicTesterPack): string {
  if (pack.status !== 'Published' || !pack.active) return 'This pack is not currently published for shopping.'
  const reasons: string[] = []
  if (pack.manualAvailable !== true) reasons.push('This pack is paused in the catalog.')
  if (pack.orderingEnabled === false || pack.purchasable === false) reasons.push('Public ordering is currently paused.')
  if (pack.stockAvailable === false) reasons.push('There is not enough eligible tester stock for this pack.')
  if (!reasons.length && !pack.available) reasons.push('The pack configuration or tester availability needs review.')
  return reasons.join(' ')
}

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
