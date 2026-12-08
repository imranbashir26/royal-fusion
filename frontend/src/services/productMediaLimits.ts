export type CommerceMediaKind = 'standard' | 'tester' | 'tester_pack'

export function productMediaLimits(kind: CommerceMediaKind) {
  return kind === 'standard' ? { images: 10, videos: 2 } : { images: 5, videos: 1 }
}

export function distinctProductImageCount(media: {
  image?: string
  gallery?: string[]
  cardImage?: string
  cardHoverImage?: string
}): number {
  return new Set([media.image, ...(media.gallery ?? []), media.cardImage, media.cardHoverImage].filter(Boolean)).size
}
