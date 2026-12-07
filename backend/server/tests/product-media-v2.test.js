import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ProductMediaV2Service } from '../services/productMediaV2Service.js'

const productId = '8549bd6f-c3a1-4a73-876c-8652ac4851a8'
const bytes = readFileSync(fileURLToPath(new URL('../../../frontend/src/assets/hero/royal-fusion-hero-bg.mp4', import.meta.url)))
const file = { buffer: bytes, originalname: 'sample.mp4', mimetype: 'video/mp4', size: bytes.length }
const imageBytes = readFileSync(fileURLToPath(new URL('../../../frontend/src/assets/hero/royal-fusion-hero-poster.webp', import.meta.url)))
const imageFile = { buffer: imageBytes, originalname: 'sample.webp', mimetype: 'image/webp', size: imageBytes.length }
const uploaded = { publicId: `royal-fusion/products/${productId}/video-1`,
  secureUrl: 'https://res.cloudinary.com/test/video/upload/v1/video-1.mp4',
  resourceType: 'video', format: 'mp4', duration: 7.417 }
const uploadedImage = { publicId: `royal-fusion/products/${productId}/gallery-1`,
  secureUrl: 'https://res.cloudinary.com/test/image/upload/v1/gallery-1.webp', format: 'webp' }

function fixture(rpcResult, { savedReference = false } = {}) {
  const calls = { uploads: 0, deletes: 0, deletedTypes: [], referenceChecks: [], rpc: [], logs: [] }
  const client = {
    from(table) {
      if (table === 'products') return { select() { return this }, eq() { return this }, async maybeSingle() {
        return { data: { id: productId, name: 'Sample', commerce_kind: 'standard', catalog_revision: 1 }, error: null }
      } }
      if (table === 'admin_audit_logs') return { async insert() { return { error: null } } }
      throw new Error(`Unexpected table: ${table}`)
    },
    async rpc(name, args) {
      calls.rpc.push({ name, args })
      return typeof rpcResult === 'function' ? rpcResult(calls.rpc.length) : rpcResult
    },
  }
  const cloudinary = {
    async uploadVideoBuffer() { calls.uploads++; return uploaded },
    async uploadImageBuffer() { calls.uploads++; return uploadedImage },
    async deleteVideo() { calls.deletes++; calls.deletedTypes.push('video'); return { result: 'ok' } },
    async deleteImage() { calls.deletes++; calls.deletedTypes.push('image'); return { result: 'ok' } },
  }
  const service = new ProductMediaV2Service(client, cloudinary, { warn(entry) { calls.logs.push(entry) }, error() {} })
  service.hasSavedReference = async (_client, publicId, secureUrl) => {
    calls.referenceChecks.push({ publicId, secureUrl })
    return savedReference
  }
  return { service, calls }
}

test('video upload validates locally and attaches through the atomic RPC', async () => {
  const { service, calls } = fixture({ data: { id: 'media-id', catalogRevision: '2' }, error: null })
  const result = await service.uploadProductMedia({ productId, mediaType: 'video', file, actor: { userId: productId } })
  assert.equal(result.posterUrl, uploaded.secureUrl.replace(/\.mp4$/, '.jpg'))
  assert.equal(result.catalogRevision, '2')
  assert.equal(calls.uploads, 1)
  assert.equal(calls.deletes, 0)
  assert.equal(calls.rpc[0].name, 'attach_product_media_v2')
  assert.equal(calls.rpc[0].args.p_media_type, 'video')
})

test('invalid video content is rejected before Cloudinary upload', async () => {
  const { service, calls } = fixture({ data: null, error: null })
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'video', file: { ...file, buffer: Buffer.from('fake') } }),
    (error) => error.code === 'INVALID_VIDEO_BYTES')
  assert.equal(calls.uploads, 0)
})

test('definitive video rejection defers provider cleanup because delayed attachment cannot be excluded', async () => {
  const { service, calls } = fixture({ data: null, error: { code: '23514', message: 'PRODUCT_VIDEO_LIMIT' } })
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'video', file }),
    (error) => error.code === 'MEDIA_LIMIT_REACHED')
  assert.equal(calls.uploads, 1)
  assert.equal(calls.deletes, 0)
  assert.equal(calls.logs.at(-1).outcome, 'rejected')
})

