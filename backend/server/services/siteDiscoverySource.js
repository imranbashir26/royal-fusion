import { z } from 'zod'
import { metadataCanonicalOrigin, staticMetadata, policyMetadata } from '../../../shared/metadataPolicy.js'
import { createSanityBlogV1Service } from './sanityBlogSource.js'
import { SITE_DISCOVERY_LIMITS, discoveryUnavailable } from './siteDiscovery.js'
import { policyRelease } from '../../../shared/policyPages.js'
import { createPolicyPublicService } from './policySource.js'

const timestamp = z.iso.datetime({ offset: true }).nullish()
const product = z.object({ id: z.uuid(), slug: z.string().min(1).max(200), name: z.string().trim().min(1).max(500),
  status: z.literal('Published'), active: z.literal(true), commerce_kind: z.enum(['standard', 'tester', 'tester_pack']), updated_at: timestamp })
const definition = z.object({ product_id: z.uuid(), mode: z.enum(['fixed', 'configurable']), updated_at: timestamp })
const seoRow = z.object({ route_path: z.string(), active: z.literal(true), robots: z.string().max(500), updated_at: timestamp })

/** Explicit minimal reads of the same canonical products/definitions and active
 * public SEO population. Exact counts reject server row caps and overflow. */
export function createSiteDiscoveryLoader({ client, blogs, policies, policyCmsDelivery = policyRelease.publicDeliveryEnabled }) {
  if (!client || typeof client.from !== 'function' || typeof blogs?.snapshotSummaries !== 'function') throw discoveryUnavailable()
  async function complete(query, max, signal) {
    const { data, count, error } = await query.range(0, max).abortSignal(signal)
    if (error || !Array.isArray(data) || !Number.isSafeInteger(count) || count < 0 || count > max || data.length !== count) throw discoveryUnavailable()
    return data
  }
  return async signal => {
    // Wait for all started operations, even on a failure; callers retain their
    // single in-flight lease until this operation settles. No partial success.
    const results = await Promise.allSettled([
      complete(client.from('products').select('id,slug,name,status,active,commerce_kind,updated_at', { count: 'exact' })
        .eq('status', 'Published').eq('active', true).in('commerce_kind', ['standard', 'tester', 'tester_pack']).order('id', { ascending: true }), SITE_DISCOVERY_LIMITS.products, signal),
      complete(client.from('seo_settings').select('route_path,robots,active,updated_at', { count: 'exact' }).eq('active', true)
        .in('route_path', [...Object.keys(staticMetadata), ...Object.keys(policyMetadata)]).order('route_path', { ascending: true }), 10, signal),
      blogs.snapshotSummaries(),
      policyCmsDelivery ? Promise.resolve().then(() => {
        if (typeof policies?.snapshotPublished !== 'function') throw discoveryUnavailable()
        return policies.snapshotPublished()
      }) : Promise.resolve(null),
    ])
    if (results.some(result => result.status !== 'fulfilled')) throw discoveryUnavailable()
    const rows = results[0].value.map(row => product.parse(row)), seo = results[1].value.map(row => seoRow.parse(row))
    const packs = rows.filter(row => row.commerce_kind === 'tester_pack')
    const definitions = packs.length ? (await complete(client.from('tester_packs').select('product_id,mode,updated_at', { count: 'exact' })
      .in('product_id', packs.map(row => row.id)).order('product_id', { ascending: true }), SITE_DISCOVERY_LIMITS.products, signal)).map(row => definition.parse(row)) : []
    if (definitions.length !== packs.length || new Set(definitions.map(row => row.product_id)).size !== definitions.length
      || definitions.some(row => !packs.some(pack => pack.id === row.product_id))) throw discoveryUnavailable()
    const map = row => ({ id: row.id, slug: row.slug, name: row.name, status: row.status, active: row.active,
      commerceKind: row.commerce_kind, updatedAt: row.updated_at,
      ...(row.commerce_kind === 'tester_pack' ? { definitionUpdatedAt: definitions.find(d => d.product_id === row.id).updated_at } : {}) })
    return { products: rows.filter(row => row.commerce_kind !== 'tester_pack').map(map), packs: packs.map(map),
      seo: seo.map(row => ({ slug: row.route_path, robots: row.robots, active: true, updatedAt: row.updated_at })), articles: results[2].value,
      ...(policyCmsDelivery ? { policySource: 'cms', policies: results[3].value } : {}) }
  }
}

/** Lazy production composition: publication holds cause zero source reads/client
 * construction. Enabled policy reads use the server-only Viewer token; catalogue
 * reads and published blog reads retain their existing sources. No protected SEO RPC is used. */
export function configuredSiteDiscoveryLoader({ client, environment = process.env }) {
  if (environment.CLIENT_ORIGIN?.split(',')[0].trim() !== metadataCanonicalOrigin
    || environment.ENABLE_SANITY_BLOG_API !== 'true') throw discoveryUnavailable()
  return createSiteDiscoveryLoader({ client, blogs: createSanityBlogV1Service({ environment }),
    ...(policyRelease.publicDeliveryEnabled ? { policies: createPolicyPublicService({ environment }) } : {}) })
}
