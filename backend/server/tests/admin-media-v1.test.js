import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import cookieParser from 'cookie-parser'
import express from 'express'
import test, { after } from 'node:test'
import { createAuthConfig } from '../auth/config.js'
import { getAuthCookieNames, getSessionCsrfToken } from '../auth/cookies.js'
import { authErrorHandler, requestContext } from '../middleware/authSecurity.js'
import { createAdminMediaV1Router } from '../routes/adminMediaV1.js'
import { CloudinaryService } from '../services/cloudinaryService.js'

const origin = 'https://shop.example.invalid'
const config = createAuthConfig({
  NODE_ENV: 'test',
  CLIENT_ORIGIN: origin,
  AUTH_CSRF_SECRET: 'public-media-contract-test-secret-12345',
  ADMIN_AUTH_PROVIDER: 'prototype',
  CUSTOMER_AUTH_PROVIDER: 'prototype',
  ENABLE_ADMIN_MFA: 'false',
})
const names = getAuthCookieNames(config)
const productColumns = new Set(['id', 'name', 'commerce_kind', 'main_image_url', 'gallery_urls', 'card_image_url', 'card_hover_image_url', 'updated_at'])
const servers = []
after(async () => {
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))))
})

// Sample valid buffers
const validPngBuffer = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
])
const validJpegBuffer = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
])
const validWebpBuffer = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
])

function mockClient(db) {
  return {
    from(table) {
      return new Query(db, table)
    },
  }
}

class Query {
  constructor(db, table) {
    this.db = db
    this.table = table
    this.filters = []
    this.mode = 'read'
  }
  select(columns = '*') {
    if (this.table === 'products' && columns !== '*') {
      for (const column of columns.split(',').map((value) => value.trim())) {
        if (!productColumns.has(column)) this.invalidProductColumn = column
      }
    }
    return this
  }
  eq(key, value) {
    this.filters.push((row) => row[key] === value)
    return this
  }
  contains(key, values) {
    this.filters.push((row) => Array.isArray(row[key]) && values.every((value) => row[key].includes(value)))
    return this
  }
  limit(count) { this.rowLimit = count; return this }
  insert(value) {
    this.mode = 'insert'
    this.value = value
    return this
  }
  update(value) {
    this.mode = 'update'
    this.value = value
    return this
  }
  delete() {
    this.mode = 'delete'
    return this
  }
  single() { return this.execute(true) }
  maybeSingle() { return this.execute(true) }
  then(resolve, reject) { return this.execute(false).then(resolve, reject) }

