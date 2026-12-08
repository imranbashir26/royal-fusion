export const MAX_ADDITIONAL_IMAGES = 4

export function fiveImageCollectionError(main: string, gallery: string[]): string | null {
  if (!main.trim()) return 'A main image is required.'
  if (gallery.length > MAX_ADDITIONAL_IMAGES) return 'A tester or pack supports at most four additional images.'
  if (gallery.some(url => !url.trim())) return 'Gallery images must have valid URLs.'
  if (new Set([main, ...gallery]).size !== gallery.length + 1) return 'Main and gallery images must be distinct.'
  return null
}
