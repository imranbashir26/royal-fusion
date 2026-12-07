import { Package } from 'lucide-react'
import { useEffect, useState } from 'react'

export function CartProductImage({ name, image, background }: { name: string; image?: string; background?: string }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [image])
  return <div className="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg p-3"
    style={{ backgroundColor: background || '#F7F1E7' }} data-testid="cart-product-image">
    {image && !broken ? <img alt={`${name} product image`} src={image} loading="lazy"
      className="block h-full w-full min-w-0 max-w-full object-contain" onError={() => setBroken(true)} />
      : <Package className="h-10 w-10 text-burgundy/60" aria-label={`${name} image unavailable`} />}
  </div>
}
