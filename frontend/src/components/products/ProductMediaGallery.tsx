import { ChevronLeft, ChevronRight, Package, Play } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ProductVideo } from '../../types'
import { cn } from '../../utils/cn'
import { ProductBottle } from './ProductBottle'

type MediaItem = { key: string; type: 'image'; url: string } | { key: string; type: 'video'; video: ProductVideo }
const displayableVideo = (url: string) =>
  /^https:\/\/res\.cloudinary\.com\/.*\/video\/upload\/[^\s]*\.mp4(?:\?.*)?$/i.test(url)
  || url.startsWith('/') && !url.startsWith('//') && /^\/[^\s]*\.mp4(?:\?.*)?$/i.test(url)

export function ProductMediaGallery({ name, main, gallery, videos = [], pack = false, identityKey = name }: {
  name: string; main: string; gallery: string[]; videos?: ProductVideo[]; pack?: boolean; identityKey?: string
}) {
  const items = useMemo<MediaItem[]>(() => [
    ...[...new Set([main, ...gallery].filter(Boolean))].map((url) => ({ key: `image:${url}`, type: 'image' as const, url })),
    ...videos.filter((video) => displayableVideo(video.url))
      .sort((a, b) => a.displayOrder - b.displayOrder).map((video) => ({ key: `video:${video.id}`, type: 'video' as const, video })),
  ], [main, gallery, videos])
  const [selectedKey, setSelectedKey] = useState(items[0]?.key ?? '')
  const [canBack, setCanBack] = useState(false)
  const [canNext, setCanNext] = useState(false)
  const [brokenUrls, setBrokenUrls] = useState<string[]>([])
  const rail = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const identity = useRef(identityKey)
  const selected = items.find((item) => item.key === selectedKey) ?? items[0]
  const itemKeys = items.map((item) => item.key).join('|')

  useEffect(() => {
    setSelectedKey((current) => identity.current === identityKey && items.some((item) => item.key === current)
      ? current : items[0]?.key ?? '')
    identity.current = identityKey
    setBrokenUrls([])
  }, [identityKey, itemKeys])

  useEffect(() => {
    const current = video.current
    return () => { current?.pause() }
  }, [selected?.key])

  useEffect(() => {
    const element = rail.current
    if (!element) return
    const measure = () => {
      setCanBack(element.scrollLeft > 2)
      setCanNext(element.scrollLeft + element.clientWidth < element.scrollWidth - 2)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [itemKeys])

  const choose = (key: string) => { video.current?.pause(); setSelectedKey(key) }
  const scrollRail = (direction: -1 | 1) => rail.current?.scrollBy({ left: direction * Math.max(rail.current.clientWidth * 0.75, 120), behavior: 'smooth' })
  const imageCount = items.filter((item) => item.type === 'image').length

  return <div className="min-w-0">
    <div className={cn('grid aspect-[4/5] w-full place-items-center overflow-hidden border',
      pack ? 'rounded-2xl border-soft-border/80 bg-warm-ivory/60 shadow-sm' : 'rounded-lg border-champagne/30 bg-gradient-to-br from-cream via-ivory to-[#ecd4af] p-4 shadow-xl shadow-brownroyal/10 sm:p-6')}>
      {selected?.type === 'video' ? <video
        ref={video} aria-label={`${name} product video`} className="h-full max-h-full w-full max-w-full object-contain"
        controls playsInline preload="none" poster={selected.video.posterUrl} src={selected.video.url} />
        : selected?.type === 'image' && !brokenUrls.includes(selected.url) && (selected.url.startsWith('/') || selected.url.startsWith('http'))
          ? <img alt={pack ? `${name} pack image` : `${name} selected product image`}
              className="h-full max-h-full w-full max-w-full object-contain" decoding="async" src={selected.url}
              onError={() => setBrokenUrls((current) => [...current, selected.url])} />
          : pack ? <div className="flex flex-col items-center gap-2 text-burgundy"><Package aria-hidden="true" size={48}/><span className="font-serif">Royal Fusion</span></div>
            : <ProductBottle name={name} tone={selected?.type === 'image' ? selected.url : main} />}
    </div>
    {items.length > 0 && <div className="relative mt-4 min-w-0">
      {canBack && <button aria-label={`Previous ${name} media`} className="absolute left-1 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-ivory/95 shadow" onClick={() => scrollRail(-1)} type="button"><ChevronLeft aria-hidden="true" size={18}/></button>}
      <div ref={rail} aria-label={`${name} image gallery`} className="flex w-full snap-x gap-3 overflow-x-auto overscroll-x-contain pb-2" role="group" onScroll={() => {
        const element = rail.current
        if (element) { setCanBack(element.scrollLeft > 2); setCanNext(element.scrollLeft + element.clientWidth < element.scrollWidth - 2) }
      }}>
        {items.map((item, index) => <button key={item.key} type="button" onClick={() => choose(item.key)}
          aria-label={item.type === 'video' ? `View ${name} video ${index - imageCount + 1} of ${items.length - imageCount}`
            : pack ? `View ${name} image ${index + 1}` : `View ${name} gallery image ${index + 1} of ${imageCount}`}
          aria-pressed={selected?.key === item.key}
          className={cn('relative aspect-[4/5] w-20 shrink-0 snap-start overflow-hidden rounded-lg border-2 bg-ivory p-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy sm:w-24',
            selected?.key === item.key ? 'border-burgundy' : 'border-champagne/30 hover:border-oldgold')}>
          {item.type === 'video' ? <>
            {item.video.posterUrl ? <img alt="" className="h-full w-full object-contain" loading="lazy" src={item.video.posterUrl} /> : null}
            <span className="absolute inset-0 grid place-items-center bg-black/25 text-white"><Play aria-hidden="true" size={22}/></span>
          </> : !brokenUrls.includes(item.url) && (item.url.startsWith('/') || item.url.startsWith('http'))
            ? <img alt={`${name} gallery thumbnail ${index + 1}`} className="h-full w-full object-contain" decoding="async" loading="lazy" src={item.url}
                onError={() => setBrokenUrls((current) => [...current, item.url])} />
            : <span className="grid h-full place-items-center text-xs">{item.url}</span>}
        </button>)}
      </div>
      {canNext && <button aria-label={`Next ${name} media`} className="absolute right-1 top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-ivory/95 shadow" onClick={() => scrollRail(1)} type="button"><ChevronRight aria-hidden="true" size={18}/></button>}
    </div>}
  </div>
}