  async execute(one) {
    if (this.invalidProductColumn) {
      return { data: null, error: { code: 'PGRST204', message: `Unknown products column ${this.invalidProductColumn}` } }
    }
    if (this.table === 'products' && this.mode === 'update') {
      const invalid = Object.keys(this.value).find((column) => !productColumns.has(column))
      if (invalid) return { data: null, error: { code: 'PGRST204', message: `Unknown products column ${invalid}` } }
    }
    if (this.table === 'admin_audit_logs') {
      this.db.audits.push(this.value)
      return { data: null, error: null }
    }
    const rows = this.db[this.table]
    if (!rows) throw new Error(`Unexpected table: ${this.table}`)

    if (this.mode === 'insert') {
      if (this.table === 'product_media' && this.db.failClaimInsert) {
        this.db.failClaimInsert = false
        return { data: null, error: { code: '08006', message: 'Simulated insert failure' } }
      }
      if (this.table === 'product_media' && this.db.simulateClaimConflict) {
        this.db.simulateClaimConflict = false
        rows.push({ id: randomUUID(), ...this.value })
        return { data: null, error: { code: '23505', message: 'Duplicate Cloudinary public ID' } }
      }
      if (this.table === 'product_media' && rows.some((row) => row.cloudinary_public_id === this.value.cloudinary_public_id)) {
        return { data: null, error: { code: '23505', message: 'Duplicate Cloudinary public ID' } }
      }
      if (this.table === 'product_media' && this.value.is_primary && rows.some((row) => row.product_id === this.value.product_id && row.is_primary)) {
        return { data: null, error: { code: '23505', message: 'Duplicate product primary media' } }
      }
      const row = {
        id: randomUUID(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        ...this.value,
      }
      rows.push(row)
      return { data: row, error: null }
    }

    const matchingIndices = []
    const selected = []
    rows.forEach((row, idx) => {
      if (this.filters.every((f) => f(row))) {
        matchingIndices.push(idx)
        if (!this.rowLimit || selected.length < this.rowLimit) selected.push(row)
      }
    })

    if (this.mode === 'update') {
      selected.forEach((row) => {
        Object.assign(row, this.value, { updated_at: new Date().toISOString() })
      })
      return { data: selected[0] ?? null, error: null }
    }

    if (this.mode === 'delete') {
      // remove in reverse order
      for (let i = matchingIndices.length - 1; i >= 0; i--) {
        rows.splice(matchingIndices[i], 1)
      }
      return { data: null, error: null }
    }

    return { data: one ? selected[0] ?? null : selected, error: null }
  }
}

async function start({ cloudinaryFails = false } = {}) {
  const productId = randomUUID()
  const db = {
    products: [
      {
        id: productId,
        name: 'Royal Mirage',
        commerce_kind: 'standard',
        slug: 'royal-mirage',
        sku: 'RF-RM-01',
        main_image_url: 'https://res.cloudinary.com/demo/image/upload/v1/royal-fusion/products/' + productId + '/main-old.webp',
        card_image_url: '',
        card_hover_image_url: '',
        gallery_urls: [],
        active: true,
      },
    ],
    product_media: [
      {
        id: randomUUID(),
        product_id: productId,
        cloudinary_public_id: `royal-fusion/products/${productId}/main-old`,
        secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/royal-fusion/products/' + productId + '/main-old.webp',
        alt_text: 'Old main image',
        media_type: 'image',
        display_order: 0,
        is_primary: true,
      },
    ],
    audits: [],
    promotions: [],
    collections: [],
    categories: [],
  }

  const client = mockClient(db)
  const destroyedPublicIds = []
  const uploadedPublicIds = []

  const mockCloudinaryClient = {
    upload: async ({ folder, publicId, mediaType }) => {
      if (cloudinaryFails) {
        const err = new Error('Cloudinary API upload error')
        err.status = 500
        throw err
      }
      const secureUrl = `https://res.cloudinary.com/demo/image/upload/v1/${publicId}.webp`
      uploadedPublicIds.push(publicId)
      return {
        url: secureUrl,
        secureUrl,
        publicId,
        width: 1000,
        height: 1200,
        format: 'webp',
      }
    },
    destroy: async ({ publicId }) => {
      destroyedPublicIds.push(publicId)
      return { result: 'ok' }
    },
  }

  const cloudinaryService = new CloudinaryService({
    client: mockCloudinaryClient,
    logger: { warn() {}, error() {} },
  })

  const runtime = {
    config,
    repository: { client },
    sessionService: {
      restore: async ({ accessToken }) => {
        if (!accessToken) throw Object.assign(new Error('Authentication required'), { code: 'AUTH_REQUIRED' })
        return {
          record: {
            sessionClass: accessToken === 'customer' ? 'customer' : 'administrator',
            mfaAssurance: 'aal2',
          },
          identity: { id: accessToken, assuranceLevel: 'aal2' },
        }
      },
    },
    adminAuthorization: {
      resolve: async (id) => ({
        userId: id,
        permissions:
          id === 'reader'
            ? ['products.read']
            : id === 'manager'
              ? ['products.manage', 'media.commerce.manage', 'media.delete']
              : id === 'owner'
                ? ['*']
                : [],
      }),
    },
  }

  const app = express()
  app.use(requestContext)
  app.use(express.json())
  app.use(cookieParser())
  app.use('/api/v1/admin/media', createAdminMediaV1Router(runtime, { client, cloudinaryService }))
  app.use(authErrorHandler(config))
  app.use((error, req, res, _next) => {
    res.status(error.status || 500).json({
      error: { code: error.code || 'UNEXPECTED', message: error.message, requestId: req.requestId },
    })
  })

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  servers.push(server)

  return {
    base: `http://127.0.0.1:${server.address().port}/api/v1/admin/media`,
    productId,
    db,
    destroyedPublicIds,
    uploadedPublicIds,
  }
}

async function uploadRequest(api, {
  actor,
  csrf = true,
  productId,
  mediaType = 'main',
  buffer = validPngBuffer,
  filename = 'test.png',
  mimetype = 'image/png',
  altText = 'Test Image',
} = {}) {
  const form = new FormData()
  if (buffer) {
    form.append('file', new Blob([buffer], { type: mimetype }), filename)
  }
  if (productId) form.append('productId', productId)
  if (mediaType) form.append('mediaType', mediaType)
  if (altText) form.append('altText', altText)

  const headers = {}
  if (actor) {
    const token = getSessionCsrfToken('handle', config)
    headers.Cookie = `${names.access}=${actor}; ${names.refresh}=refresh; ${names.session}=handle; ${names.csrf}=${token}`
    if (csrf) headers['X-RF-CSRF'] = token
  }
  headers.Origin = origin

  const response = await fetch(api.base, {
    method: 'POST',
    headers,
    body: form,
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}

async function deleteRequest(api, { actor, csrf = true, productId, mediaId, secureUrl } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (actor) {
    const token = getSessionCsrfToken('handle', config)
    headers.Cookie = `${names.access}=${actor}; ${names.refresh}=refresh; ${names.session}=handle; ${names.csrf}=${token}`
    if (csrf) headers['X-RF-CSRF'] = token
  }
  headers.Origin = origin

  const response = await fetch(api.base, {
    method: 'DELETE',
    headers,
    body: JSON.stringify({ productId, mediaId, secureUrl }),
  })
  return { status: response.status, body: await response.json().catch(() => null) }
}

async function stagedRequest(api, path, { actor = 'manager', csrf = true, method = 'POST', body } = {}) {
  const headers = { 'Content-Type': 'application/json', Origin: origin }
  if (actor) {
    const token = getSessionCsrfToken('handle', config)
    headers.Cookie = `${names.access}=${actor}; ${names.refresh}=refresh; ${names.session}=handle; ${names.csrf}=${token}`
    if (csrf) headers['X-RF-CSRF'] = token
  }
  const response = await fetch(`${api.base}${path}`, { method, headers, body: JSON.stringify(body) })
  return { status: response.status, body: await response.json() }
}

test('new-product uploads use the protected media API and return permanent Cloudinary URLs', async () => {
  const api = await start()
  for (const mediaType of ['gallery', 'card', 'cardHover']) {
    const response = await uploadRequest(api, { actor: 'manager', mediaType, buffer: validPngBuffer })
    assert.equal(response.status, 201)
    assert.match(response.body.data.secureUrl, /^https:\/\/res\.cloudinary\.com\//)
    assert.equal(response.body.data.productId, null)
    assert.equal(typeof response.body.data.uploadToken, 'string')
    assert.equal(api.db.product_media.length, 1)
  }
  assert.equal((await uploadRequest(api, { mediaType: 'gallery' })).status, 401)
  assert.equal((await uploadRequest(api, { actor: 'reader', mediaType: 'gallery' })).status, 403)
  assert.equal((await uploadRequest(api, { actor: 'manager', csrf: false, mediaType: 'gallery' })).body.error.code, 'CSRF_INVALID')
})

test('tester and pack media require staged upload and revisioned catalog save', async () => {
  for (const kind of ['tester', 'tester_pack']) {
    const api = await start()
    api.db.products[0].commerce_kind = kind
    const count = api.uploadedPublicIds.length
    const upload = await uploadRequest(api, { actor: 'manager', productId: api.productId, mediaType: 'gallery' })
    assert.equal(upload.status, 409)
    assert.equal(upload.body.error.code, 'STAGED_MEDIA_REQUIRED')
    assert.equal(api.uploadedPublicIds.length, count)
    const removal = await deleteRequest(api, { actor: 'manager', productId: api.productId, secureUrl: api.db.products[0].main_image_url })
    assert.equal(removal.status, 409)
    assert.equal(removal.body.error.code, 'STAGED_MEDIA_REQUIRED')
    assert.equal(api.destroyedPublicIds.length, 0)
    assert.equal((await uploadRequest(api, { actor: 'manager', mediaType: 'gallery' })).status, 201)
  }
})

test('staged deletion preserves assets referenced by another product', async () => {
  const api = await start()
  const upload = await uploadRequest(api, { actor: 'manager', mediaType: 'gallery' })
  const { secureUrl, uploadToken } = upload.body.data
  api.db.products.push({ ...api.db.products[0], id: randomUUID(), main_image_url: secureUrl, gallery_urls: [] })
  const removal = await stagedRequest(api, '/staged', { method: 'DELETE', body: { uploadToken } })
  assert.equal(removal.status, 409)
  assert.equal(api.destroyedPublicIds.length, 0)
})

test('failed main claim restores the prior primary and a retry claims the new main', async () => {
  const api = await start()
  const upload = await uploadRequest(api, { actor: 'manager', mediaType: 'main' })
  const { secureUrl, uploadToken, publicId } = upload.body.data
  api.db.products[0].main_image_url = secureUrl
  api.db.failClaimInsert = true
  assert.equal((await stagedRequest(api, '/staged/claim', { body: { productId: api.productId, uploadToken } })).status, 500)
  assert.equal(api.db.product_media.filter(row => row.is_primary).length, 1)
  assert.equal(api.db.product_media.some(row => row.cloudinary_public_id === publicId), false)
  assert.equal((await stagedRequest(api, '/staged/claim', { body: { productId: api.productId, uploadToken } })).status, 200)
  assert.equal(api.db.product_media.filter(row => row.is_primary).length, 1)
  assert.equal(api.db.product_media.find(row => row.is_primary).cloudinary_public_id, publicId)
})

test('staged media attaches only to a product that references it and can then be detached without provider deletion', async () => {
  const api = await start()
  const upload = await uploadRequest(api, { actor: 'manager', mediaType: 'gallery' })
  const { secureUrl, publicId, uploadToken } = upload.body.data
  const notReferenced = await stagedRequest(api, '/staged/claim', {
    body: { productId: api.productId, uploadToken },
  })
  assert.equal(notReferenced.status, 400)
  api.db.products[0].gallery_urls = [secureUrl]
  const mainBefore = api.db.products[0].main_image_url
  const uploadsBeforeClaim = api.uploadedPublicIds.length
  const claimed = await stagedRequest(api, '/staged/claim', {
    body: { productId: api.productId, uploadToken },
  })
  assert.equal(claimed.status, 200)
  const media = api.db.product_media.find((row) => row.cloudinary_public_id === publicId)
  assert.equal(media.is_primary, false)
  assert.equal(media.display_order, 0)
  assert.equal((await stagedRequest(api, '/staged/claim', { body: { productId: api.productId, uploadToken } })).status, 200)
  assert.equal(api.db.product_media.filter((row) => row.cloudinary_public_id === publicId).length, 1)
  assert.deepEqual(api.db.products[0].gallery_urls, [secureUrl])
  assert.equal(api.db.products[0].main_image_url, mainBefore)
  assert.equal(api.uploadedPublicIds.length, uploadsBeforeClaim)
  assert.equal((await stagedRequest(api, '/staged', { method: 'DELETE', body: { uploadToken } })).status, 409)
  const removed = await deleteRequest(api, { actor: 'manager', productId: api.productId, secureUrl })
  assert.equal(removed.status, 200)
  assert.equal(api.destroyedPublicIds.includes(publicId), false)
})

test('media service has no products.image_url or products.gallery column references', () => {
  const source = readFileSync(new URL('../services/productMediaAdminService.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /\bproduct\.(?:image_url|gallery)\b/)
  assert.doesNotMatch(source, /\.select\([^)]*\b(?:image_url|gallery)\b/)
  assert.doesNotMatch(source, /\.update\(\{\s*(?:image_url|gallery)\s*:/)
})

for (const [mediaType, column] of [
  ['main', 'main_image_url'],
  ['card', 'card_image_url'],
  ['cardHover', 'card_hover_image_url'],
]) {
  test(`existing product claims staged ${mediaType} using ${column} and retries without duplication`, async () => {
    const api = await start()
    if (mediaType === 'main') api.db.product_media.length = 0
    const upload = await uploadRequest(api, { actor: 'manager', mediaType })
    assert.equal(upload.status, 201)
    const { secureUrl, publicId, uploadToken } = upload.body.data
    api.db.products[0][column] = secureUrl
    const productBefore = structuredClone(api.db.products[0])
    const uploadsBeforeClaim = api.uploadedPublicIds.length

    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await stagedRequest(api, '/staged/claim', {
        body: { productId: api.productId, uploadToken },
      })
      assert.equal(response.status, 200)
      assert.equal(response.body.data.productId, api.productId)
    }

    const claimed = api.db.product_media.filter((row) => row.cloudinary_public_id === publicId)
    assert.equal(claimed.length, 1)
    assert.equal(claimed[0].product_id, api.productId)
    assert.equal(claimed[0].is_primary, mediaType === 'main')
    assert.deepEqual(api.db.products[0], productBefore)
    assert.equal(api.uploadedPublicIds.length, uploadsBeforeClaim)
  })
}

test('claim preserves gallery order and does not create duplicate product_media rows on retry', async () => {
  const api = await start()
  const first = await uploadRequest(api, { actor: 'manager', mediaType: 'gallery' })
  const second = await uploadRequest(api, { actor: 'manager', mediaType: 'gallery' })
  const staged = [first.body.data, second.body.data]
  api.db.products[0].gallery_urls = staged.map(({ secureUrl }) => secureUrl)
  const productBefore = structuredClone(api.db.products[0])

  for (const { uploadToken } of [staged[1], staged[0], staged[1]]) {
    const response = await stagedRequest(api, '/staged/claim', {
      body: { productId: api.productId, uploadToken },
    })
    assert.equal(response.status, 200)
  }

  assert.deepEqual(api.db.products[0], productBefore)
  assert.deepEqual(staged.map(({ publicId }) => api.db.product_media.find((row) => row.cloudinary_public_id === publicId).display_order), [0, 1])
  assert.equal(api.db.product_media.length, 3)
  assert.equal(api.uploadedPublicIds.length, 2)
})

test('gallery upload selected as the product main image claims one primary media row', async () => {
  const api = await start()
  api.db.product_media.length = 0
  const upload = await uploadRequest(api, { actor: 'manager', mediaType: 'gallery' })
  const { secureUrl, publicId, uploadToken } = upload.body.data
  api.db.products[0].main_image_url = secureUrl
  api.db.products[0].gallery_urls = [secureUrl]

  const response = await stagedRequest(api, '/staged/claim', {
    body: { productId: api.productId, uploadToken },
  })
  assert.equal(response.status, 200)
  assert.equal(api.db.product_media.find((row) => row.cloudinary_public_id === publicId).is_primary, true)
  assert.equal(api.db.product_media.length, 1)
})

test('staged main replacement preserves the old asset and claims one current primary', async () => {
  const api = await start()
  const old = api.db.product_media[0]
  const upload = await uploadRequest(api, { actor: 'manager', mediaType: 'main' })
  const { secureUrl, publicId, uploadToken } = upload.body.data
  api.db.products[0].main_image_url = secureUrl
  const response = await stagedRequest(api, '/staged/claim', { body: { productId: api.productId, uploadToken } })
  assert.equal(response.status, 200)
  assert.equal(old.is_primary, false)
  assert.equal(api.db.product_media.find(row => row.cloudinary_public_id === publicId).is_primary, true)
  assert.equal(api.db.product_media.filter(row => row.is_primary).length, 1)
  assert.equal(api.destroyedPublicIds.length, 0)
  assert.equal((await stagedRequest(api, '/staged/claim', { body: { productId: api.productId, uploadToken } })).status, 200)
})

test('staged deletion refuses assets referenced by saved main or gallery URLs before claim', async () => {
  const api = await start()
  for (const mediaType of ['main', 'gallery']) {
    const upload = await uploadRequest(api, { actor: 'manager', mediaType })
    const { secureUrl, publicId, uploadToken } = upload.body.data
    if (mediaType === 'main') api.db.products[0].main_image_url = secureUrl
    else api.db.products[0].gallery_urls = [secureUrl]
    const denied = await stagedRequest(api, '/staged', { method: 'DELETE', body: { uploadToken } })
    assert.equal(denied.status, 409)
    assert.equal(denied.body.error.code, 'MEDIA_ALREADY_REFERENCED')
    assert.equal(api.destroyedPublicIds.includes(publicId), false)
  }
})

test('claim succeeds when another request inserted the same media before the claim insert completed', async () => {
  const api = await start()
  const upload = await uploadRequest(api, { actor: 'manager', mediaType: 'gallery' })
  const { secureUrl, publicId, uploadToken } = upload.body.data
  api.db.products[0].gallery_urls = [secureUrl]
  api.db.simulateClaimConflict = true

  const response = await stagedRequest(api, '/staged/claim', {
    body: { productId: api.productId, uploadToken },
  })
  assert.equal(response.status, 200)
  assert.equal(api.db.product_media.filter((row) => row.cloudinary_public_id === publicId).length, 1)
})

test('staged media deletion requires its original administrator token', async () => {
  const api = await start()
  const upload = await uploadRequest(api, { actor: 'manager', mediaType: 'card' })
  const { publicId, uploadToken } = upload.body.data
  assert.equal((await stagedRequest(api, '/staged', { method: 'DELETE', actor: 'owner', body: { uploadToken } })).status, 403)
  assert.equal((await stagedRequest(api, '/staged', { method: 'DELETE', csrf: false, body: { uploadToken } })).body.error.code, 'CSRF_INVALID')
  assert.equal((await stagedRequest(api, '/staged', { method: 'DELETE', body: { uploadToken: `${uploadToken}x` } })).status, 403)
  assert.equal((await stagedRequest(api, '/staged', { method: 'DELETE', body: { uploadToken } })).status, 200)
  assert.equal(api.destroyedPublicIds.includes(publicId), false)
})

test('unauthenticated upload is denied (401)', async () => {
  const api = await start()
  const res = await uploadRequest(api, { productId: api.productId })
  assert.equal(res.status, 401)
})

test('missing permission is denied (403)', async () => {
  const api = await start()
  const res = await uploadRequest(api, { actor: 'reader', productId: api.productId })
  assert.equal(res.status, 403)
})

test('customer actor is denied (403)', async () => {
  const api = await start()
  const res = await uploadRequest(api, { actor: 'customer', productId: api.productId })
  assert.equal(res.status, 403)
})

test('missing or invalid CSRF is denied', async () => {
  const api = await start()
  const res = await uploadRequest(api, { actor: 'manager', productId: api.productId, csrf: false })
  assert.equal(res.body?.error?.code, 'CSRF_INVALID')
})

test('valid PNG, JPEG, and WebP uploads succeed', async () => {
  const api = await start()

  const pngRes = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'gallery',
    buffer: validPngBuffer,
    filename: 'image.png',
    mimetype: 'image/png',
  })
  assert.equal(pngRes.status, 201)
  assert.equal(pngRes.body.data.format, 'webp')
  assert(pngRes.body.data.secureUrl.startsWith('https://res.cloudinary.com/'))

  const jpegRes = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'gallery',
    buffer: validJpegBuffer,
    filename: 'image.jpg',
    mimetype: 'image/jpeg',
  })
  assert.equal(jpegRes.status, 201)

  const webpRes = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'gallery',
    buffer: validWebpBuffer,
    filename: 'image.webp',
    mimetype: 'image/webp',
  })
  assert.equal(webpRes.status, 201)
})

test('fake MIME / invalid image bytes is rejected (415)', async () => {
  const api = await start()
  const fakeBuffer = Buffer.from('This is a text file posing as an image')
  const res = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    buffer: fakeBuffer,
    filename: 'fake.png',
    mimetype: 'image/png',
  })
  assert.equal(res.status, 415)
  assert.equal(res.body.error.code, 'INVALID_IMAGE_BYTES')
})

