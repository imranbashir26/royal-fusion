import type { ProductVideo } from '../../types'
import { ProductMediaGallery } from '../products/ProductMediaGallery'

export function PackImageGallery({ name, main, gallery, videos = [] }: {
  name: string; main: string; gallery: string[]; videos?: ProductVideo[]
}) {
  return <ProductMediaGallery name={name} main={main} gallery={gallery} videos={videos} pack />
}
