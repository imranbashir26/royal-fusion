import { useEffect, useState } from 'react'
import { adminMediaApi, mediaErrorMessage } from '../services/adminMediaApi'

type MediaList = Awaited<ReturnType<typeof adminMediaApi.list>>

export function AdminVideoUploader({ productId, kind, disabled = false, onRevisionChange, onBusyChange }: {
  productId?: string; kind: 'standard' | 'tester' | 'tester_pack'; disabled?: boolean;
  onRevisionChange?: (revision: string) => void; onBusyChange?: (busy: boolean) => void
}) {
  const [enabled, setEnabled] = useState(false)
  const [media, setMedia] = useState<MediaList | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const limit = kind === 'standard' ? 2 : 1
  const videos = media?.items.filter((item) => item.mediaType === 'video') ?? []

  useEffect(() => {
    let live = true
    setMedia(null)
    adminMediaApi.capabilities().then((result) => {
      if (live) setEnabled(result.mediaV2)
      if (live && result.mediaV2 && productId) return adminMediaApi.list(productId).then((list) => { if (live) setMedia(list) })
    }).catch((cause) => { if (live) setError(mediaErrorMessage(cause)) })
    return () => { live = false }
  }, [productId])

  useEffect(() => { onBusyChange?.(busy) }, [busy, onBusyChange])

  const refresh = async () => {
    if (productId) setMedia(await adminMediaApi.list(productId))
  }
  const upload = async (file: File | undefined, replaceId?: string) => {
    if (!file || !productId || disabled || busy || !enabled) return
    if (file.type !== 'video/mp4' || !file.name.toLowerCase().endsWith('.mp4')) { setError('Choose an MP4 video.'); return }
    if (file.size > 20 * 1024 * 1024) { setError('Video must be 20 MB or smaller.'); return }
    setBusy(true); setProgress(0); setError('')
    try {
      const result = await adminMediaApi.upload(file, { productId, mediaType: 'video', replaceId,
        expectedRevision: media?.catalogRevision, onProgress: setProgress })
      if (result.catalogRevision) onRevisionChange?.(result.catalogRevision)
      await refresh()
    } catch (cause) { setError(mediaErrorMessage(cause)) }
    finally { setBusy(false) }
  }
  const remove = async (id: string) => {
    if (!productId || disabled || busy) return
    setBusy(true); setError('')
    try {
      const result = await adminMediaApi.delete({ productId, mediaId: id })
      if (result.catalogRevision) onRevisionChange?.(result.catalogRevision)
      await refresh()
    } catch (cause) { setError(mediaErrorMessage(cause)) }
    finally { setBusy(false) }
  }
  const move = async (index: number, direction: -1 | 1) => {
    if (!productId || disabled || busy) return
    const target = index + direction
    if (target < 0 || target >= videos.length) return
    const ids = videos.map((item) => item.id)
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    setBusy(true); setError('')
    try {
      const result = await adminMediaApi.reorderVideos(productId, ids)
      onRevisionChange?.(result.catalogRevision)
      await refresh()
    } catch (cause) { setError(mediaErrorMessage(cause)) }
    finally { setBusy(false) }
  }

  return <section className="md:col-span-2 rounded-lg border border-champagne/30 bg-marble p-4" aria-label="Product videos">
    <h3 className="font-semibold text-burgundy">Product videos</h3>
    <p className="mt-1 text-sm text-brownroyal/70" aria-live="polite">
      Videos: {videos.length} / {limit} · {Math.max(0, limit - videos.length)} remaining. MP4, H.264, up to 20 MB and 30 seconds. Recommended frame: 4:5.
    </p>
    {!enabled && <p className="mt-2 text-sm text-brownroyal/70">Video controls become available after the media migration is activated.</p>}
    {enabled && !productId && <p className="mt-2 text-sm text-brownroyal/70">Save this product before adding videos.</p>}
    {enabled && productId && <>
      <label className={`mt-3 inline-flex rounded-md border border-champagne/40 px-3 py-2 text-sm font-semibold ${disabled || busy || videos.length >= limit ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
        Add video
        <input className="sr-only" type="file" accept="video/mp4,.mp4" disabled={disabled || busy || videos.length >= limit}
          onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = '' }} />
      </label>
      {busy && <div className="mt-2 text-sm" role="status">Uploading or updating video… {progress}% <progress aria-label="Video upload progress" max={100} value={progress} /></div>}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {videos.map((item, index) => <div key={item.id} className="min-w-0 rounded border border-champagne/30 bg-ivory p-3">
          <video className="aspect-[4/5] max-h-64 w-full object-contain" controls playsInline preload="metadata" poster={item.posterUrl} src={item.url} />
          <p className="mt-1 truncate text-xs" title={item.url}>{item.url}</p>
          <div className="mt-2 flex flex-wrap gap-2 text-sm">
            <label className="cursor-pointer rounded border px-2 py-1">Replace
              <input className="sr-only" type="file" accept="video/mp4,.mp4" disabled={disabled || busy}
                onChange={(event) => { void upload(event.target.files?.[0], item.id); event.target.value = '' }} />
            </label>
            <button type="button" className="rounded border px-2 py-1" disabled={disabled || busy || index === 0} onClick={() => void move(index, -1)}>Up</button>
            <button type="button" className="rounded border px-2 py-1" disabled={disabled || busy || index === videos.length - 1} onClick={() => void move(index, 1)}>Down</button>
            <button type="button" className="rounded border px-2 py-1 text-burgundy" disabled={disabled || busy} onClick={() => void remove(item.id)}>Remove</button>
          </div>
        </div>)}
      </div>
    </>}
    {error && <p role="alert" className="mt-2 text-sm text-burgundy">{error}</p>}
  </section>
}