test('oversized file is rejected (413)', async () => {
  const api = await start()
  const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 10)
  const res = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    buffer: oversizedBuffer,
    filename: 'huge.png',
    mimetype: 'image/png',
  })
  assert.equal(res.status, 413)
})

test('unsupported format (.gif / .svg / .txt) is rejected (415)', async () => {
  const api = await start()
  const res = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    buffer: Buffer.from('GIF89a'),
    filename: 'anim.gif',
    mimetype: 'image/gif',
  })
  assert.equal(res.status, 415)
  assert.equal(res.body.error.code, 'UNSUPPORTED_MEDIA_TYPE')
})

test('Cloudinary failure is safely handled (500)', async () => {
  const api = await start({ cloudinaryFails: true })
  const res = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    buffer: validPngBuffer,
  })
  assert.equal(res.status, 500)
  assert.equal(res.body.error.code, 'CLOUDINARY_UPLOAD_FAILED')
})

test('successful main image upload updates product and records replacement of superseded asset', async () => {
  const api = await start()
  const oldPublicId = `royal-fusion/products/${api.productId}/main-old`

  const res = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'main',
    buffer: validWebpBuffer,
    filename: 'new-main.webp',
    mimetype: 'image/webp',
  })
  assert.equal(res.status, 201)

  const prod = api.db.products.find((p) => p.id === api.productId)
  assert.equal(prod.main_image_url, res.body.data.secureUrl)

  // Preserve superseded assets: a delayed campaign attachment cannot be excluded.
  assert.equal(api.destroyedPublicIds.includes(oldPublicId), false)

  // Audit log recorded product_media.replace
  const audit = api.db.audits.find((a) => a.action === 'product_media.replace')
  assert(audit)
  assert.equal(audit.resource_id, api.productId)
})

