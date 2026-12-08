import { createClient } from '@sanity/client'
import { defineQuery } from 'groq'
import { z } from 'zod'
import { createSanityReadConfig } from '../config/blogSanity.js'

const messages = Object.freeze({
  SANITY_TOKEN_MISSING: 'The server-side Sanity read token is not configured.',
  SANITY_CONFIGURATION_INVALID: 'Sanity editorial read configuration is invalid.',
  SANITY_AUTHENTICATION_FAILED: 'Sanity read authentication failed.',
  SANITY_READ_FORBIDDEN: 'The Sanity token does not permit the requested read.',
  SANITY_READ_UNAVAILABLE: 'Sanity editorial reads are temporarily unavailable.',
  SANITY_READ_INVALID: 'Sanity editorial read parameters are invalid.',
  SANITY_EDITORIAL_LIMIT: 'The editorial catalogue exceeds the 1,000-version safety limit. No partial statistics are shown.',
})

export class SanityEditorialReadError extends Error {
  constructor(code) {
    super(messages[code] || messages.SANITY_READ_UNAVAILABLE)
    this.name = 'SanityEditorialReadError'
    this.code = Object.hasOwn(messages, code) ? code : 'SANITY_READ_UNAVAILABLE'
    this.status = code === 'SANITY_READ_INVALID' ? 400 : code === 'SANITY_EDITORIAL_LIMIT' ? 422 : 503
    // Never retain the SDK error, request, headers, credentials or cause.
  }
}

const visible = '!(_id in path("versions.**"))'
const drafts = '_id in path("drafts.**")'
const population = type => `_type == "${type}" && ${visible}`
const counts = type => /* groq */ `{
  "published": count(*[${population(type)} && !(${drafts})]),
  "drafts": count(*[${population(type)} && ${drafts}]),
  "unique": count(array::unique(*[${population(type)}]{
    "id": select(${drafts} => string::split(_id, "drafts.")[1], _id)
  }.id))
}`

// raw is intentional: count both native draft/published versions in one snapshot.
// No release versions, document bodies, arbitrary queries or caller-selected perspectives.
export const SANITY_EDITORIAL_INVENTORY_QUERY = defineQuery(/* groq */ `{
  "articles": ${counts('blogPost')},
  "authors": ${counts('author')},
  "categories": ${counts('blogCategory')},
  "metadata": *[${population('blogPost')}] | order(_id asc) [$offset...$end] {
    _id, title, "slug": slug.current, publishedAt, _createdAt, _updatedAt,
    "isDraft": ${drafts}, "author": author->name, "category": category->title,
    "authorId": author->_id, "categoryId": category->_id,
    "imageAssetId": featuredImage.asset._ref, "imageUrl": featuredImage.asset->url,
    imageAlt, seoTitle, seoDescription
  }
}`)

const countSchema = z.object({ published: z.number().int().nonnegative(), drafts: z.number().int().nonnegative(), unique: z.number().int().nonnegative() })
const optionalText = z.string().max(10000).nullable().optional()
const metadataSchema = z.object({
  _id: z.string().min(1).max(512), title: optionalText, slug: optionalText,
  publishedAt: optionalText, _createdAt: optionalText, _updatedAt: optionalText,
  isDraft: z.boolean(), author: optionalText, category: optionalText,
  authorId: optionalText, categoryId: optionalText, imageUrl: optionalText,
  imageAssetId: optionalText, imageAlt: optionalText, seoTitle: optionalText, seoDescription: optionalText,
})
const inventorySchema = z.object({
  articles: countSchema, authors: countSchema, categories: countSchema,
  metadata: z.array(metadataSchema).max(1001),
})

/** Server-only read capability. Never returns the SDK or token.
 * The protected Admin route enforces authentication/RBAC before invoking it.
 * @param {{environment?: NodeJS.ProcessEnv, clientFactory?: typeof createClient}} [options]
 */
