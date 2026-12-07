import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../components/common/Button'

interface AdminMediaUploaderProps {
  value: string[]
  onChange: (value: string[]) => void
  onMainImageSelect?: (value: string) => void
  allowUpload?: boolean
  onUpload?: (file: File, replaceUrl?: string) => Promise<string>
  onDelete?: (image: string) => Promise<void>
  multiple?: boolean
  showUrlInput?: boolean
  disabled?: boolean
  onUploadingChange?: (uploading: boolean) => void
  maxItems?: number
  productPresentation?: boolean
}

export function AdminMediaUploader({
  value,
  onChange,
  onMainImageSelect,
  allowUpload = true,
  onUpload,
  onDelete,
  multiple = true,
  showUrlInput = true,
  disabled = false,
  onUploadingChange,
  maxItems,
  productPresentation = false,
}: AdminMediaUploaderProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState('')
  const [url, setUrl] = useState('')
  const limitReached = maxItems !== undefined && value.length >= maxItems
  const validateFile = (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Only JPEG, PNG, and WebP images are supported.')
    if (file.size > 5 * 1024 * 1024) throw new Error('Image file exceeds the 5MB size limit.')
  }

  const upload = async (files: FileList | null) => {
    if (!files?.length || !allowUpload || !onUpload || disabled) return
    setError('')
    if (maxItems !== undefined && value.length + files.length > maxItems) {
      setError(`Only ${maxItems} additional images are allowed. Remove an image before uploading more.`)
      return
    }
    setIsUploading(true)
    onUploadingChange?.(true)
    try {
      let nextValue = value
      for (const file of Array.from(files)) {
        validateFile(file)
        const uploadedUrl = await onUpload(file)
        if (uploadedUrl) {
          nextValue = multiple ? [...nextValue, uploadedUrl] : [uploadedUrl]
          onChange(nextValue)
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setIsUploading(false)
      onUploadingChange?.(false)
    }
  }

  const replace = async (image: string, file: File | undefined) => {
    if (!file || !onUpload || disabled || isUploading) return
    setError('')
    setIsUploading(true)
    onUploadingChange?.(true)
    try {
      validateFile(file)
      const uploadedUrl = await onUpload(file, image)
      if (uploadedUrl) onChange(value.map((item) => item === image ? uploadedUrl : item))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setIsUploading(false)
      onUploadingChange?.(false)
    }
  }

  const remove = async (image: string) => {
    if (disabled || isUploading) return
    setError('')
    try {
      if (onDelete) {
        await onDelete(image)
      }
      onChange(value.filter((item) => item !== image))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete media.')
    }
  }

  const move = (image: string, direction: -1 | 1) => {
    const index = value.indexOf(image)
    const nextIndex = index + direction
    if (index === -1 || nextIndex < 0 || nextIndex >= value.length) return
    const next = [...value]
    next[index] = value[nextIndex]
    next[nextIndex] = image
    onChange(next)
  }

  return (
    <div className={`rounded-lg border border-champagne/30 bg-marble p-4${productPresentation?' admin-product-media-uploader':''}`}>
      {allowUpload && onUpload ? (
        <div className="space-y-3">
          <label className={`flex items-center justify-center gap-2 rounded-lg border border-dashed border-champagne/50 bg-ivory px-4 py-5 text-sm font-bold text-burgundy transition ${limitReached || disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-champagne/10'}`}>
            {isUploading ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            )}
            {isUploading ? 'Uploading to Cloudinary...' : limitReached ? 'Image allowance reached' : productPresentation ? multiple?'Upload Gallery Images':'Upload Image' : multiple ? 'Choose Image(s) to Upload' : 'Choose Image to Upload'}
            <input
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={disabled || isUploading || limitReached}
              multiple={multiple}
              onChange={(event) => {
                void upload(event.target.files).finally(() => { event.target.value = '' })
              }}
              type="file"
            />
          </label>

          {showUrlInput && <div className="flex flex-col gap-2 sm:flex-row">
            <input
              aria-label="Image URL or path"
              className="h-10 min-w-0 flex-1 rounded-lg border border-champagne/35 bg-ivory px-3 text-xs outline-none focus:border-burgundy"
              onChange={(event) => setUrl(event.target.value)}
              placeholder="Or enter image URL (https://... or /assets/...)"
              type="text"
              value={url}
            />
            <Button
              onClick={() => {
                const next = url.trim()
                if (!next) return
                if (limitReached) { setError('Image allowance reached. Remove an image before adding another.'); return }
                onChange(multiple ? [...value, next] : [next])
                setUrl('')
              }}
              size="sm"
              disabled={disabled || limitReached}
              type="button"
              variant="outline"
            >
              Add URL
            </Button>
          </div>}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-brownroyal/65">Image uploads are pending integration. You can use an existing image URL.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              aria-label="Image URL or path"
              className="h-11 min-w-0 flex-1 rounded-lg border border-champagne/35 bg-ivory px-3 text-sm outline-none focus:border-burgundy"
              onChange={(event) => setUrl(event.target.value)}
              placeholder="HTTPS image URL or /path/to/image.webp"
              type="text"
              value={url}
            />
            <Button
              onClick={() => {
                const next = url.trim()
                if (!next) return
                if (limitReached) { setError('Image allowance reached. Remove an image before adding another.'); return }
                onChange(multiple ? [...value, next] : [next])
                setUrl('')
              }}
              disabled={disabled || limitReached}
              type="button"
              variant="outline"
            >
              Add URL
            </Button>
          </div>
        </div>
      )}

      {maxItems !== undefined && !productPresentation && <p className="mt-3 text-sm text-brownroyal/70" aria-live="polite">
        {value.length} of {maxItems} additional images · {Math.max(0, maxItems - value.length)} remaining
        {value.length >= maxItems && ' — remove an image to add another.'}
      </p>}

      {error && <p role="alert" className="mt-3 text-sm font-semibold text-burgundy">{error}</p>}

      {value.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {value.map((image, index) => (
            <div className="rounded-lg border border-champagne/25 bg-ivory p-3" key={`${image}-${index}`}>
              {image.startsWith('/') || image.startsWith('http') || image.startsWith('blob:') ? (
                <img className="h-32 w-full rounded-md object-contain bg-cream/40" src={image} alt="Media preview" />
              ) : (
                <div className="grid h-32 place-items-center rounded-md bg-cream text-sm font-bold text-burgundy">
                  {image}
                </div>
              )}
              <p className="mt-2 truncate text-xs text-brownroyal/60" title={productPresentation?undefined:image}>{productPresentation?`Image ${index+1}`:image}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {allowUpload && onUpload && <label className="inline-flex cursor-pointer items-center rounded border border-champagne/35 px-3 py-1 text-sm text-burgundy focus-within:outline focus-within:outline-2 focus-within:outline-burgundy">Replace
                  <input aria-label={`Replace image ${index + 1}`} accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={disabled || isUploading} type="file" onChange={(event) => { void replace(image,event.target.files?.[0]).finally(() => { event.target.value = '' }) }}/>
                </label>}
                {onMainImageSelect && (
                  <Button size="sm" variant="outline" onClick={() => onMainImageSelect(image)}>
                    Set Main
                  </Button>
                )}
                {multiple && (
                  <>
                    <Button size="sm" variant="ghost" aria-label={`Move image ${index+1} up`} title="Move up" disabled={disabled || isUploading || index === 0} onClick={() => move(image, -1)}>
                      {productPresentation?<ArrowUp size={16} aria-hidden="true"/>:'Up'}
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Move image ${index+1} down`} title="Move down" disabled={disabled || isUploading || index === value.length - 1} onClick={() => move(image, 1)}>
                      {productPresentation?<ArrowDown size={16} aria-hidden="true"/>:'Down'}
                    </Button>
                  </>
                )}
                <Button aria-label={`Remove image ${index + 1}`} size="sm" variant="ghost" disabled={disabled || isUploading} onClick={() => void remove(image)}>
                  <Trash2 className="h-4 w-4 text-burgundy" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