test('deleting the current main image is rejected before removing its media relationship', async () => {
  const api = await start()
  const mainBefore = api.db.products[0].main_image_url
  const mediaBefore = structuredClone(api.db.product_media)
  const result = await deleteRequest(api, { actor: 'manager', productId: api.productId, secureUrl: mainBefore })

  assert.equal(result.status, 409)
  assert.equal(result.body.error.code, 'MAIN_IMAGE_REQUIRED')
  assert.equal(api.db.products[0].main_image_url, mainBefore)
  assert.deepEqual(api.db.product_media, mediaBefore)
  assert.equal(api.destroyedPublicIds.length, 0)
})

test('cardImage and cardHoverImage upload and persist to products table and product_media', async () => {
  const api = await start()

  const cardRes = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'card',
    buffer: validPngBuffer,
    filename: 'card-bottle.png',
    mimetype: 'image/png',
  })
  assert.equal(cardRes.status, 201)

  const hoverRes = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'cardHover',
    buffer: validJpegBuffer,
    filename: 'card-hover.jpg',
    mimetype: 'image/jpeg',
  })
  assert.equal(hoverRes.status, 201)

  const prod = api.db.products.find((p) => p.id === api.productId)
  assert.equal(prod.card_image_url, cardRes.body.data.secureUrl)
  assert.equal(prod.card_hover_image_url, hoverRes.body.data.secureUrl)

  const cardMediaRow = api.db.product_media.find((m) => m.secure_url === cardRes.body.data.secureUrl)
  assert(cardMediaRow)
  assert.equal(cardMediaRow.is_primary, false)
})

