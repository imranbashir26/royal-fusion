import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { HeroSection } from '../components/home/HeroSection'
import { Footer } from '../components/layout/Footer'
import { AnnouncementBar } from '../components/layout/AnnouncementBar'
import { StorefrontPreviewProvider } from '../storefront/StorefrontProvider'
import { effectiveHomepage, safeSettingsUrl, settingProjection } from '../../../shared/storeSettings.js'
import type { SettingsContentContext } from '../../../shared/storeSettings.js'
import { measureSettingsPreview, previewWidths, waitForStorefrontFonts, type GeometryResult } from '../services/settingsPreviewGeometry'
import type { SettingsTab } from '../services/settingsWorkspace'
import type { StorefrontData } from '../types/admin'
import { fallbackStorefrontData } from '../services/storefrontService'
import { mapPublicSettingsRows } from '../services/publicSettingsMapper'

export interface PreviewHandle { qualify: () => Promise<GeometryResult> }
interface Props { tab: SettingsTab; context: SettingsContentContext; patch: Record<string, unknown>; onResult: (result: GeometryResult | null) => void }

export function SettingsPreviewContent({ tab, context }: { tab: SettingsTab; context: SettingsContentContext }) {
  // Production merges the public mapper's empty-value defaults over prototype
  // fallback data before the Footer applies its own editorial fallback.
  const settings = { ...fallbackStorefrontData.settings, ...mapPublicSettingsRows([]).settings, ...context.settings } as StorefrontData['settings']
  for (const key of ['instagramLink','facebookLink','tiktokLink','youtubeLink','googleMapsUrl','announcementCtaUrl'] as const) {
    if (!safeSettingsUrl(settings[key])) settings[key] = ''
  }
  const homepage = effectiveHomepage(context.homepage)
  for (const key of ['primaryCtaLink','secondaryCtaLink']) if (!safeSettingsUrl(homepage[key])) homepage[key] = ''
  return <StorefrontPreviewProvider settings={settings} homepage={homepage}>
    <div data-settings-preview-root>
      {tab === 'homepage' ? <HeroSection preview /> : <>
        {tab === 'header' && <AnnouncementBar announcements={settings.announcementEnabled && settings.announcementText ? [{ message: settings.announcementText, ctaLabel: settings.announcementCtaLabel, ctaUrl: settings.announcementCtaUrl }] : []} />}
        <Footer />
      </>}
    </div>
  </StorefrontPreviewProvider>
}

function PreviewFrame({ width, visible, context, tab, register, ready, changed }: {
  width: number; visible: boolean; context: SettingsContentContext; tab: SettingsTab
  register: (node: HTMLIFrameElement | null) => void; ready: () => void; changed: string
}) {
  const [doc, setDoc] = useState<Document | null>(null)
  const [height, setHeight] = useState(900)
  const [scale, setScale] = useState(1)
  const holder = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const initialize = useCallback(() => {
    const document = frame.current?.contentDocument
    if (!document || document.head.querySelector('[data-preview-styles]')) return
    const marker = document.createElement('meta'); marker.setAttribute('data-preview-styles', 'true'); document.head.append(marker)
    const base = document.createElement('base'); base.href = window.location.origin; document.head.append(base)
    const cssLoads: Promise<void>[] = []
    window.document.querySelectorAll('style,link[rel="stylesheet"]').forEach(node => {
      const clone = node.cloneNode(true) as HTMLElement
      if (clone.tagName === 'LINK' || clone.textContent?.includes('@import')) cssLoads.push(new Promise(resolve => {
        clone.addEventListener('load', () => resolve(), { once: true }); clone.addEventListener('error', () => resolve(), { once: true })
        // Font qualification itself fails closed if a resource never arrives.
        setTimeout(resolve, 12000)
      }))
      document.head.append(clone)
    })
    document.addEventListener('click', event => { if ((event.target as Element).closest('a,button')) { event.preventDefault(); event.stopImmediatePropagation() } }, true)
    setDoc(document)
    void Promise.all(cssLoads).then(ready)
  }, [ready])
  useEffect(() => {
    const holderNode = holder.current
    if (!holderNode) return
    const observer = new ResizeObserver(() => setScale(Math.min(1, holderNode.clientWidth / width)))
    observer.observe(holderNode); return () => observer.disconnect()
  }, [width])
  useEffect(() => {
    if (!doc) return
    const root = doc.querySelector('[data-settings-preview-root]')
    if (!root) return
    const measure = () => setHeight(Math.ceil(Math.max(root.getBoundingClientRect().height, root.scrollHeight)))
    const observer = new ResizeObserver(measure); observer.observe(root); measure()
    return () => observer.disconnect()
  }, [doc, changed])
  return <div ref={holder} className={visible ? 'settings-preview-canvas' : 'settings-preview-measure'} style={visible ? { maxWidth: width } : undefined} aria-hidden={!visible}>
    <div style={visible ? { height: height * scale, overflow: 'hidden' } : undefined}>
      <iframe ref={node => { frame.current = node; register(node) }} title={`Storefront ${tab} preview at ${width} pixels`}
        tabIndex={-1} sandbox="allow-same-origin" srcDoc="<!doctype html><html><head></head><body><div id='preview'></div></body></html>"
        onLoad={initialize} style={{ width, height: Math.max(900, height), transform: visible ? `scale(${scale})` : undefined, transformOrigin: 'top left', border: 0, display: 'block' }} />
      {doc?.getElementById('preview') && createPortal(<SettingsPreviewContent tab={tab} context={context} />, doc.getElementById('preview')!)}
    </div>
  </div>
}

