export function productMediaLimits(commerceKind) {
  return commerceKind === 'tester' || commerceKind === 'tester_pack'
    ? { images: 5, videos: 1 }
    : { images: 10, videos: 2 }
}

/** Slots pointing to the same saved URL represent one image, including card/hover. */
export function distinctProductImages({ image, gallery = [], cardImage, cardHoverImage }) {
  return new Set([image, ...gallery, cardImage, cardHoverImage].filter(Boolean))
}

export function productImageLimitError(commerceKind, media) {
  const count = distinctProductImages(media).size
  const limit = productMediaLimits(commerceKind).images
  return count > limit ? `This product supports at most ${limit} distinct images, including the main, gallery, card and hover images.` : null
}