test('gallery add and remove maintains deterministic list and defers Cloudinary cleanup', async () => {
  const api = await start()

  // Add 1
  const g1 = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'gallery',
    buffer: validPngBuffer,
    filename: 'g1.png',
    mimetype: 'image/png',
  })
  assert.equal(g1.status, 201)

  // Add 2
  const g2 = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'gallery',
    buffer: validPngBuffer,
    filename: 'g2.png',
    mimetype: 'image/png',
  })
  assert.equal(g2.status, 201)

  let prod = api.db.products.find((p) => p.id === api.productId)
  assert.equal(prod.gallery_urls.length, 2)
  assert.equal(prod.gallery_urls[0], g1.body.data.secureUrl)
  assert.equal(prod.gallery_urls[1], g2.body.data.secureUrl)

  // Remove g1
  const delRes = await deleteRequest(api, {
    actor: 'manager',
    productId: api.productId,
    secureUrl: g1.body.data.secureUrl,
  })
  assert.equal(delRes.status, 200)

  prod = api.db.products.find((p) => p.id === api.productId)
  assert.equal(prod.gallery_urls.length, 1)
  assert.equal(prod.gallery_urls[0], g2.body.data.secureUrl)

  // Detach the product reference while preserving the provider asset for reconciliation.
  assert.equal(api.destroyedPublicIds.includes(g1.body.data.publicId), false)

  // Audit log recorded product_media.delete
  const delAudit = api.db.audits.find((a) => a.action === 'product_media.delete')
  assert(delAudit)
})