export const AdminSettingsPreview = forwardRef<PreviewHandle, Props>(function AdminSettingsPreview({ tab, context, patch, onResult }, ref) {
  const [width, setWidth] = useState(window.innerWidth < 768 ? 375 : 1280)
  const [retry, setRetry] = useState(0)
  const [frameEpoch, setFrameEpoch] = useState(0)
  const [phase, setPhase] = useState('Waiting for storefront fonts…')
  const frames = useRef(new Map<string, HTMLIFrameElement>())
  const generation = useRef(0)
  const changed = JSON.stringify({ tab, context, patch })
  const staged = useMemo(() => {
    const value = structuredClone(context)
    if (tab === 'homepage') Object.assign(value.homepage, patch)
    else for (const [key, item] of Object.entries(patch)) if (settingProjection[key]) value.settings[key] = item
    if (tab === 'header' && Object.keys(patch).some(k => k.startsWith('announcement') && k !== 'announcementEnabled') && value.settings.announcementText) value.settings.announcementEnabled = true
    return value
  }, [context, patch, tab])
  const variants = JSON.stringify(staged) === JSON.stringify(context) ? [{ id: 'effective', context }] : [{ id: 'effective', context }, { id: 'staged', context: staged }]
  const variantKey = variants.map(v => v.id).join(',')
  const qualify = useCallback(async (): Promise<GeometryResult> => {
    const operation = generation.current
    const errors: Record<string, string> = {}
    try {
      for (const variant of variants) for (const size of previewWidths) {
        const doc = frames.current.get(`${variant.id}-${size}`)?.contentDocument
        if (!doc?.querySelector('[data-settings-preview-root]')) throw new Error('Preview is not ready.')
        await waitForStorefrontFonts(doc)
        // A no-edit preview qualifies all relevant visible copy; saves qualify
        // affected units only, so unrelated legacy copy cannot block a safe edit.
        const heroUnit = ['heroEyebrow', 'heroHeading', 'heroSubtitle', 'primaryCtaText', 'secondaryCtaText', 'primaryCtaLink', 'secondaryCtaLink']
        const announcementUnit = ['announcementText', 'announcementCtaLabel', 'announcementCtaUrl']
        const fields = tab === 'homepage' ? heroUnit : Object.keys(patch).length
          ? [...new Set([...Object.keys(patch), ...(Object.keys(patch).some(k => k.startsWith('announcement')) ? announcementUnit : [])])]
          : tab === 'header' ? ['footerDescription', ...(variant.context.settings.announcementEnabled ? announcementUnit : [])]
            : ['businessAddress', 'emailAddress', 'phoneNumber']
        const measuredFields = fields.filter(key => {
          if (key.startsWith('announcement')) return variant.context.settings.announcementEnabled === true && !!variant.context.settings[key]
          if (['emailAddress', 'businessAddress', 'phoneNumber'].includes(key)) return !!variant.context.settings[key]
          return true
        })
        const result = measureSettingsPreview(doc, size, measuredFields)
        Object.assign(errors, result.errors)
      }
      if (operation !== generation.current) throw new Error('The preview changed during validation.')
      return { ok: !Object.keys(errors).length, errors }
    } catch { return { ok: false, errors: { preview: 'Real-font preview validation could not be completed. Wait for fonts or retry. Saving is blocked.' } } }
  // The serialized key binds every measurement to the precise content being saved.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [changed, variantKey])
  useImperativeHandle(ref, () => ({ qualify }), [qualify])
  useEffect(() => {
    generation.current++; let active = true
    onResult(null); setPhase('Checking real-font layouts at seven widths…')
    const timer = setTimeout(() => { void qualify().then(result => {
      if (active) { onResult(result); setPhase(result.ok ? 'Layout qualified at all seven widths' : 'Save blocked: preview needs attention') }
    }) }, 350)
    return () => { active = false; clearTimeout(timer); generation.current++ }
  }, [qualify, retry, onResult])
  const ready = useCallback(() => setRetry(n => n + 1), [])
  return <section className="settings-preview" aria-label="Live storefront preview">
    <div className="settings-preview-heading"><div><h3>Storefront preview</h3><p>Real components, fonts and responsive layout. Links are disabled.</p></div>
      <label className="admin-field">Preview width<select aria-label="Preview width" value={width} onChange={event => setWidth(Number(event.target.value))}>{previewWidths.map(size => <option key={size} value={size}>{size}px</option>)}</select></label>
    </div>
    <p role="status" className="settings-preview-status">{phase}</p>
    {tab === 'homepage' && <p className="settings-help">Bundled artwork and poster are shown without animation. The storefront video and motion remain unchanged. Active hero campaigns can override this default.</p>}
    {tab === 'header' && !context.settings.announcementEnabled && <p className="settings-help">The settings announcement is currently hidden. No bundled shipping announcement is substituted. Campaign announcements are managed separately.</p>}
    {variants.flatMap(variant => previewWidths.map(size => <PreviewFrame key={`${frameEpoch}-${variant.id}-${size}`} width={size} visible={variant.id === 'effective' && size === width}
      context={variant.context} tab={tab} changed={changed} ready={ready} register={node => { const key = `${variant.id}-${size}`; if (node) frames.current.set(key, node); else frames.current.delete(key) }} />))}
    <div className="settings-preview-note"><span>320 · 375 · 640 · 768 · 1024 · 1280 · 1440px</span><button type="button" className="admin-button-secondary" onClick={() => { onResult(null); setFrameEpoch(n => n + 1); setRetry(n => n + 1) }}>Retry preview checks</button></div>
    <p className="settings-help">Only this tab’s pending changes are previewed. Other tab drafts stay separate. Inactive public settings remain inactive; staged copy is also checked before saving.</p>
  </section>
})