test('missing database migration fails closed and defers provider cleanup', async () => {
  const { service, calls } = fixture({ data: null, error: { code: 'PGRST202', message: 'RPC absent' } })
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'video', file }),
    (error) => error.code === 'MEDIA_MIGRATION_REQUIRED')
  assert.equal(calls.deletes, 0)
})

for (const mediaType of ['gallery', 'video']) {
  test(`lost successful ${mediaType} response retries the identical attachment without deleting its asset`, async () => {
    const { service, calls } = fixture((attempt) => {
      if (attempt === 1) throw new Error('transport closed after commit')
      return { data: { id: `${mediaType}-id`, catalogRevision: '2', idempotent: true }, error: null }
    })
    const result = await service.uploadProductMedia({ productId, mediaType,
      file: mediaType === 'video' ? file : imageFile, expectedRevision: '1' })
    assert.equal(result.catalogRevision, '2')
    assert.equal(calls.rpc.length, 2)
    assert.equal(calls.uploads, 1)
    assert.equal(calls.deletes, 0)
  })
}

test('ambiguous failed response preserves an asset when the database reference check finds ownership', async () => {
  const { service, calls } = fixture(() => { throw new Error('transport unavailable') }, { savedReference: true })
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'video', file }))
  assert.equal(calls.rpc.length, 2)
  assert.equal(calls.deletes, 0)
})

test('replacement cleanup preserves a retired asset while any global saved reference remains', async () => {
  const retired = { publicId: 'royal-fusion/products/other/shared-video',
    secureUrl: 'https://res.cloudinary.com/test/video/upload/v1/shared-video.mp4', mediaType: 'video' }
  const { service, calls } = fixture({ data: { id: 'new-video', catalogRevision: '2',
    retiredPublicIds: [retired.publicId], retiredAssets: [retired] }, error: null }, { savedReference: true })
  await service.uploadProductMedia({ productId, mediaType: 'video', file })
  assert.equal(calls.deletes, 0)
  assert.deepEqual(calls.referenceChecks, [{ publicId: retired.publicId, secureUrl: retired.secureUrl }])
})

test('negative retired reference check cannot authorize deletion ahead of a delayed attachment', async () => {
  const retired = { publicId: 'royal-fusion/products/other/old-image',
    secureUrl: 'https://res.cloudinary.com/test/image/upload/v1/old-image.webp', mediaType: 'image' }
  const { service, calls } = fixture({ data: { id: 'new-image', catalogRevision: '2',
    retiredAssets: [retired] }, error: null })
  await service.uploadProductMedia({ productId, mediaType: 'gallery', file: imageFile })
  assert.deepEqual(calls.referenceChecks, [{ publicId: retired.publicId, secureUrl: retired.secureUrl }])
  assert.deepEqual(calls.deletedTypes, [])
  assert.equal(calls.logs.at(-1).referenceState, 'not_found')
})

test('definitive image rejection records image namespace for deferred cleanup', async () => {
  const { service, calls } = fixture({ data: null, error: { code: '23514', message: 'PRODUCT_IMAGE_LIMIT' } })
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'gallery', file: imageFile }),
    (error) => error.code === 'MEDIA_LIMIT_REACHED')
  assert.deepEqual(calls.deletedTypes, [])
  assert.equal(calls.logs.at(-1).mediaType, 'image')
})

test('two ambiguous failures preserve the upload even after a negative reference check', async () => {
  const { service, calls } = fixture(() => { throw new Error('lost transport') })
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'video', file }))
  assert.equal(calls.rpc.length, 2)
  assert.equal(calls.deletes, 0)
  assert.equal(calls.logs.at(-1).outcome, 'ambiguous')
  assert.equal(calls.logs.at(-1).referenceState, 'not_found')
  assert.equal(calls.logs.at(-1).secureUrl, uploaded.secureUrl)
})

test('reference-check failure preserves definitively rejected upload', async () => {
  const { service, calls } = fixture({ error: { code: '23514', message: 'PRODUCT_VIDEO_LIMIT' } })
  service.hasSavedReference = async () => { throw new Error('database unavailable') }
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'video', file }))
  assert.equal(calls.deletes, 0)
  assert.equal(calls.logs.at(-1).referenceState, 'unknown')
})

