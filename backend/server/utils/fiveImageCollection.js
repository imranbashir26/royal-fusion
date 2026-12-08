export const MAX_ADDITIONAL_IMAGES = 4

export function fiveImageCollectionError(main, gallery) {
  if (typeof main !== 'string' || !main.trim()) return 'A main image is required.'
  if (!Array.isArray(gallery)) return 'Gallery images must be a list.'
  if (gallery.length > MAX_ADDITIONAL_IMAGES) return 'A tester or pack supports at most four additional images.'
  if (gallery.some(url => typeof url !== 'string' || !url.trim())) return 'Gallery images must have valid URLs.'
  if (new Set([main, ...gallery]).size !== gallery.length + 1) return 'Main and gallery images must be distinct.'
  return null
}

export function imageFieldsChanged(input, existing) {
  return !existing ||
    Object.hasOwn(input, 'image') && input.image !== existing.image ||
    Object.hasOwn(input, 'gallery') && JSON.stringify(input.gallery) !== JSON.stringify(existing.gallery)
}
