import { createClient } from '@sanity/client'
import { z } from 'zod'
import { policyPages, policyRelease } from '../../../shared/policyPages.js'
import { portableTextBlockSchema } from '../schemas/blogV1.js'
import { createBlogSanityConfig } from '../config/blogSanity.js'
import { createSanityEditorialReadService, SanityEditorialReadError } from './sanityEditorialSource.js'
import { createPublishedSanityReader } from './sanityBlogSource.js'

export class PolicyReadError extends Error {
  constructor(code = 'POLICY_UNAVAILABLE') {
    super(code === 'POLICY_NOT_FOUND' ? 'No CMS policy is available for this established page.' : code === 'POLICY_INVALID_REQUEST' ? 'Select an established policy page.' : 'CMS policy content is temporarily unavailable. Existing public policies have not been changed.')
    this.code = code; this.status = code === 'POLICY_NOT_FOUND' ? 404 : code === 'POLICY_INVALID_REQUEST' ? 400 : 503
  }
}
export const policyProjection = '{_id,_type,_rev,_updatedAt,route,title,effectiveDate,body}'
export const POLICY_PUBLIC_QUERY = `{"total":count(*[_type=="policyPage" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))]),"documents":*[_type=="policyPage" && !(_id in path("drafts.**")) && !(_id in path("versions.**"))] | order(_id asc)[0...5] ${policyProjection}}`
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value)
const metadata = z.object({
  _id: z.string().min(1).max(100), _type: z.literal('policyPage'), _rev: z.string().min(1).max(200),
  _updatedAt: z.iso.datetime({ offset: true }), route: z.string().max(100),
  title: z.string().max(120).nullish(),
  effectiveDate: dateOnly.nullish(), body: z.unknown().optional(),
})
const body = z.array(portableTextBlockSchema).min(1).max(200).refine(value => JSON.stringify(value).length <= 200000 && new Set(value.map(block => block._key)).size === value.length)
export function policySnapshot(input, { publishedOnly = false } = {}) {
  const parsed = z.object({ total: z.number().int().min(0).max(publishedOnly ? 4 : 8), documents: z.array(metadata).max(publishedOnly ? 4 : 8) }).safeParse(input)
  if (!parsed.success || parsed.data.documents.length !== parsed.data.total) throw new PolicyReadError()
  const groups = new Map(), seen = new Set()
  for (const document of parsed.data.documents) {
    const draft = document._id.startsWith('drafts.'), id = draft ? document._id.slice(7) : document._id
    const page = policyPages.find(page => page.id === id)
    if (!page || seen.has(document._id) || publishedOnly && draft || page.path !== document.route) throw new PolicyReadError()
    seen.add(document._id)
    const pair = groups.get(id) || {}; pair[draft ? 'draft' : 'published'] = document; groups.set(id, pair)
  }
  return groups
}
export function policyDocument(document, key) {
  const page = policyPages.find(page => page.key === key)
  const parsed = body.safeParse(document?.body)
  if (!page || !document || ![page.id, `drafts.${page.id}`].includes(document._id) || document.route !== page.path || !dateOnly.safeParse(document.effectiveDate).success || !parsed.success
    || typeof document.title !== 'string' || document.title.trim().length < 3 || /[<>\u0000-\u001f]/.test(document.title)) throw new PolicyReadError()
  return { id: page.id, key: page.key, path: page.path, title: document.title, effectiveDate: document.effectiveDate, updatedAt: document._updatedAt, revision: document._rev, body: parsed.data }
}
export function policyStudioUrl(environment) {
  try {
    const url = new URL(environment.SANITY_STUDIO_URL || '')
    if (url.username || url.password || url.search || url.hash || url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) throw Error()
    return url.href.replace(/\/$/, '')
  } catch { throw new PolicyReadError() }
}
export function createPolicyEditorialService({ environment = process.env, readerFactory = createSanityEditorialReadService, release = policyRelease } = {}) {
  const baseUrl = policyStudioUrl(environment)
  async function snapshot() {
    try { return policySnapshot(await readerFactory({ environment }).policySnapshot()) }
    catch (error) { if (error instanceof SanityEditorialReadError) throw error; throw new PolicyReadError() }
  }
  return Object.freeze({
    async list() {
      const groups = await snapshot()
      const items = policyPages.map(page => {
        const pair = groups.get(page.id), document = pair?.draft || pair?.published
        let previewAvailable = false
        if (document) { try { policyDocument(document, page.key); previewAvailable = true } catch { /* Incomplete drafts remain visible as metadata, not publishable previews. */ } }
        let publishedAvailable = false
        if (pair?.published) { try { policyDocument(pair.published, page.key); publishedAvailable = true } catch { /* Invalid published content is unavailable, never a static fallback. */ } }
        return { ...page, cmsStatus: pair?.published ? pair.draft ? 'changes' : 'published' : pair?.draft ? 'draft' : 'missing',
          effectiveDate: document?.effectiveDate || null, updatedAt: document?._updatedAt || null, revision: document?._rev || null,
          source: !release.publicDeliveryEnabled ? 'Static Content' : publishedAvailable ? 'CMS Published' : 'CMS Unavailable',
          publishedEffectiveDate: publishedAvailable ? pair.published.effectiveDate : null, previewAvailable,
          editUrl: release.studioEditingEnabled ? `${baseUrl}/intent/edit/id=${encodeURIComponent(page.id)};type=policyPage` : null }
      })
      return { items, summary: { total: policyPages.length, published: items.filter(page => ['published', 'changes'].includes(page.cmsStatus)).length,
        publishedOnly: items.filter(page => page.cmsStatus === 'published').length,
        draftOnly: items.filter(page => page.cmsStatus === 'draft').length,
        unpublishedChanges: items.filter(page => page.cmsStatus === 'changes').length,
        missing: items.filter(page => page.cmsStatus === 'missing').length,
        drafts: items.filter(page => ['draft', 'changes'].includes(page.cmsStatus)).length,
        static: items.filter(page => page.source === 'Static Content').length,
        cmsSelected: items.filter(page => page.source === 'CMS Published').length,
        unavailable: items.filter(page => page.source === 'CMS Unavailable').length },
        delivery: { enabled: release.publicDeliveryEnabled, scope: 'server-configuration' },
        studio: { baseUrl, editingEnabled: release.studioEditingEnabled }, connection: { checkedAt: new Date().toISOString() } }
    },
    async preview(key) {
      const page = policyPages.find(page => page.key === key)
      if (!page) throw new PolicyReadError('POLICY_INVALID_REQUEST')
      const pair = (await snapshot()).get(page.id)
      if (!pair) throw new PolicyReadError('POLICY_NOT_FOUND')
      return policyDocument(pair.draft || pair.published, key)
    },
  })
}
/** Prepared reader; only the separate release gate can mount public delivery. */
export function createPolicyPublicService({ environment = process.env, clientFactory } = {}) {
  const config = createBlogSanityConfig(environment)
  // Fixed policy.* IDs are private paths in Sanity even in a public dataset.
  // Authenticate server-side, but keep published-only queries and projection.
  const token = environment.SANITY_API_TOKEN?.trim()
  if (!token || token.length > 4096 || /\s/.test(token)) throw new PolicyReadError()
  const reader = createPublishedSanityReader({ config,
    clientFactory: options => (clientFactory || createClient)({ ...options, token }),
  })
  const project = (document, key) => ({ ...policyDocument(document, key), canonicalUrl: new URL(policyPages.find(page => page.key === key).path, config.canonicalOrigin).href })
  return Object.freeze({
  async snapshotPublished() {
    try {
      const groups = policySnapshot(await reader.read(POLICY_PUBLIC_QUERY, {}), { publishedOnly: true })
      // Publication cutover requires the complete fixed set; missing content is
      // not an invitation to advertise an obsolete static policy or partial XML.
      return policyPages.map(page => {
        const document = groups.get(page.id)?.published
        if (!document) throw new PolicyReadError('POLICY_NOT_FOUND')
        return project(document, page.key)
      })
    } catch (error) { if (error instanceof PolicyReadError) throw error; throw new PolicyReadError() }
  }, async get(key) {
    const page = policyPages.find(page => page.key === key)
    if (!page) throw new PolicyReadError('POLICY_INVALID_REQUEST')
    try {
      const pair = policySnapshot(await reader.read(POLICY_PUBLIC_QUERY, {}), { publishedOnly: true }).get(page.id)
      if (!pair?.published) throw new PolicyReadError('POLICY_NOT_FOUND')
      return project(pair.published, key)
    } catch (error) { if (error instanceof PolicyReadError) throw error; throw new PolicyReadError() }
  } })
}