test('unauthorized or arbitrary asset deletion outside product is prevented', async () => {
  const api = await start()
  // Non-manager cannot delete
  const forbiddenRes = await deleteRequest(api, {
    actor: 'reader',
    productId: api.productId,
    secureUrl: 'https://example.com/something',
  })
  assert.equal(forbiddenRes.status, 403)

  // Cannot delete with invalid/missing product ID
  const invalidRes = await deleteRequest(api, {
    actor: 'manager',
    productId: 'not-a-uuid',
    secureUrl: 'https://example.com/something',
  })
  assert.equal(invalidRes.status, 400)
})

test('unconfigured Cloudinary fails clearly with 503 CLOUDINARY_NOT_CONFIGURED', async () => {
  const unconfiguredService = new CloudinaryService({ cloudName: '', apiKey: '', apiSecret: '' })
  assert.equal(unconfiguredService.isConfigured(), false)
  await assert.rejects(
    () => unconfiguredService.uploadImageBuffer(validPngBuffer, { productId: randomUUID(), mediaType: 'main' }),
    { code: 'CLOUDINARY_NOT_CONFIGURED', status: 503 }
  )
})

test('invalid mediaType is rejected with 400', async () => {
  const api = await start()
  const res = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'invalid_type',
    buffer: validPngBuffer,
  })
  assert.equal(res.status, 400)
  assert.equal(res.body.error.code, 'INVALID_MEDIA_TYPE')
})

test('storefront-compatible persisted URLs are returned and stored', async () => {
  const api = await start()
  const res = await uploadRequest(api, {
    actor: 'manager',
    productId: api.productId,
    mediaType: 'card',
    buffer: validPngBuffer,
    filename: 'card.png',
  })
  assert.equal(res.status, 201)
  assert(res.body.data.secureUrl.startsWith('https://'))
  const prod = api.db.products.find((p) => p.id === api.productId)
  assert.equal(prod.card_image_url, res.body.data.secureUrl)
})
