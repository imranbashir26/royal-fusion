import { z } from 'zod'

export const finderPreferenceKeySchema = z.enum(['fresh', 'sweet', 'woody', 'oud', 'spicy', 'floral'])

export const updateFinderPreferenceSchema = z.object({
  productId: z.string().uuid().nullable(),
  active: z.boolean(),
  expectedUpdatedAt: z.string().datetime({ offset: true }).optional(),
}).strict()

export const finderProductSearchSchema = z.object({
  search: z.string().trim().max(120).regex(/^[\p{L}\p{N} _'-]*$/u).default(''),
  type: z.enum(['perfume', 'attar', 'tester', 'all']).default('perfume'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(20).default(6),
}).strict()
