import assert from 'node:assert/strict'
import test from 'node:test'
import pg from 'pg'
import {mediaMigrationFixture} from './support/mediaMigrationDatabase.js'

const owned = Boolean(process.env.RF_RELEASE005_NATIVE_CONFIG)
const enabled = owned || process.env.RF_MEDIA_DISPOSABLE === '1'
const port = Number(process.env.RF_MEDIA_TEST_PORT)
const database = process.env.RF_MEDIA_TEST_DATABASE ?? ''
const url = (name) => `https://res.cloudinary.com/test/image/upload/${name}.webp`
const videoUrl = (name) => `https://res.cloudinary.com/test/video/upload/${name}.mp4`
const publicId = (name) => `royal-fusion/products/disposable/${name}`

test('atomic media migration enforces counts, concurrency, ownership and replacement', { skip: !enabled }, async (t) => {
  const target = owned ? await mediaMigrationFixture(t) : {port,database}
  assert.ok(Number.isInteger(target.port) && target.port > 1024, 'A disposable PostgreSQL port is required.')
  assert.match(target.database, /^rf_media_disposable_[a-z0-9_]+$/, 'Refusing any database not explicitly named disposable.')
  const pool = new pg.Pool({ host: '127.0.0.1', port:target.port, user: 'rf_test', database:target.database, max: 4 })
  const client = await pool.connect()
  try {
    await client.query("select set_config('request.jwt.claim.role','service_role',false)")
    const standard = (await client.query('insert into products(main_image_url) values($1) returning id', [url('main')])).rows[0].id
    const tester = (await client.query("insert into products(commerce_kind,main_image_url) values('tester',$1) returning id", [url('tester')])).rows[0].id
    assert.equal((await client.query('show transaction_isolation')).rows[0].transaction_isolation, 'read committed')
    for (const [slot, column] of [['main', 'main_image_url'], ['gallery', 'gallery_urls'],
      ['card', 'card_image_url'], ['cardHover', 'card_hover_image_url']]) {
      const oldUrl = url(`staged-old-${slot}`)
      const newerUrl = url(`staged-new-${slot}`)
      const stagedProduct = (await client.query('insert into products(main_image_url) values($1) returning id', [oldUrl])).rows[0].id
      if (slot !== 'main') await client.query(`update products set ${column}=$1 where id=$2`,
        [slot === 'gallery' ? [oldUrl] : oldUrl, stagedProduct])
      const worker = await pool.connect()
      try {
        await worker.query("select set_config('request.jwt.claim.role','service_role',false)")
        const pid = (await worker.query('select pg_backend_pid() as pid')).rows[0].pid
        await client.query('begin')
        await client.query(`update products set ${column}=$1 where id=$2`,
          [slot === 'gallery' ? [newerUrl] : newerUrl, stagedProduct])
        const pending = worker.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
          [stagedProduct, publicId(`staged-${slot}`), oldUrl, 'image', slot, '', null, null, null, null, true])
          .then(() => null, (error) => error)
        let blocked = false
        for (let attempt = 0; attempt < 200; attempt++) {
          blocked = (await client.query("select wait_event_type='Lock' as blocked from pg_stat_activity where pid=$1", [pid])).rows[0]?.blocked
          if (blocked) break
          await new Promise((resolve) => setTimeout(resolve, 5))
        }
        assert.equal(blocked, true, 'Claim must wait behind the newer save lock')
        await client.query('commit')
        assert.match((await pending)?.message ?? '', /CATALOG_STALE/)
        const saved = (await client.query(`select ${column} as value from products where id=$1`, [stagedProduct])).rows[0].value
        assert.deepEqual(saved, slot === 'gallery' ? [newerUrl] : newerUrl)
        assert.equal((await client.query('select count(*)::int as count from product_media where product_id=$1', [stagedProduct])).rows[0].count, 0)
        const args = [stagedProduct, publicId(`current-${slot}`), newerUrl, 'image', slot, '', null, null, null, null, true]
        const claim = (await worker.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as result', args)).rows[0].result
        const retry = (await worker.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) as result', args)).rows[0].result
        assert.equal(retry.idempotent, true)
        assert.equal(retry.catalogRevision, claim.catalogRevision)
        assert.deepEqual(retry.retiredAssets, [])
      } finally {
        await client.query('rollback')
        worker.release()
      }
    }
    const attach = async (id, name, type = 'image', slot = 'gallery', replaceId = null, replaceUrl = null,
      expectedRevision = null, altText = '', displayOrder = null) => {
      const secureUrl = type === 'video' ? videoUrl(name) : url(name)
      const result = await client.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result',
        [id, publicId(name), secureUrl, type, slot, altText, displayOrder, replaceId, expectedRevision, replaceUrl])
      return result.rows[0].result
    }

    const imageRetryProduct = (await client.query('insert into products(main_image_url) values($1) returning id,catalog_revision', [url('retry-main')])).rows[0]
    const firstImage = await attach(imageRetryProduct.id, 'retry-image', 'image', 'gallery', null, null,
      String(imageRetryProduct.catalog_revision), 'Retry image', 4)
    const imageRevision = (await client.query('select catalog_revision from products where id=$1', [imageRetryProduct.id])).rows[0].catalog_revision
    const retriedImage = await attach(imageRetryProduct.id, 'retry-image', 'image', 'gallery', null, null,
      String(imageRetryProduct.catalog_revision), 'Retry image', 4)
    assert.equal(retriedImage.idempotent, true)
    assert.equal(retriedImage.id, firstImage.id)
    assert.equal(retriedImage.catalogRevision, String(imageRevision))
    assert.equal(retriedImage.displayOrder, 4)
    assert.equal((await client.query('select count(*)::integer as count from product_media where product_id=$1', [imageRetryProduct.id])).rows[0].count, 1)
    await assert.rejects(attach(imageRetryProduct.id, 'retry-image', 'image', 'gallery', null, null,
      String(imageRetryProduct.catalog_revision), 'Changed metadata', 4), /CATALOG_STALE/)
    const metadataChange = await attach(imageRetryProduct.id, 'retry-image', 'image', 'gallery', null, null,
      String(imageRevision), 'Changed metadata', 4)
    assert.equal(metadataChange.id, firstImage.id)
    assert.equal(Number(metadataChange.catalogRevision), Number(imageRevision) + 1)

    const videoRetryProduct = (await client.query('insert into products(main_image_url) values($1) returning id,catalog_revision', [url('video-retry-main')])).rows[0]
    const firstRetriedVideo = await attach(videoRetryProduct.id, 'retry-video', 'video', 'video', null, null,
      String(videoRetryProduct.catalog_revision), 'Retry video', 7)
    const videoRevision = (await client.query('select catalog_revision from products where id=$1', [videoRetryProduct.id])).rows[0].catalog_revision
    const retriedVideo = await attach(videoRetryProduct.id, 'retry-video', 'video', 'video', null, null,
      String(videoRetryProduct.catalog_revision), 'Retry video', 7)
    assert.equal(retriedVideo.idempotent, true)
    assert.equal(retriedVideo.id, firstRetriedVideo.id)
    assert.equal(retriedVideo.catalogRevision, String(videoRevision))
    assert.equal(retriedVideo.displayOrder, 7)
    assert.equal((await client.query("select count(*)::integer as count from product_media where product_id=$1 and media_type='video'", [videoRetryProduct.id])).rows[0].count, 1)

    const claimed = (await client.query('insert into products(main_image_url) values($1) returning id', [url('claim-old')])).rows[0].id
    const sharedClaim = (await client.query("insert into products(commerce_kind,main_image_url) values('tester_pack',$1) returning id", [url('claim-old')])).rows[0].id
    await client.query("insert into product_media(product_id,cloudinary_public_id,secure_url,media_type) values($1,$2,$3,'image')",
      [claimed, publicId('claim-old'), url('claim-old')])
    await client.query('update products set main_image_url=$1 where id=$2', [url('claim-new'), claimed])
    const claimResult = await attach(claimed, 'claim-new', 'image', 'main')
    assert.deepEqual(claimResult.retiredPublicIds, [])
    assert.equal((await client.query('select count(*)::integer as count from product_media where product_id=$1', [claimed])).rows[0].count, 2)
    assert.equal((await client.query('select main_image_url from products where id=$1', [sharedClaim])).rows[0].main_image_url, url('claim-old'))
    assert.equal((await client.query('select count(*)::integer as count from product_media where cloudinary_public_id=$1', [publicId('claim-old')])).rows[0].count, 1)
    for (let index = 1; index <= 8; index++) await attach(standard, `image-${index}`)
    assert.equal((await client.query('select cardinality(gallery_urls) as count from products where id=$1', [standard])).rows[0].count, 8)

    const concurrent = await Promise.allSettled(['image-9', 'image-10'].map(async (name) => {
      const worker = await pool.connect()
      try {
        await worker.query("select set_config('request.jwt.claim.role','service_role',false)")
        return (await worker.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result',
          [standard, publicId(name), url(name), 'image', 'gallery', '', null, null, null, null])).rows[0].result
      } finally { worker.release() }
    }))
    assert.equal(concurrent.filter((result) => result.status === 'fulfilled').length, 1)
    assert.equal(concurrent.filter((result) => result.status === 'rejected').length, 1)
    assert.equal((await client.query('select cardinality(gallery_urls) as count from products where id=$1', [standard])).rows[0].count, 9)
    await assert.rejects(client.query('update products set gallery_urls=array_append(gallery_urls,$1) where id=$2', [url('raw-bypass'), standard]), /PRODUCT_IMAGE_LIMIT/)
    await assert.rejects(client.query("insert into product_media(product_id,cloudinary_public_id,secure_url,media_type) values($1,$2,$3,'image')",
      [standard, publicId('unreferenced-image'), url('unreferenced-image')]), /MEDIA_NOT_REFERENCED/)
    const galleryReplacement = await attach(standard, 'gallery-replacement', 'image', 'gallery', null, url('image-1'))
    assert.equal(galleryReplacement.retiredPublicId, publicId('image-1'))
    assert.deepEqual(galleryReplacement.retiredAssets, [{
      publicId: publicId('image-1'), secureUrl: url('image-1'), mediaType: 'image',
    }])
    assert.equal((await client.query('select cardinality(gallery_urls) as count from products where id=$1', [standard])).rows[0].count, 9)
    await client.query('update products set main_image_url=$1 where id=$2', [url('image-2'), standard])
    await attach(standard, 'new-tenth-image')
    const sharedReplacement = await attach(standard, 'shared-replacement', 'image', 'gallery', null, url('image-2'))
    assert.equal(sharedReplacement.retiredPublicId, publicId('image-2'))
    const shared = (await client.query('select main_image_url,gallery_urls from products where id=$1', [standard])).rows[0]
    assert.equal(shared.main_image_url, url('shared-replacement'))
    assert.ok(shared.gallery_urls.includes(url('shared-replacement')))
    const mainReplacement = await attach(standard, 'main-replacement', 'image', 'main', null, url('shared-replacement'))
    assert.equal(mainReplacement.retiredPublicId, publicId('shared-replacement'))
    const main = (await client.query('select main_image_url,gallery_urls from products where id=$1', [standard])).rows[0]
    assert.equal(main.main_image_url, url('main-replacement'))
    assert.ok(main.gallery_urls.includes(url('main-replacement')))

    const firstVideo = await attach(standard, 'video-1', 'video', 'video')
    await attach(standard, 'video-2', 'video', 'video')
    await assert.rejects(attach(standard, 'video-3', 'video', 'video'), /PRODUCT_VIDEO_LIMIT/)
    await assert.rejects(client.query("insert into product_media(product_id,cloudinary_public_id,secure_url,media_type) values($1,$2,$3,'video')",
      [standard, publicId('raw-video'), videoUrl('raw-video')]), /PRODUCT_VIDEO_LIMIT/)
    const secondVideo = (await client.query("select id from product_media where product_id=$1 and cloudinary_public_id=$2", [standard, publicId('video-2')])).rows[0]
    await client.query('select reorder_product_videos_v2($1,$2)', [standard, [secondVideo.id, firstVideo.id]])
    const ordered = (await client.query("select id from product_media where product_id=$1 and media_type='video' order by display_order", [standard])).rows.map((row) => row.id)
    assert.deepEqual(ordered, [secondVideo.id, firstVideo.id])
    await assert.rejects(client.query('select reorder_product_videos_v2($1,$2)', [standard, [secondVideo.id, secondVideo.id]]), /INVALID_VIDEO_ORDER/)
    await attach(tester, 'tester-video-1', 'video', 'video')
    await assert.rejects(attach(tester, 'tester-video-2', 'video', 'video'), /PRODUCT_VIDEO_LIMIT/)
    await assert.rejects(attach(tester, 'video-1', 'video', 'video'), /MEDIA_ALREADY_OWNED/)

    const concurrentVideoProduct = (await client.query('insert into products(main_image_url) values($1) returning id', [url('concurrent-video-main')])).rows[0].id
    await attach(concurrentVideoProduct, 'concurrent-video-1', 'video', 'video')
    const concurrentVideos = await Promise.allSettled(['concurrent-video-2', 'concurrent-video-3'].map(async (name) => {
      const worker = await pool.connect()
      try {
        await worker.query("select set_config('request.jwt.claim.role','service_role',false)")
        return (await worker.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result',
          [concurrentVideoProduct, publicId(name), videoUrl(name), 'video', 'video', '', null, null, null, null])).rows[0].result
      } finally { worker.release() }
    }))
    assert.equal(concurrentVideos.filter((result) => result.status === 'fulfilled').length, 1)
    assert.equal(concurrentVideos.filter((result) => result.status === 'rejected').length, 1)
    assert.equal((await client.query("select count(*)::integer as count from product_media where product_id=$1 and media_type='video'", [concurrentVideoProduct])).rows[0].count, 2)

    const replaced = await attach(standard, 'video-new', 'video', 'video', firstVideo.id)
    assert.equal(replaced.retiredPublicId, publicId('video-1'))
    assert.deepEqual(replaced.retiredAssets, [{
      publicId: publicId('video-1'), secureUrl: videoUrl('video-1'), mediaType: 'video',
    }])
    assert.equal((await client.query("select count(*)::integer as count from product_media where product_id=$1 and media_type='video'", [standard])).rows[0].count, 2)
    await client.query('select remove_product_media_v2($1,$2)', [standard, replaced.id])
    assert.equal((await client.query("select count(*)::integer as count from product_media where product_id=$1 and media_type='video'", [standard])).rows[0].count, 1)

    const testerMain = await attach(tester, 'tester-main-new', 'image', 'main')
    await assert.rejects(client.query('select remove_product_media_v2($1,$2)', [tester, testerMain.id]), /MAIN_IMAGE_REQUIRED/)
    await assert.rejects(client.query("update products set main_image_url='' where id=$1", [tester]), /products_image_required/)
    await assert.rejects(client.query('update products set main_image_url=null where id=$1', [tester]), /not-null constraint/)
    assert.equal((await client.query('select main_image_url from products where id=$1', [tester])).rows[0].main_image_url, url('tester-main-new'))
    for (const signature of [
      'public.attach_product_media_v2(uuid,text,text,text,text,text,integer,uuid,text,text,boolean)',
      'public.remove_product_media_v2(uuid,uuid)',
      'public.reorder_product_videos_v2(uuid,uuid[])',
    ]) {
      const acl = await client.query("select has_function_privilege('anon',$1,'execute') as anon, has_function_privilege('authenticated',$1,'execute') as authenticated, has_function_privilege('rf_unprivileged',$1,'execute') as arbitrary, has_function_privilege('service_role',$1,'execute') as service", [signature])
      assert.deepEqual(acl.rows[0], { anon: false, authenticated: false, arbitrary: false, service: true })
    }
    const definitions = await client.query("select proowner::regrole::text as owner,prosecdef,proconfig from pg_proc where proname=any($1::text[]) order by proname",
      [['attach_product_media_v2', 'remove_product_media_v2', 'reorder_product_videos_v2']])
    assert.equal(definitions.rows.length, 3)
    assert.ok(definitions.rows.every((row) => row.owner === 'rf_test' && row.prosecdef && row.proconfig.includes('search_path=""')))
    await client.query("select set_config('request.jwt.claim.role','authenticated',false)")
    await assert.rejects(client.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [tester, publicId('internal-guard'), url('internal-guard'), 'image', 'gallery', '', null, null, null, null]), /MEDIA_SERVICE_ROLE_REQUIRED/)
    await client.query('set role authenticated')
    await assert.rejects(client.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
      [tester, publicId('unauthorized'), url('unauthorized'), 'image', 'gallery', '', null, null, null, null]), /permission denied/)
    await client.query('reset role')
    await client.query("select set_config('request.jwt.claim.role','service_role',false)")
    const authorizedProduct = (await client.query('insert into products(main_image_url) values($1) returning id', [url('authorized-main')])).rows[0].id
    await client.query('set role service_role')
    const authorized = await client.query('select attach_product_media_v2($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as result',
      [authorizedProduct, publicId('authorized-image'), url('authorized-image'), 'image', 'gallery', '', null, null, null, null])
    assert.ok(authorized.rows[0].result.id)
    await client.query('reset role')
  } finally {
    client.release()
    await pool.end()
  }
})
