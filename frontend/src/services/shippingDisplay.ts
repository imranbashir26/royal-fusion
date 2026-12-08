import type { SupabaseClient } from '@supabase/supabase-js'

export const unavailableShipping = { available: false } as const
export const neutralShippingMessage = 'Delivery charges and any free-shipping eligibility are confirmed at checkout.'

function amount(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value))) return null
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

/** Display-only read through existing public SELECT/RLS permissions. Never uses
 * private settings, the protected Admin endpoint or legacy display projections.
 * Destination overrides/multiple methods require a checkout quote, not a claim.
 */
export async function loadShippingDisplay(client: Pick<SupabaseClient, 'from'> | null): Promise<Record<string, unknown>> {
  if (!client) return unavailableShipping
  try {
    const [methods, rates] = await Promise.all([
      client.from('shipping_methods').select('base_fee,free_shipping_threshold,active')
        .eq('active', true).limit(2),
      client.from('shipping_rates').select('id').eq('active', true).limit(1),
    ])
    if (methods.error || rates.error || !Array.isArray(methods.data) || methods.data.length !== 1
      || !Array.isArray(rates.data) || rates.data.length) return unavailableShipping
    const method = methods.data[0]
    const fee = amount(method.base_fee)
    const threshold = method.free_shipping_threshold === null ? null : amount(method.free_shipping_threshold)
    if (method.active !== true || fee === null || (method.free_shipping_threshold !== null && threshold === null)) return unavailableShipping
    return { available: true, source: 'shipping_methods', defaultShippingFee: fee, freeShippingAbove: threshold }
  } catch {
    return unavailableShipping
  }
}

export function shippingDisplayMessage(shipping: Record<string, unknown>): string {
  const fee = amount(shipping.defaultShippingFee)
  const threshold = shipping.freeShippingAbove === null ? null : amount(shipping.freeShippingAbove)
  if (shipping.available !== true || shipping.source !== 'shipping_methods' || fee === null
    || (shipping.freeShippingAbove !== null && threshold === null)) return neutralShippingMessage
  const money = (value: number) => `PKR ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(value)}`
  return `Standard delivery: ${money(fee)}.${threshold === null ? '' : ` Free shipping on merchandise subtotals of ${money(threshold)} or more after discounts, excluding delivery charges.`} Final charges are confirmed at checkout.`
}