export function createSanityEditorialReadService({ environment = process.env, clientFactory = createClient } = {}) {
  let config, client
  try { config = createSanityReadConfig(environment) }
  catch { throw new SanityEditorialReadError('SANITY_CONFIGURATION_INVALID') }
  const token = environment.SANITY_API_TOKEN?.trim()
  if (!token) throw new SanityEditorialReadError('SANITY_TOKEN_MISSING')
  if (token.length > 4096 || /\s/.test(token)) throw new SanityEditorialReadError('SANITY_AUTHENTICATION_FAILED')
  try {
    client = clientFactory({
      projectId: config.projectId, dataset: config.dataset, apiVersion: config.apiVersion,
      token, perspective: 'raw', useCdn: false, timeout: config.timeoutMs, maxRetries: 0,
      stega: { enabled: false }, resultSourceMap: false,
    })
  } catch { throw new SanityEditorialReadError('SANITY_CONFIGURATION_INVALID') }

  async function read(operation) {
    const controller = new AbortController()
    let timer
    try {
      return await Promise.race([
        Promise.resolve().then(() => operation(controller.signal)),
        new Promise((_, reject) => {
          timer = setTimeout(() => { controller.abort(); reject(new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')) }, config.timeoutMs)
        }),
      ])
    } catch (error) {
      // SDK errors can embed Authorization headers; expose fixed metadata only.
      const code = error?.statusCode === 401 ? 'SANITY_AUTHENTICATION_FAILED'
        : error?.statusCode === 403 ? 'SANITY_READ_FORBIDDEN' : 'SANITY_READ_UNAVAILABLE'
      throw new SanityEditorialReadError(code)
    } finally { clearTimeout(timer) }
  }

  async function snapshot(offset, limit) {
    // A public dataset query alone does not prove token validity.
    const identity = await read(signal => client.request({ uri: '/users/me', method: 'GET', signal }))
    if (!identity || typeof identity.id !== 'string' || !identity.id) throw new SanityEditorialReadError('SANITY_AUTHENTICATION_FAILED')
    const result = await read(signal => client.fetch(SANITY_EDITORIAL_INVENTORY_QUERY, { offset, end: offset + limit }, {
      perspective: 'raw', useCdn: false, signal, stega: false, resultSourceMap: false,
    }))
    const parsed = inventorySchema.safeParse(result)
    if (!parsed.success) throw new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')
    return parsed.data
  }

  return Object.freeze({
    async policySnapshot() {
      // Fixed type, projection and bound; no caller-provided GROQ or perspective.
      const identity = await read(signal => client.request({ uri: '/users/me', method: 'GET', signal }))
      if (!identity || typeof identity.id !== 'string' || !identity.id) throw new SanityEditorialReadError('SANITY_AUTHENTICATION_FAILED')
      return read(signal => client.fetch(`{"total":count(*[_type=="policyPage" && !(_id in path("versions.**"))]),"documents":*[_type=="policyPage" && !(_id in path("versions.**"))] | order(_id asc)[0...9] {_id,_type,_rev,_updatedAt,route,title,effectiveDate,body}}`, {}, {
        perspective: 'raw', useCdn: false, signal, stega: false, resultSourceMap: false,
      }))
    },
    async inspect({ offset = 0, limit = 25 } = {}) {
      if (!Number.isInteger(offset) || offset < 0 || offset > 100000 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new SanityEditorialReadError('SANITY_READ_INVALID')
      }
      const data = await snapshot(offset, limit)
      return { authenticated: true, ...data, pagination: {
        offset, limit, totalVersions: data.articles.published + data.articles.drafts,
      } }
    },
    async list(input = {}) {
      // One bounded, coherent metadata/count snapshot, before grouping/filtering/pagination.
      const data = await snapshot(0, 1001)
      return editorialListing(data, input, config, environment)
    },
  })
}

export const editorialListSchema = z.strictObject({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().pipe(z.union([z.literal(10), z.literal(20), z.literal(50)])).default(20),
  search: z.string().trim().max(120).refine(value => !/[\u0000-\u001f\u007f]/.test(value)).default(''),
  status: z.enum(['all', 'published', 'draft', 'changes']).default('all'),
  author: z.string().max(512).default(''), category: z.string().max(512).default(''),
  sort: z.enum(['updated_desc', 'updated_asc', 'published_desc', 'title_asc', 'title_desc']).default('updated_desc'),
})

function studioLinks(environment) {
  try {
    const url = new URL(environment.SANITY_STUDIO_URL?.trim() || 'http://127.0.0.1:3333')
    if (url.username || url.password || url.search || url.hash || !['http:', 'https:'].includes(url.protocol)
      || (url.protocol === 'http:' && !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) throw new Error()
    const baseUrl = url.href.replace(/\/$/, '')
    return { baseUrl, createUrl: `${baseUrl}/intent/create/type=blogPost` }
  } catch { throw new SanityEditorialReadError('SANITY_CONFIGURATION_INVALID') }
}

function editorialListing(data, input, config, environment) {
  const parsed = editorialListSchema.safeParse(input)
  if (!parsed.success) throw new SanityEditorialReadError('SANITY_READ_INVALID')
  const filters = parsed.data, totalVersions = data.articles.published + data.articles.drafts
  if (totalVersions > 1000) throw new SanityEditorialReadError('SANITY_EDITORIAL_LIMIT')
  if (data.metadata.length !== totalVersions) throw new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')
  const grouped = new Map(), seen = new Set(), studio = studioLinks(environment)
  for (const row of data.metadata) {
    if (seen.has(row._id) || row.isDraft !== row._id.startsWith('drafts.') || row._id.startsWith('versions.')) throw new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')
    seen.add(row._id)
    const id = row.isDraft ? row._id.slice(7) : row._id
    const pair = grouped.get(id) || {}
    pair[row.isDraft ? 'draft' : 'published'] = row
    grouped.set(id, pair)
  }
  if (grouped.size !== data.articles.unique) throw new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')
  const items = [...grouped].map(([id, pair]) => {
    const row = pair.draft || pair.published
    let imageUrl = null
    try {
      const url = new URL(row.imageUrl)
      if (url.protocol === 'https:' && url.hostname === 'cdn.sanity.io' && !url.username && !url.password
        && url.pathname.startsWith(`/images/${config.projectId}/${config.dataset}/`)) imageUrl = url.href
    } catch { /* Missing or unsafe photography uses the Admin placeholder. */ }
    const publishedSlug = pair.published?.slug
    return { id, title: row.title || 'Untitled article', slug: row.slug || null,
      author: row.author || null, authorId: row.authorId || null, category: row.category || null, categoryId: row.categoryId || null,
      imageUrl, imageAlt: row.imageAlt || row.title || 'Article photography',
      status: pair.published ? pair.draft ? 'changes' : 'published' : 'draft',
      publishedAt: pair.published?.publishedAt || null, updatedAt: row._updatedAt || null,
      viewPath: typeof publishedSlug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(publishedSlug) && publishedSlug.length <= 96 ? `/blogs/${publishedSlug}` : null,
      editUrl: `${studio.baseUrl}/intent/edit/id=${encodeURIComponent(id)};type=blogPost`,
    }
  })
  const summary = { total: grouped.size, published: items.filter(row => row.status !== 'draft').length,
    drafts: items.filter(row => row.status === 'draft').length, unpublishedChanges: items.filter(row => row.status === 'changes').length }
  if (summary.published !== data.articles.published || summary.drafts + summary.unpublishedChanges !== data.articles.drafts) throw new SanityEditorialReadError('SANITY_READ_UNAVAILABLE')
  const facets = field => [...new Map(items.filter(row => row[`${field}Id`]).map(row => [row[`${field}Id`], { id: row[`${field}Id`], name: row[field] || 'Unnamed' }])).values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  const filtered = items.filter(row => (!filters.search || row.title.toLowerCase().includes(filters.search.toLowerCase()))
    && (filters.status === 'all' || row.status === filters.status) && (!filters.author || row.authorId === filters.author) && (!filters.category || row.categoryId === filters.category))
  const timestamp = value => Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0
  filtered.sort((a, b) => {
    const compared = filters.sort === 'title_asc' || filters.sort === 'title_desc' ? a.title.localeCompare(b.title) * (filters.sort === 'title_desc' ? -1 : 1)
      : filters.sort === 'published_desc' ? timestamp(b.publishedAt) - timestamp(a.publishedAt)
        : (timestamp(b.updatedAt) - timestamp(a.updatedAt)) * (filters.sort === 'updated_asc' ? -1 : 1)
    return compared || a.id.localeCompare(b.id)
  })
  const start = (filters.page - 1) * filters.pageSize
  return { items: filtered.slice(start, start + filters.pageSize), summary,
    facets: { authors: facets('author'), categories: facets('category') },
    pagination: { page: filters.page, pageSize: filters.pageSize, total: filtered.length, totalPages: Math.ceil(filtered.length / filters.pageSize) },
    connection: { status: 'connected', checkedAt: new Date().toISOString(), projectId: config.projectId, dataset: config.dataset }, studio }
}
