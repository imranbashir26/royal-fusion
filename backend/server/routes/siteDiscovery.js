import { Router } from 'express'
import { seoDiscoveryRelease } from '../../../shared/seoDiscoveryRelease.js'
import { generateSiteSitemap, generateRobots } from '../services/siteDiscovery.js'

/** Exact document routes, behind immutable publication holds. Trusted injection
 * enables disposable fixtures; no request/environment input bypasses the hold. */
export function createSiteDiscoveryRouter({ loadSnapshot, release = seoDiscoveryRelease, canonicalReady = () => true, timeoutMs = 8000, logger = console }) {
  if (typeof loadSnapshot !== 'function' || !Number.isInteger(timeoutMs) || timeoutMs < 10 || timeoutMs > 10000) throw new TypeError('Invalid site discovery configuration.')
  const router = Router(); let busy = false
  const send = (req, res, status, body, type = 'text/plain') => {
    if (res.destroyed) return
    res.status(status).type(`${type}; charset=utf-8`).set({ 'Cache-Control': 'no-store', 'CDN-Cache-Control': 'no-store',
      'Vercel-CDN-Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Length': String(Buffer.byteLength(body)) })
    if (status === 503) res.set('Retry-After', '60')
    res.end(req.method === 'HEAD' ? undefined : body)
  }
  router.use(async (req, res, next) => {
    const sitemap = req.path === '/sitemap.xml', robots = req.path === '/robots.txt'
    if (!sitemap && !robots) return next()
    if ((sitemap ? release.sitemap : release.robots) !== true) return send(req, res, 404, 'Not found.\n')
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      res.set('Allow', 'GET, HEAD, OPTIONS'); return send(req, res, 405, 'Method not allowed.\n')
    }
    if (req.method === 'OPTIONS') { res.set({ Allow: 'GET, HEAD, OPTIONS', 'Cache-Control': 'no-store' }); return res.status(204).end() }
    if (req.url.includes('?')) return send(req, res, 400, 'Discovery request is invalid.\n')
    try { if (!canonicalReady()) throw new Error() }
    catch { return send(req, res, 503, 'Site discovery is temporarily unavailable.\n') }
    if (robots) return send(req, res, 200, generateRobots({ sitemapApproved: release.sitemap === true }))
    if (busy) return send(req, res, 503, 'Site discovery is temporarily unavailable.\n')
    busy = true
    const controller = new AbortController(); let timer, cancel
    // The lease belongs to the actual operation, not the timeout race. A source
    // ignoring cancellation cannot accumulate unlimited work on repeated calls.
    const operation = Promise.resolve().then(() => loadSnapshot(controller.signal)).then(generateSiteSitemap).finally(() => { busy = false })
    try {
      const deadline = new Promise((_, reject) => {
        cancel = () => { controller.abort(); reject(new Error('Unavailable')) }
        timer = setTimeout(cancel, timeoutMs); req.once('aborted', cancel)
      })
      send(req, res, 200, await Promise.race([operation, deadline]), 'application/xml')
    } catch {
      try { logger.warn({ event: 'site.discovery.unavailable', status: 503 }) } catch { /* Diagnostics never alter delivery. */ }
      send(req, res, 503, 'Site discovery is temporarily unavailable.\n')
    } finally { clearTimeout(timer); if (cancel) req.removeListener('aborted', cancel) }
  })
  return router
}
