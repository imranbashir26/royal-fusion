import { z } from 'zod'
import { metadataCanonical, resolveRouteMetadata, staticMetadata, policyMetadata } from '../../../shared/metadataPolicy.js'
import { policyPages, policyRelease } from '../../../shared/policyPages.js'
import { policySnapshot, policyDocument } from './policySource.js'
import { escapeSitemapXml } from './blogSitemap.js'

export const SITE_DISCOVERY_LIMITS = Object.freeze({ products: 1000, articles: 50, urls: 1100, sourceBytes: 2 * 1024 * 1024, xmlBytes: 256 * 1024 })
export const discoveryUnavailable = () => new Error('Site discovery is temporarily unavailable.')
const date = z.iso.datetime({ offset: true })
export function modificationDate(value) {
  if (value === undefined || value === null) return null
  if (!date.safeParse(value).success) throw discoveryUnavailable()
  return new Date(value).toISOString()
}

/** Complete validated public identity snapshot only; no pricing, HTML rendering,
 * writer, SDK, environment lookup or fallback catalogue is part of this policy. */
export function generateSiteSitemap(snapshot, { policyCmsDelivery = policyRelease.publicDeliveryEnabled } = {}) {
  try {
    if (!snapshot || !Array.isArray(snapshot.products) || !Array.isArray(snapshot.packs)
      || !Array.isArray(snapshot.seo) || !Array.isArray(snapshot.articles)
      || snapshot.products.length + snapshot.packs.length > SITE_DISCOVERY_LIMITS.products
      || snapshot.articles.length > SITE_DISCOVERY_LIMITS.articles || snapshot.seo.length > 10
      || Buffer.byteLength(JSON.stringify(snapshot)) > SITE_DISCOVERY_LIMITS.sourceBytes) throw discoveryUnavailable()
    const entries = new Map(), ids = new Set(), slugs = new Set(), seoPaths = new Set()
    for (const row of snapshot.seo) {
      if (!row || typeof row.slug !== 'string' || ![...Object.keys(staticMetadata), ...Object.keys(policyMetadata)].includes(row.slug)
        || typeof row.active !== 'boolean' || typeof row.robots !== 'string' || seoPaths.has(row.slug)) throw discoveryUnavailable()
      seoPaths.add(row.slug)
    }
    const add = (path, metadata, lastmod = null) => {
      if (!metadata.eligible || metadata.state !== 'ready') return
      const expected = metadataCanonical(path)
      if (!expected || metadata.canonical !== expected || entries.has(expected)) throw discoveryUnavailable()
      entries.set(expected, lastmod)
    }
    // Saved static overrides have real change timestamps. Bundled pages, lists
    // and held policy content have no authoritative content modification date.
    for (const path of [...Object.keys(staticMetadata), ...(policyCmsDelivery ? [] : Object.keys(policyMetadata))]) {
      const metadata = resolveRouteMetadata({ path, seo: snapshot.seo })
      const override = snapshot.seo.find(row => row.slug === path && row.active)
      add(path, metadata, metadata.source === 'saved-static' ? modificationDate(override?.updatedAt) : null)
    }
    if (policyCmsDelivery) {
      if (snapshot.policySource !== 'cms' || !Array.isArray(snapshot.policies) || snapshot.policies.length !== policyPages.length) throw discoveryUnavailable()
      const groups = policySnapshot({ total: snapshot.policies.length, documents: snapshot.policies.map(document => ({
        _id: document.id, _type: 'policyPage', _rev: document.revision, _updatedAt: document.updatedAt,
        route: document.path, title: document.title, effectiveDate: document.effectiveDate, body: document.body,
      })) }, { publishedOnly: true })
      for (const page of policyPages) {
        const dto = snapshot.policies.find(document => document.id === page.id)
        if (!dto || dto.key !== page.key || dto.canonicalUrl !== metadataCanonical(page.path)) throw discoveryUnavailable()
        const document = policyDocument(groups.get(page.id)?.published, page.key)
        // Reuse shared canonical/robots eligibility, but only after proving the
        // owning CMS document is published and valid. No static body fallback.
        add(page.path, resolveRouteMetadata({ path: page.path, seo: snapshot.seo }), modificationDate(document.updatedAt))
      }
    }
    add('/discovery-packs', resolveRouteMetadata({ path: '/discovery-packs', pack: { state: 'ready' } }))
    for (const [rows, kind, prefix] of [[snapshot.products, 'product', '/product'], [snapshot.packs, 'pack', '/discovery-packs']]) {
      for (const row of rows) {
        if (!row || typeof row.id !== 'string' || !row.id || typeof row.slug !== 'string' || typeof row.name !== 'string'
          || typeof row.status !== 'string' || typeof row.active !== 'boolean' || ids.has(row.id) || slugs.has(row.slug)
          || (kind === 'pack' ? row.commerceKind !== 'tester_pack' : !['standard', 'tester'].includes(row.commerceKind))) throw discoveryUnavailable()
        ids.add(row.id); slugs.add(row.slug)
        if (row.status !== 'Published' || !row.active) continue
        const path = `${prefix}/${row.slug}`
        const metadata = resolveRouteMetadata(kind === 'pack' ? { path, pack: { state: 'ready', data: row } } : { path, products: [row] })
        if (!metadata.eligible) throw discoveryUnavailable() // malformed published identity must not silently disappear
        const own = modificationDate(row.updatedAt), definition = kind === 'pack' ? modificationDate(row.definitionUpdatedAt) : null
        add(path, metadata, own && definition ? (own > definition ? own : definition) : own || definition)
      }
    }
    const blogIds = new Set(), blogSlugs = new Set()
    for (const article of snapshot.articles) {
      if (!article || typeof article.id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(article.id)
        || typeof article.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug) || article.slug.length > 96
        || typeof article.title !== 'string' || !article.title.trim() || typeof article.excerpt !== 'string'
        || !article.seo || typeof article.seo.noIndex !== 'boolean' || blogIds.has(article.id) || blogSlugs.has(article.slug)) throw discoveryUnavailable()
      blogIds.add(article.id); blogSlugs.add(article.slug)
      const path = `/blogs/${article.slug}`, canonical = metadataCanonical(path)
      if (article.seo.canonicalUrl !== canonical) throw discoveryUnavailable()
      const lastmod = modificationDate(article.updatedAt)
      add(path, resolveRouteMetadata({ path, editorial: { state: 'ready', metadata: {
        title: article.seo.title || article.title, description: article.seo.description || article.excerpt,
        canonical, robots: article.seo.noIndex ? 'noindex,follow' : 'index,follow',
      } } }), lastmod)
    }
    // Match the native listing: a genuinely empty listing is noindex; noIndex on
    // an individual article does not transfer to an otherwise nonempty listing.
    add('/blogs', resolveRouteMetadata({ path: '/blogs', editorial: { state: 'ready', metadata: {
      title: 'Royal Fusion Journal', canonical: metadataCanonical('/blogs'),
      robots: snapshot.articles.length ? 'index,follow' : 'noindex,follow',
    } } }))
    if (entries.size > SITE_DISCOVERY_LIMITS.urls) throw discoveryUnavailable()
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
      + [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([url, lastmod]) => `<url><loc>${escapeSitemapXml(url)}</loc>${lastmod ? `<lastmod>${escapeSitemapXml(lastmod)}</lastmod>` : ''}</url>`).join('')
      + '</urlset>\n'
    if (Buffer.byteLength(xml) > SITE_DISCOVERY_LIMITS.xmlBytes) throw discoveryUnavailable()
    return xml
  } catch { throw discoveryUnavailable() }
}

/** Approved launch draft. Private HTML must remain crawlable to observe noindex;
 * robots rules are neither authorization nor an indexing-removal mechanism. */
export function generateRobots({ sitemapApproved = false } = {}) {
  return '# Public launch crawl rules; authentication and page noindex remain independent.\n'
    + 'User-agent: *\nAllow: /\n'
    + (sitemapApproved === true ? `Sitemap: ${metadataCanonical('/sitemap.xml')}\n` : '')
}