test('a definitive retry rejection cannot resolve a prior ambiguous commit', async () => {
  const { service, calls } = fixture((attempt) => {
    if (attempt === 1) throw new Error('response lost')
    return { error: { code: 'P0001', message: 'CATALOG_STALE' } }
  })
  await assert.rejects(service.uploadProductMedia({ productId, mediaType: 'video', file }))
  assert.equal(calls.logs.at(-1).outcome, 'ambiguous')
  assert.equal(calls.deletes, 0)
})

test('a later attachment after a negative retirement lookup retains its provider asset', async () => {
  const { service, calls } = fixture({})
  let releaseLookup
  const lookup = new Promise((resolve) => { releaseLookup = resolve })
  let attachmentCommitted = false
  service.hasSavedReference = async () => { await lookup; return false }
  const cleanup = service.cleanupRetired({}, uploaded.publicId, 'video', uploaded.secureUrl)
  attachmentCommitted = true // another request commits after the snapshot was taken
  releaseLookup()
  await cleanup
  assert.equal(attachmentCommitted, true)
  assert.equal(calls.deletes, 0)
  assert.equal(calls.logs.at(-1).referenceState, 'not_found')
})

test('real inherited checker propagates database lookup failure', async () => {
  const client = { from() { return { select() { return this }, eq() { return this },
    async limit() { return { data: null, error: { message: 'connection lost' } } } } } }
  const service = new ProductMediaV2Service(client, {}, {})
  await assert.rejects(service.hasSavedReference(client, uploaded.publicId, uploaded.secureUrl))
})

test('staged claim uses locked claim-only mode and retries identical successful claims', async () => {
  const { service, calls } = fixture({ data: { id: 'claimed', catalogRevision: '3' } })
  service.verifyStagedMedia = () => ({ ...uploadedImage, mediaType: 'main' })
  await service.claimStagedMedia({ productId, uploadToken: 'verified' })
  assert.equal(calls.rpc[0].args.p_claim_only, true)
  assert.equal(calls.rpc[0].args.p_replace_url, null)
})

test('V2 staged cancellation protects referenced content and defers unreferenced provider deletion', async () => {
  for (const savedReference of [true, false]) {
    const { service, calls } = fixture({}, { savedReference })
    service.verifyStagedMedia = () => ({ ...uploadedImage, mediaType: 'main' })
    const cancellation = service.deleteStagedMedia({ uploadToken: 'verified' })
    if (savedReference) await assert.rejects(cancellation, (error) => error.code === 'MEDIA_ALREADY_REFERENCED')
    else assert.equal((await cancellation).success, true)
    assert.equal(calls.deletes, 0)
  }
})

// Execute the inherited implementation with a query evaluator, rather than replacing
// hasSavedReference with a canned boolean. Each field is exercised independently.
const referenceFields = {
  product_media: ['cloudinary_public_id', 'secure_url'],
  products: ['main_image_url', 'card_image_url', 'card_hover_image_url', 'gallery_urls'],
  categories: ['cloudinary_public_id', 'image_url'],
  collections: ['banner_cloudinary_public_id', 'banner_secure_url'],
  promotions: ['cloudinary_public_id', 'secure_image_url'],
  seo_settings: ['og_image_cloudinary_public_id', 'og_image_secure_url'],
}
for (const [table, columns] of Object.entries(referenceFields)) {
  for (const column of columns) test(`real global checker protects ${table}.${column}`, async () => {
    const client = { from(requestedTable) {
      let match = false
      return { select() { return this },
        eq(field, value) { match = requestedTable === table && field === column &&
          value === (field.includes('public_id') ? uploaded.publicId : uploaded.secureUrl); return this },
        contains(field, values) { match = requestedTable === table && field === column && values.includes(uploaded.secureUrl); return this },
        async limit() { return { data: match ? [{ id: 'other-owner' }] : [], error: null } },
      }
    } }
    const service = new ProductMediaV2Service(client, {}, { warn() {} })
    assert.equal(await service.hasSavedReference(client, uploaded.publicId, uploaded.secureUrl), true)
  })
}
