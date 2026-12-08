import { z } from 'zod'

export const promotionPlacements = ['homepage_hero', 'announcement_bar']
const text = max => z.string().trim().max(max).refine(value => !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value), 'Use plain text.')
const instant = z.iso.datetime({ offset: true }).nullable()
const safeCta = text(2048).refine(value => {
  if (!value) return true
  if (/[\s\\\u0000-\u001f\u007f]/.test(value) || /%0[ad]/i.test(value)) return false
  if (value.startsWith('/') && !value.startsWith('//')) return true
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password } catch { return false }
}, 'Use a site path or an HTTPS URL without credentials.')
export const promotionIdSchema = z.uuid()
export const emptyPromotionQuery = z.strictObject({})
export const promotionListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(100).regex(/^[\p{L}\p{N} _'-]*$/u).default(''),
  placement: z.enum(['All', ...promotionPlacements]).default('All'),
  activation: z.enum(['All', 'Active', 'Inactive']).default('All'),
  validity: z.enum(['All', 'Current', 'Scheduled', 'Expired', 'Unscheduled']).default('All'),
})
const shape = {
  name: text(120).min(2), slug: z.string().trim().max(120).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  type: z.enum(['banner', 'campaign', 'featured_section']), title: text(180).min(2),
  subtitle: text(1000), body: text(3000), ctaText: text(100), ctaUrl: safeCta,
  placement: z.enum(promotionPlacements), imageUrl: z.string().max(2048), imagePublicId: text(500), imageAlt: text(300),
  active: z.boolean(), startsAt: instant, endsAt: instant,
  displayOrder: z.number().int().min(0).max(100000),
}
function terms(input, context) {
  if (input.startsAt && input.endsAt && compareInstants(input.startsAt, input.endsAt) > 0) context.addIssue({ code: 'custom', path: ['endsAt'], message: 'End must be on or after start.' })
  if (Boolean(input.ctaText) !== Boolean(input.ctaUrl)) context.addIssue({ code: 'custom', path: ['ctaUrl'], message: 'Provide both CTA text and destination, or leave both blank.' })
  if (Boolean(input.imageUrl) !== Boolean(input.imagePublicId)) context.addIssue({ code: 'custom', path: ['imageUrl'], message: 'Select a recorded image with its Cloudinary identity.' })
  if (input.imageUrl && !/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(input.imageUrl)) context.addIssue({ code: 'custom', path: ['imageUrl'], message: 'Select authorized product photography.' })
  if (input.imageUrl && !input.imageAlt) context.addIssue({ code: 'custom', path: ['imageAlt'], message: 'Describe the selected image.' })
  if (input.active && input.placement === 'homepage_hero' && !input.imageUrl) context.addIssue({ code: 'custom', path: ['imageUrl'], message: 'An active hero campaign requires approved photography.' })
}
export const createPromotionSchema = z.strictObject(shape).superRefine(terms)
export const updatePromotionSchema = z.strictObject({ ...shape, expectedUpdatedAt: z.iso.datetime({ offset: true }) }).superRefine(terms)
// Preserve sub-millisecond timestamp boundaries; never truncate persisted revision tokens.
export function instantMicros(value) {
  const fraction = /\.(\d+)(?=Z|[+-]\d\d:\d\d$)/.exec(value)?.[1] ?? ''
  return BigInt(Date.parse(value)) * 1000n + BigInt(fraction.padEnd(6, '0').slice(3, 6) || '0')
}
export const compareInstants = (a, b) => instantMicros(a) < instantMicros(b) ? -1 : instantMicros(a) > instantMicros(b) ? 1 : 0
export function promotionValidity(row, at) {
  if (row.ends_at && compareInstants(row.ends_at, at) < 0) return 'Expired'
  if (row.starts_at && compareInstants(row.starts_at, at) > 0) return 'Scheduled'
  return 'Current'
}
