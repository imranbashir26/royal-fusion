export const previewWidths = [320, 375, 640, 768, 1024, 1280, 1440] as const
export interface GeometryResult { ok: boolean; errors: Record<string, string> }

export async function waitForStorefrontFonts(doc: Document) {
  if (!doc.fonts) throw new Error('Font measurement is unavailable.')
  await Promise.race([
    (async () => {
      await doc.fonts.load('600 44px "Cormorant Garamond"')
      await doc.fonts.load('400 14px "Manrope"')
      await doc.fonts.load('500 14px "Manrope"')
      await doc.fonts.load('600 14px "Manrope"')
      await doc.fonts.ready
      for (const name of ['Cormorant Garamond', 'Manrope']) {
        if (![...doc.fonts].some(font => font.family.replace(/["']/g, '') === name && font.status === 'loaded')) throw new Error('Storefront font did not load.')
      }
    })(),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Storefront font loading timed out.')), 12000)),
  ])
}

/** Range rects measure actual glyph wrapping, including explicit headline spans.
 * No truncation, font reduction or overflow hiding is used to pass validation. */
export function measureSettingsPreview(doc: Document, width: number, fields: readonly string[]): GeometryResult {
  const errors: Record<string, string> = {}
  const label = (key: string) => key.replace(/([A-Z])/g, ' $1').toLowerCase().replace('cta', 'CTA')
  const check = (key: string, node: Element | null, maxLines: number) => {
    if (!fields.includes(key)) return
    if (!(node instanceof doc.defaultView!.HTMLElement)) { errors[key] = `The ${label(key)} preview is unavailable at ${width}px.`; return }
    const rect = node.getBoundingClientRect(), range = doc.createRange(), tops: number[] = []
    const walker = doc.createTreeWalker(node, 4)
    let text: Node | null
    let overflow = node.scrollWidth > node.clientWidth + 1
    while ((text = walker.nextNode())) {
      if (!text.textContent?.trim()) continue
      range.selectNodeContents(text)
      for (const box of range.getClientRects()) {
        if (!tops.some(top => Math.abs(top - box.top) < 2)) tops.push(box.top)
        if (box.left < rect.left - 1 || box.right > rect.right + 1) overflow = true
      }
    }
    if (tops.length > maxLines || overflow) errors[key] = `The ${label(key)} exceeds ${maxLines} rendered ${maxLines === 1 ? 'line' : 'lines'} or overflows at ${width}px.`
  }
  const hero = doc.querySelector('.hero-content')
  check('heroEyebrow', hero?.querySelector('.eyebrow-label') ?? null, 1)
  check('heroHeading', hero?.querySelector('h1') ?? null, width < 1024 ? 3 : 2)
  check('heroSubtitle', hero?.querySelector('h1 + p') ?? null, width < 1024 ? 3 : 2)
  const buttons = hero?.querySelectorAll('a')
  check('primaryCtaText', buttons?.[0]?.querySelector('span') ?? null, 1)
  check('secondaryCtaText', buttons?.[1]?.querySelector('span') ?? null, 1)
  if (buttons?.length && fields.some(f => ['primaryCtaText', 'secondaryCtaText', 'primaryCtaLink', 'secondaryCtaLink'].includes(f))) {
    const pair = buttons[0].parentElement!, box = pair.getBoundingClientRect(), content = hero!.getBoundingClientRect()
    if (pair.scrollWidth > pair.clientWidth + 1 || box.right > content.right + 1 || [...buttons].some(b => b.getBoundingClientRect().right > box.right + 1)) errors.primaryCtaText = `The CTA pair exceeds its available width at ${width}px.`
  }
  if (hero && fields.some(f => f.startsWith('hero') || f.includes('Cta'))) {
    const content = hero.getBoundingClientRect(), section = hero.parentElement!.getBoundingClientRect()
    if (content.top < section.top - 1 || content.bottom > section.bottom + 1) errors.heroHeading = `Hero content exceeds the available section height at ${width}px.`
  }
  const footer = doc.querySelector('footer')
  check('footerDescription', footer?.querySelector(':scope > div:first-child > div:first-child > p') ?? null, 4)
  const contact = footer?.querySelector(':scope > div:first-child > div:last-child')
  check('emailAddress', contact?.querySelector('a[href^="mailto:"]') ?? null, 3)
  check('phoneNumber', contact?.querySelector('a[href^="tel:"]') ?? null, 1)
  check('businessAddress', contact?.querySelector('div > p') ?? null, 6)
  const announcement = doc.querySelector('[aria-label="Announcement"]')
  if (announcement) {
    const row = announcement.querySelector(':scope > div > div')
    check('announcementText', row?.querySelector('span') ?? null, 1)
    check('announcementCtaLabel', row?.querySelector('a span') ?? null, 1)
    if (fields.some(f => f.startsWith('announcement')) && row && (row.scrollWidth > row.clientWidth + 1 || row.getBoundingClientRect().width > width - 32 + 1)) errors.announcementText = `The announcement and CTA exceed their combined width at ${width}px.`
  }
  return { ok: Object.keys(errors).length === 0, errors }
}
