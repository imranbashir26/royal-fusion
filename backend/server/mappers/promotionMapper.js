import { promotionValidity } from '../schemas/promotions.js'

export const promotionColumns = 'id,name,slug,promotion_type,title,subtitle,body,cta_text,cta_url,placement,cloudinary_public_id,secure_image_url,image_alt_text,active,starts_at,ends_at,display_order,created_at,updated_at'
export function promotionDto(row, at) {
  const validity = promotionValidity(row, at)
  return { id: row.id, name: row.name, slug: row.slug, type: row.promotion_type, title: row.title, subtitle: row.subtitle, body: row.body,
    ctaText: row.cta_text, ctaUrl: row.cta_url, placement: row.placement,
    imageUrl: row.secure_image_url, imagePublicId: row.cloudinary_public_id, imageAlt: row.image_alt_text,
    active: row.active, startsAt: row.starts_at, endsAt: row.ends_at, displayOrder: row.display_order,
    createdAt: row.created_at, updatedAt: row.updated_at, validity, status: !row.active ? 'Inactive' : validity === 'Current' ? 'Live' : validity }
}
export function promotionColumnsFor(input) {
  return { name: input.name, slug: input.slug, promotion_type: input.type, title: input.title, subtitle: input.subtitle, body: input.body,
    cta_text: input.ctaText, cta_url: input.ctaUrl, placement: input.placement, cloudinary_public_id: input.imagePublicId,
    secure_image_url: input.imageUrl, image_alt_text: input.imageAlt, active: input.active,
    starts_at: input.startsAt, ends_at: input.endsAt, display_order: input.displayOrder }
}
export function publicPromotionDto(row) {
  return { id: row.id, title: row.title, subtitle: row.subtitle, image: row.secure_image_url, imageAlt: row.image_alt_text,
    ctaText: row.cta_text, ctaLink: row.cta_url, position: row.placement === 'homepage_hero' ? 'Homepage hero' : 'Top announcement bar',
    enabled: true, startDate: row.starts_at ?? '', endDate: row.ends_at ?? '', displayOrder: row.display_order }
}
