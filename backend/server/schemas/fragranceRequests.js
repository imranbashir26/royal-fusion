import { z } from 'zod'

const text = (min, max) => z.string().trim().min(min).max(max)
  .refine(value => !/[<>\u0000-\u001f\u007f]/.test(value), 'Invalid text.')
export const fragranceRequestSchema = z.strictObject({
  submissionKey: z.uuid(),
  productType: z.enum(['Perfume', 'Attar']),
  fragranceName: text(1, 120), brandName: text(1, 100), customerName: text(2, 80),
  email: z.string().trim().pipe(z.email().max(254)).transform(value => value.toLowerCase()),
  whatsapp: z.string().trim().max(32).refine(value => !value || /^\+?[0-9 ()-]+$/.test(value) && value.replace(/\D/g, '').length >= 7 && value.replace(/\D/g, '').length <= 15, 'Invalid WhatsApp number.').default(''),
})
export const fragranceRequestListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  productType: z.enum(['Perfume', 'Attar']).optional(),
  search: text(0, 120).optional(),
})
export const fragranceRequestIdSchema = z.uuid()
