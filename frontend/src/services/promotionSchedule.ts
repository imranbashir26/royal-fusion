import type { Banner } from '../types/admin.ts'

export const promotionPlacements = [{ value: 'homepage_hero', label: 'Homepage hero' }, { value: 'announcement_bar', label: 'Top announcement bar' }] as const
export function karachiInput(instant: string | null) {
  return instant ? new Date(Date.parse(instant) + 5 * 60 * 60 * 1000).toISOString().slice(0, -1) : ''
}
export function storedInstant(input: string, original: string | null) {
  // Unchanged native controls must not truncate stored microseconds or revision precision.
  if (input === karachiInput(original)) return original
  if (!input) return null
  const date = new Date(`${input}+05:00`)
  if (!Number.isFinite(date.getTime())) throw new Error('Enter a valid date and time in Asia/Karachi.')
  return date.toISOString()
}
export const promotionTime = (instant: string | null) => instant ? new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Karachi' }).format(new Date(instant)) : 'Not set'
export function scheduleBoundary(value: string, exclusiveEnd = false) {
  const milliseconds = Date.parse(value)
  if (exclusiveEnd) return milliseconds + 1 // Inclusive SQL end instant.
  const fraction = /\.(\d+)/.exec(value)?.[1] ?? ''
  return milliseconds + (/[1-9]/.test(fraction.slice(3)) ? 1 : 0)
}
export function visiblePromotions(items: Banner[], serverNow: number) {
  return items.filter(item => item.enabled && (!item.startDate || scheduleBoundary(item.startDate) <= serverNow) && (!item.endDate || serverNow < scheduleBoundary(item.endDate, true)))
}
export interface PromotionSnapshot { items: Banner[]; asOf: string; refreshAt: string }
export function createPromotionRefreshController({ load, accept, now = () => performance.now(), timer = setTimeout, cancel = clearTimeout }: {
  load: () => Promise<PromotionSnapshot>; accept: (items: Banner[]) => void; now?: () => number; timer?: typeof setTimeout; cancel?: typeof clearTimeout
}) {
  let disposed = false, pending: Promise<void> | undefined, handle: ReturnType<typeof setTimeout> | undefined
  let snapshot: PromotionSnapshot | null = null, acceptedAt = 0, estimatedServerAt = 0
  const prune = () => {
    if (!disposed) accept(snapshot ? visiblePromotions(snapshot.items, estimatedServerAt + Math.max(0, now() - acceptedAt)) : [])
  }
  function schedule() {
    if (handle !== undefined) cancel(handle)
    const estimatedNow = estimatedServerAt + Math.max(0, now() - acceptedAt)
    const nextEnd = snapshot?.items.filter(item => item.endDate).map(item => scheduleBoundary(item.endDate, true)).filter(value => value > estimatedNow) ?? []
    const refreshAt = snapshot && Date.parse(snapshot.refreshAt) > estimatedNow ? Date.parse(snapshot.refreshAt) : estimatedNow + 30000
    const deadline = Math.min(refreshAt, ...nextEnd, estimatedNow + 30000)
    handle = timer(() => { handle = undefined; prune(); void refresh() }, Math.min(30000, Math.max(1, deadline - estimatedNow)))
  }
  function refresh(): Promise<void> {
    prune() // Remove expired content before awaiting any network operation.
    if (disposed) return Promise.resolve()
    if (pending) return pending
    const startedAt = now()
    pending = Promise.resolve().then(load).then(result => {
      if (disposed) return
      if (!Number.isFinite(Date.parse(result.asOf)) || !Number.isFinite(Date.parse(result.refreshAt)) || Date.parse(result.refreshAt) <= Date.parse(result.asOf)) throw new Error('Invalid promotion schedule response.')
      snapshot = result; acceptedAt = now(); estimatedServerAt = Date.parse(result.asOf) + Math.max(0, acceptedAt - startedAt)
      prune()
    }).catch(() => { if (!disposed) { snapshot = null; accept([]) } }).finally(() => {
      pending = undefined
      if (!disposed) schedule()
    })
    return pending
  }
  return { refresh, prune, dispose() { disposed = true; if (handle !== undefined) cancel(handle) } }
}
