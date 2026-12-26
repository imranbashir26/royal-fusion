import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import express from 'express'
import cookieParser from 'cookie-parser'
import {createAuthConfig} from '../auth/config.js'
import {getAuthCookieNames,getSessionCsrfToken} from '../auth/cookies.js'
import {authErrorHandler,requestContext} from '../middleware/authSecurity.js'
import {createOrdersV1Router} from '../routes/ordersV1.js'
import {checkoutExecutionPolicy} from '../services/checkoutExecutionPolicy.js'
import { nativeFixture, connection } from './support/release005NativeFixture.js'
import { apply005 } from './support/post014DefaultAclHardening.js'
import { state014 } from './support/fulfillmentV2Database.js'
import { sqlClient } from './support/fulfillmentDatabase.js'
import { CheckoutQuoteService } from '../services/checkoutQuoteService.js'
import { OrdersV1Service } from '../services/ordersV1Service.js'
import { testerFixture, savePack, productPatch } from './support/testerCatalogDatabase.js'
import { normalLine, fixedLine, configuredLine, quoteRequest, quoteV2, requestV2, orderV2 } from './support/checkoutV2Database.js'
import { checkedFixture } from './support/checkedV1Database.js'
import { apply009, updatePack, waitBlocked } from './support/scheduledSalesDatabase.js'
import { client014, mutate014 } from './support/fulfillmentV2Database.js'
import { OrdersV2Service } from '../services/ordersV2Service.js'

const variantId = 'b35b3be7-a7dd-4c70-9c14-d1a9394d4711'
const contact = { name: 'Fixture', email: 'fixture@example.invalid', phone: '00000000000' }
const shipping = { address: 'Fixture address', city: 'Karachi', province: 'Sindh', notes: '' }
const quotedInput = (couponCode = '') => ({ items: [{ variantId, quantity: 1 }], shipping: { city: shipping.city, province: shipping.province }, email: contact.email, couponCode })
const orderInput = (quote, couponCode = '') => ({ idempotencyKey: quote?.idempotencyKey ?? randomUUID(), items: quotedInput().items, contact, shipping, paymentMethod: 'Cash on Delivery', couponCode, ...(quote ? { quoteFingerprint: quote.quoteFingerprint } : {}) })
async function install(db, name) {
  try { await db.query(await readFile(new URL('../../supabase/release-migrations/' + name, import.meta.url), 'utf8')) }
  catch (error) { await db.query('rollback'); throw error }
}

// Bound-value transport to the real public RPCs under their actual service-role ACL.
// This adapter never loads Supabase credentials or connects outside the owned fixture.
function transport(db) {
  const client = { ...sqlClient(db), calls: [], loseResponse: false, async rpc(name, args) {
    client.calls.push({ name, args: structuredClone(args) })
    let result
    await db.query('set role service_role')
    try {
      if (name === 'quote_checkout_v1_checked') result = await db.query('select public.quote_checkout_v1_checked($1::jsonb,$2::uuid) result', [JSON.stringify(args.p_request), args.p_customer_id])
      else {
        assert.equal(name, 'create_order_transaction_v1_checked')
        result = await db.query('select public.create_order_transaction_v1_checked($1,$2::jsonb,$3::jsonb,$4::jsonb,$5,$6,$7::uuid,$8::uuid,$9) result', [args.p_idempotency_key, JSON.stringify(args.p_items), JSON.stringify(args.p_contact), JSON.stringify(args.p_shipping), args.p_payment_method, args.p_coupon_code, args.p_shipping_method_id, args.p_customer_id, args.p_quote_fingerprint])
      }
    } catch (error) { return { data: null, error: { code: error.code, message: error.message } } }
    finally { await db.query('reset role') }
    if (name === 'create_order_transaction_v1_checked' && client.loseResponse) { client.loseResponse = false; throw Error('Lost response after actual commit') }
    return { data: result.rows[0].result, error: null }
  } }
  return client
}

test('Attock Baraan checkout uses Release 010 prices and preserves COD and bank-transfer payment states', async t => {
  // Reuse the guarded owned database and its existing development payment/shipping
  // seeds. The 250 fee is a fixture value, never a Royal Fusion business rate.
  const { db } = await checkedFixture(t)
  await apply009(db)
  await install(db, '010_coupon_sale_comparison.sql')
  const client = transport(db), logger = { warn() {} }
  const quotes = new CheckoutQuoteService(client, { logger })
  const orders = new OrdersV1Service(client, { logger, quoteService: quotes })
  const destination = { address: 'Fictional Attock address', city: 'Attock', province: 'Punjab' }
  const catalog = (await db.query('select p.name,v.option_value from products p join product_variants v on v.product_id=p.id where v.id=$1', [variantId])).rows[0]
  assert.equal(catalog.name.toLowerCase(), 'baraan')
  assert.equal(catalog.option_value.replaceAll(' ', '').toLowerCase(), '50ml')
  for (const [paymentMethod, paymentStatus, notes] of [
    ['Cash on Delivery', 'Unpaid', ''],
    ['Bank Transfer', 'Pending', '  Please call before delivery.  '],
  ]) {
    let passed = false
    await t.test(paymentMethod, async () => {
      const quote = await quotes.quote({ ...quotedInput(), shipping: { city: destination.city, province: destination.province } })
      assert.deepEqual([quote.subtotal, quote.discount, quote.shippingFee, quote.total], [2900, 0, 250, 3150])
      assert.deepEqual(quote.paymentMethods, ['Cash on Delivery', 'Bank Transfer'])
      const input = { ...orderInput(quote), paymentMethod, shipping: { ...destination, notes } }
      const stock = Number((await db.query('select stock_quantity from product_variants where id=$1', [variantId])).rows[0].stock_quantity)
      const receipt = await orders.create(input)
      assert.equal(receipt.total, quote.total)
      assert.equal(receipt.paymentStatus, paymentStatus)
      const stored = (await db.query('select shipping_city,shipping_province,order_notes,payment_method,payment_status from orders where id=$1', [receipt.id])).rows[0]
      assert.deepEqual(stored, { shipping_city: 'Attock', shipping_province: 'Punjab', order_notes: notes.trim(), payment_method: paymentMethod, payment_status: paymentStatus })
      const payments = (await db.query('select provider,status,amount::text from payments where order_id=$1', [receipt.id])).rows
      assert.deepEqual(payments, [{ provider: paymentMethod, status: paymentStatus, amount: '3150.00' }])
      assert.equal(Number((await db.query('select stock_quantity from product_variants where id=$1', [variantId])).rows[0].stock_quantity), stock - 1)
      const movements = (await db.query("select quantity_delta,balance_after from inventory_movements where reference_id=$1 and reason='Order placed'", [receipt.id])).rows
      assert.deepEqual(movements, [{ quantity_delta: -1, balance_after: stock - 1 }])
      const before = await state014(db)
      const replay = await orders.create(input)
      assert.equal(replay.id, receipt.id)
      assert.equal(replay.idempotent, true)
      assert.deepEqual(await state014(db), before)
      passed = true
    })
    if (!passed) throw Error('Critical Attock checkout verification failure: ' + paymentMethod)
  }
})

test('Checked V1 issued-token application adapters against native PG17; stop on critical failure', async t => {
  const db = await nativeFixture(t)
  await apply005(db); await install(db, '006_standard_variant_availability.sql')
  await db.query("insert into shipping_methods(code,name,base_fee) values('api007','Fixture',250)")
  await db.query(`insert into site_settings(id,payments) values('site','[{"name":"Cash on Delivery","active":true},{"name":"Bank Transfer","active":true}]') on conflict(id) do update set payments=excluded.payments`)
  const historical = orderInput(null)
  const legacy = (await db.query('select public.create_order_transaction($1,$2::jsonb,$3::jsonb,$4::jsonb,$5,null,null,null) result', ['checkout:' + historical.idempotencyKey, JSON.stringify(historical.items), JSON.stringify(contact), JSON.stringify(shipping), historical.paymentMethod])).rows[0].result
  await install(db, '007_checked_v1_checkout.sql')
  await install(db, '008_durable_checkout_attempts.sql')
  const client = transport(db), logger = { warn() {} }, quotes = new CheckoutQuoteService(client, { logger }), orders = new OrdersV1Service(client, { logger, quoteService: quotes })
  async function scenario(name, run) { let passed = false; await t.test(name, async () => { await run(); passed = true }); if (!passed) throw Error('Critical verification failure: ' + name) }
  async function reset() {
    await db.query('update product_variants set stock_quantity=12,regular_price=2900,sale_price=null,standard_manual_available=true where id=$1', [variantId])
    await db.query("update shipping_methods set base_fee=250 where code='api007'")
  }
  await scenario('Actual SQL quote and checked service submission preserve order/payment/stock financials', async () => {
    const quote = await quotes.quote(quotedInput()), input = orderInput(quote)
    assert.equal(quote.total, 3150); assert.match(quote.quoteFingerprint, /^[0-9a-f]{64}$/); assert.equal('_coupon' in quote, false)
    const stock = (await db.query('select stock_quantity from product_variants where id=$1', [variantId])).rows[0].stock_quantity
    const receipt = await orders.create(input)
    assert.equal(receipt.total, quote.total); assert.equal(receipt.idempotent, false)
    const stored = (await db.query('select subtotal,discount,shipping_fee,total,v1_quote_fingerprint from orders where id=$1', [receipt.id])).rows[0]
    assert.deepEqual([Number(stored.subtotal), Number(stored.discount), Number(stored.shipping_fee), Number(stored.total)], [quote.subtotal, quote.discount, quote.shippingFee, quote.total])
    const expectedVerifier = createHash('sha256').update('rf:v1:capability:008:' + input.quoteFingerprint, 'utf8').digest('hex')
    // Release 008 persists the verifier, never the bearer. Boolean assertions
    // prevent a storage regression from printing the raw capability in TAP.
    assert.ok(stored.v1_quote_fingerprint === expectedVerifier, 'Stored confirmation must equal the canonical verifier')
    assert.ok(stored.v1_quote_fingerprint !== input.quoteFingerprint, 'Raw quote capability must not be stored')
    assert.equal((await db.query('select amount from payments where order_id=$1', [receipt.id])).rows.length, 1)
    assert.equal(Number((await db.query('select amount from payments where order_id=$1', [receipt.id])).rows[0].amount), quote.total)
    assert.equal((await db.query('select stock_quantity from product_variants where id=$1', [variantId])).rows[0].stock_quantity, stock - 1)
    const before = await state014(db)
    await assert.rejects(() => orders.create({ ...input, quoteFingerprint: stored.v1_quote_fingerprint }), { status: 409, code: 'IDEMPOTENCY_CONFLICT' })
    assert.deepEqual(await state014(db), before)
    const replay = await orders.create(input)
    assert.equal(replay.idempotent, true)
    assert.ok(replay.id === receipt.id, 'Committed replay must return the original order')
    assert.deepEqual(await state014(db), before)
  })
  await scenario('Missing, forged and mismatched issuance cannot authorize replacement or produce effects', async () => {
    const issued = orderInput(await quotes.quote(quotedInput())), other = orderInput(await quotes.quote(quotedInput()))
    const before = await state014(db)
    await assert.rejects(() => orders.create({ ...issued, idempotencyKey: undefined }), { status: 400, code: 'INVALID_CHECKOUT_REQUEST' })
    await assert.rejects(() => orders.create({ ...issued, idempotencyKey: randomUUID() }), { status: 503, code: 'CHECKOUT_UNAVAILABLE' })
    await assert.rejects(() => orders.create({ ...issued, quoteFingerprint: undefined }), { status: 400, code: 'INVALID_CHECKOUT_REQUEST' })
    await assert.rejects(() => orders.create({ ...issued, quoteFingerprint: 'bad' }), { status: 400, code: 'INVALID_CHECKOUT_REQUEST' })
    await assert.rejects(() => orders.create({ ...issued, quoteFingerprint: '0'.repeat(64) }), { status: 409, code: 'IDEMPOTENCY_CONFLICT' })
    await assert.rejects(() => orders.create({ ...issued, quoteFingerprint: other.quoteFingerprint }), { status: 409, code: 'IDEMPOTENCY_CONFLICT' })
    assert.deepEqual(await state014(db), before)
    assert.deepEqual((await db.query('select state from checkout_v1_attempts where token=any($1) order by token', [[issued, other].map(x => 'checkout:' + x.idempotencyKey)])).rows, [{ state: 'active' }, { state: 'active' }])
  })
  await scenario('Product price change rejects old quote, then explicit fresh confirmation succeeds', async () => {
    await reset(); const quote = await quotes.quote(quotedInput()), input = orderInput(quote)
    await db.query('update product_variants set sale_price=2500 where id=$1', [variantId]); const before = await state014(db)
    await assert.rejects(() => orders.create(input), { status: 409, code: 'QUOTE_CHANGED' }); assert.deepEqual(await state014(db), before)
    assert.equal((await db.query('select state from checkout_v1_attempts where token=$1', ['checkout:' + input.idempotencyKey])).rows[0].state, 'retired')
    const fresh = await quotes.quote(quotedInput()); assert.equal(fresh.total, 2750); assert.notEqual(fresh.quoteFingerprint, quote.quoteFingerprint)
    assert.equal((await orders.create(orderInput(fresh))).total, fresh.total)
  })
  await scenario('Shipping mutation is a no-effect public conflict', async () => {
    await reset(); const input = orderInput(await quotes.quote(quotedInput()))
    await db.query("update shipping_methods set base_fee=500 where code='api007'"); const before = await state014(db)
    await assert.rejects(() => orders.create(input), { status: 409, code: 'QUOTE_CHANGED' }); assert.deepEqual(await state014(db), before)
  })
  await scenario('Coupon mutation and lost eligibility are rejected without redemption', async () => {
    await reset(); await db.query("insert into coupons(code,type,discount_value,status) values('API007','Percentage',10,'Active')")
    const input = orderInput(await quotes.quote(quotedInput('API007')), 'API007')
    await db.query("update coupons set discount_value=20 where code='API007'"); let before = await state014(db)
    await assert.rejects(() => orders.create(input), { status: 409, code: 'QUOTE_CHANGED' }); assert.deepEqual(await state014(db), before)
    const fresh = orderInput(await quotes.quote(quotedInput('API007')), 'API007')
    await db.query("update coupons set status='Inactive' where code='API007'"); before = await state014(db)
    await assert.rejects(() => orders.create(fresh), { status: 422, code: 'INVALID_COUPON' }); assert.deepEqual(await state014(db), before)
  })
  await scenario('Material changed input cannot reuse a financial confirmation', async () => {
    await reset(); const input = orderInput(await quotes.quote(quotedInput())), before = await state014(db)
    await assert.rejects(() => orders.create({ ...input, items: [{ variantId, quantity: 2 }] }), { code: 'IDEMPOTENCY_CONFLICT' }); assert.deepEqual(await state014(db), before)
  })
  await scenario('Lost actual committed response retries exact fingerprint/token and never repeats effects', async () => {
    await reset(); const input = orderInput(await quotes.quote(quotedInput())); client.loseResponse = true
    await assert.rejects(() => orders.create(input), { code: 'CHECKOUT_UNAVAILABLE' })
    const priorCall = client.calls.at(-1), before = await state014(db)
    await db.query('update product_variants set sale_price=2000,stock_quantity=0 where id=$1', [variantId]); const changed = await state014(db)
    const replay = await orders.create(input); assert.equal(replay.idempotent, true); assert.equal(replay.total, 3150)
    assert.deepEqual(client.calls.at(-1), priorCall); assert.deepEqual(await state014(db), changed)
    assert.equal(before.orders.filter(row => row.id === replay.id).length, 1)
  })
  await scenario('Historical unchecked committed replay works through checked service after catalog changes', async () => {
    const before = await state014(db), replay = await orders.create(historical)
    assert.equal(replay.id, legacy.id); assert.equal(replay.idempotent, true); assert.equal(replay.total, legacy.total); assert.deepEqual(await state014(db), before)
    assert.ok(client.calls.every(call => ['quote_checkout_v1_checked', 'create_order_transaction_v1_checked'].includes(call.name)))
  })
  await scenario('Lost durable rejection response retains original request and recovers terminal state', async () => {
    await reset(); const body = orderInput(await quotes.quote(quotedInput()))
    await db.query('update product_variants set regular_price=3000 where id=$1', [variantId]); const before = await state014(db)
    client.loseResponse = true
    await assert.rejects(() => orders.create(body), { code: 'CHECKOUT_UNAVAILABLE', status: 503 })
    const originalCall = client.calls.at(-1)
    assert.equal((await db.query('select state from checkout_v1_attempts where token=$1', ['checkout:' + body.idempotencyKey])).rows[0].state, 'retired')
    await assert.rejects(() => orders.create(body), { code: 'QUOTE_CHANGED', status: 409 })
    assert.deepEqual(client.calls.at(-1), originalCall); assert.deepEqual(await state014(db), before)
  })
  await scenario('Uncommitted historical saved tokens fail closed without creating or retiring an attempt', async () => {
    const before = await state014(db), count = (await db.query('select count(*)::int n from checkout_v1_attempts')).rows[0].n
    await assert.rejects(() => orders.create(orderInput(null)), { code: 'INVALID_CHECKOUT_REQUEST', status: 400 })
    await assert.rejects(() => orders.create({ ...orderInput(null), quoteFingerprint: 'a'.repeat(64) }), { code: 'CHECKOUT_UNAVAILABLE', status: 503 })
    assert.deepEqual(await state014(db), before); assert.equal((await db.query('select count(*)::int n from checkout_v1_attempts')).rows[0].n, count)
  })
  await scenario('Real HTTP quote/order routes enforce issued tokens, session binding, origin, CSRF, rate limits and production gates', async () => {
    await reset()
    const customerId=randomUUID();await db.query('insert into auth.users(id,email) values($1,$2)',[customerId,'customer-http@example.invalid'])
    await db.query("update profiles set status='Active' where id=$1",[customerId])
    const origin='https://native-checkout.example.invalid'
    const config=createAuthConfig({NODE_ENV:'test',CLIENT_ORIGIN:origin,AUTH_CSRF_SECRET:'native-checkout-fixture-secret-at-least-32-characters'})
    const names=getAuthCookieNames(config),csrf=getSessionCsrfToken('fixture-handle',config)
    const jwt=`e30.${Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')}.sig`
    let sessionClass='customer'
    const runtime={config:{...config,environment:'test'},repository:{client},sessionService:{restore:async()=>({identity:{id:customerId},record:{sessionClass}})}}
    const app=express();app.use(requestContext,express.json(),cookieParser())
    app.use('/api',createOrdersV1Router(runtime,{client,logger,orderLimit:20,checkoutPolicy:checkoutExecutionPolicy({environment:'test',allowNonProductionOrders:true})}))
    const pausedRuntime={...runtime,config:{...config,environment:'production',secureCookies:true,allowDevelopmentLoopback:false}}
    app.use('/paused',createOrdersV1Router(pausedRuntime,{client,logger,checkoutPolicy:checkoutExecutionPolicy()}))
    app.use(authErrorHandler(config))
    const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve))
    const request=async(path,body,{actor=false,csrfValid=true,requestOrigin=origin,paused=false}={})=>{
      const headers={'Content-Type':'application/json',Origin:requestOrigin}
      if(actor){headers.Cookie=`${names.access}=${jwt}; ${names.refresh}=fixture-refresh; ${names.session}=fixture-handle; ${names.csrf}=${csrf}`;if(csrfValid)headers['X-RF-CSRF']=csrf}
      const response=await fetch(`http://127.0.0.1:${server.address().port}/${paused?'paused':'api'}/${path}`,{method:'POST',headers,body:JSON.stringify(body)})
      return {status:response.status,body:await response.json()}
    }
    try{
      const issued=await request('checkout/quote',quotedInput(),{actor:true});assert.equal(issued.status,200)
      const body=orderInput(issued.body.data)
      const before=await state014(db)
      assert.equal((await request('orders',body,{actor:true,csrfValid:false})).status,403)
      assert.equal((await request('orders',body,{requestOrigin:'https://evil.invalid'})).status,403)
      sessionClass='administrator';assert.equal((await request('orders',body,{actor:true})).status,403);sessionClass='customer'
      assert.equal((await request('orders',body)).body.error.code,'IDEMPOTENCY_CONFLICT')
      assert.deepEqual(await state014(db),before)
      const submitted=await request('orders',body,{actor:true});assert.equal(submitted.status,201)
      assert.equal((await db.query('select customer_id from orders where id=$1',[submitted.body.data.id])).rows[0].customer_id,customerId)
      const committed=await state014(db);const replay=await request('orders',body,{actor:true});assert.equal(replay.status,200);assert.equal(replay.body.data.id,submitted.body.data.id);assert.deepEqual(await state014(db),committed)
      const stale=(await request('checkout/quote',quotedInput())).body.data
      await db.query('update product_variants set regular_price=3000 where id=$1',[variantId])
      const rejected=await request('orders',orderInput(stale));assert.equal(rejected.status,409);assert.equal(rejected.body.error.code,'QUOTE_CHANGED')
      assert.equal((await db.query('select state from checkout_v1_attempts where token=$1',['checkout:'+stale.idempotencyKey])).rows[0].state,'retired')
      const fresh=(await request('checkout/quote',quotedInput())).body.data;assert.notEqual(fresh.idempotencyKey,stale.idempotencyKey)
      assert.equal((await request('orders',orderInput(fresh))).status,201)
      const callCount=client.calls.length
      assert.equal((await request('orders',orderInput(fresh),{paused:true})).status,503);assert.equal(client.calls.length,callCount)
      const preview=await request('checkout/quote',quotedInput(),{paused:true});assert.equal(preview.status,200);assert.equal(preview.body.data.orderingEnabled,false)
      let limited=false
      for(let i=0;i<25;i++){const result=await request('orders',{...body,items:[]});if(result.status===429){assert.equal(result.body.error.code,'CHECKOUT_RATE_LIMITED');limited=true;break}assert.equal(result.status,400)}
      assert.equal(limited,true)
    }finally{await new Promise(resolve=>server.close(resolve))}
  })
  await scenario('Standalone tester checked V1 and independent fixed/component-priced V2 packs remain compatible', async () => {
    await reset()
    const admin = (await db.query('select user_id from user_roles limit 1')).rows[0].user_id
    const tester = await testerFixture(db, admin), testerId = tester.tester.variant_id
    const request = { ...quotedInput(), items: [{ variantId: testerId, quantity: 1 }] }
    const quote = await quotes.quote(request)
    assert.equal(quote.subtotal, 250)
    const receipt = await orders.create({ ...orderInput(quote), items: request.items })
    assert.equal(receipt.total, quote.total)
    assert.equal((await db.query('select stock_quantity from product_variants where id=$1', [testerId])).rows[0].stock_quantity, 11)
    const patch = () => { const value = productPatch(); delete value.price; return value }
    const fixed = await savePack(db, admin, null, patch(), { mode: 'fixed', fixedRegularPrice: 450, components: [{ testerVariantId: testerId, quantityPerPack: 2, displayOrder: 0 }] })
    const configurable = await savePack(db, admin, null, patch(), { mode: 'configurable', allowedVariants: [{ testerVariantId: testerId, active: true, displayOrder: 0 }] })
    const f = { fixed, configurable, tester }
    const input = await requestV2(db, [fixedLine(f), configuredLine(f)])
    const v2 = await orderV2(db, input)
    assert.equal(v2.subtotal, 950); assert.equal(v2.total, 1200)
    assert.equal((await db.query('select stock_quantity from product_variants where id=$1', [testerId])).rows[0].stock_quantity, 7)
    const before = await state014(db)
    await assert.rejects(() => orders.create({ ...orderInput(quote), items: request.items, idempotencyKey: input.idempotencyKey }), { code: 'IDEMPOTENCY_CONFLICT' })
    assert.deepEqual(await state014(db), before)
  })
})

test('Final launch checkout acceptance: approved shipping, five product types and independent mixed-pack stock locks', async t => {
  const f = await checkedFixture(t), { db, admin } = f
  await apply009(db); await install(db, '010_coupon_sale_comparison.sql')
  // Execute only against this owned empty-pack fixture, never connected Supabase.
  await install(db, '011_configurable_tester_minimum.sql')
  await db.query("update shipping_methods set base_fee=200,free_shipping_threshold=5000 where code='checked-fixture'")
  await db.query('update product_variants set regular_price=300 where id=$1', [f.tester.tester.variant_id])
  f.second = await testerFixture(db, admin, { regularPrice: 300 })
  f.attar = { product: randomUUID(), variant: randomUUID() }
  await db.query("insert into products(id,name,slug,sku,price,bottle_size,category_name,scent_family,main_image_url,status,active) values($1,'Synthetic Attar',$2,$3,2100,'12 ml','Attars','Woody','/fixture.webp','Published',true)", [f.attar.product, randomUUID(), randomUUID()])
  await db.query("insert into product_variants(id,product_id,option_value,sku,regular_price,stock_quantity) values($1,$2,'12 ml',$3,2100,12)", [f.attar.variant, f.attar.product, randomUUID()])
  const patch = () => { const value = productPatch(); delete value.price; return value }
  f.fixed = await savePack(db, admin, null, patch(), { mode: 'fixed', fixedRegularPrice: 800, components: [
    { testerVariantId: f.tester.tester.variant_id, quantityPerPack: 2, displayOrder: 0 },
    { testerVariantId: f.second.tester.variant_id, quantityPerPack: 1, displayOrder: 1 },
  ] })
  f.configurable = await savePack(db, admin, null, patch(), { mode: 'configurable', allowedVariants: [f.tester, f.second].map((tester, displayOrder) => ({ testerVariantId: tester.tester.variant_id, active: true, displayOrder })) })
  const first = f.tester.tester.variant_id, second = f.second.tester.variant_id
  const service = new OrdersV2Service(client014(db), { environment: 'test', allowNonProductionOrders: true, logger: { warn() {} } })
  const two = [normalLine(f.normal.variant), normalLine(f.attar.variant)]
  async function scenario(name, work) { let passed = false; await t.test(name, async () => { await work(); passed = true }); if (!passed) throw Error('Critical final checkout acceptance failure: ' + name) }
  await scenario('PKR 200 shipping, inclusive 5000 threshold, after-discount equality and delivery-charge exclusion', async () => {
    const perfume = await quoteV2(db, quoteRequest([normalLine(f.normal.variant)]))
    assert.deepEqual([perfume.subtotal, perfume.shippingFee, perfume.total], [2900, 200, 3100])
    const exactly = await quoteV2(db, quoteRequest(two)); assert.deepEqual([exactly.subtotal, exactly.shippingFee, exactly.total], [5000, 0, 5000])
    await db.query("insert into coupons(code,type,discount_value,status) values('BOUNDARY10','Percentage',10,'Active'),('BOUNDARY20','Percentage',20,'Active')")
    const below = await quoteV2(db, { ...quoteRequest(two), couponCode: 'BOUNDARY10' })
    assert.deepEqual([below.subtotal, below.discount, below.shippingFee, below.total], [5000, 500, 200, 4700])
    await db.query('update product_variants set regular_price=3350 where id=$1', [f.attar.variant])
    const discountedEquality = await quoteV2(db, { ...quoteRequest(two), couponCode: 'BOUNDARY20' })
    assert.deepEqual([discountedEquality.subtotal, discountedEquality.discount, discountedEquality.shippingFee, discountedEquality.total], [6250, 1250, 0, 5000])
    await db.query('update product_variants set regular_price=4800 where id=$1', [f.attar.variant])
    const deliveryExcluded = await quoteV2(db, quoteRequest([normalLine(f.attar.variant)]))
    assert.deepEqual([deliveryExcluded.subtotal, deliveryExcluded.shippingFee, deliveryExcluded.total], [4800, 200, 5000])
    await db.query('update product_variants set regular_price=2100 where id=$1', [f.attar.variant])
  })
  await scenario('Registered five-type mixed purchase freezes one monetary line per item and aggregates shared tester demand', async () => {
    const customer = randomUUID(); await db.query('insert into auth.users(id,email) values($1,$2)', [customer, 'fixture@example.invalid'])
    await db.query("update profiles set status='Active' where id=$1", [customer])
    const ids = [f.normal.variant, f.attar.variant, first, second]
    const stocks = async () => (await db.query('select id,stock_quantity from product_variants where id=any($1::uuid[]) order by id', [ids])).rows
    const before = await stocks()
    const input = await requestV2(db, [...two, normalLine(first), fixedLine(f), configuredLine(f, [{ variantId: first, quantityPerPack: 2 }])])
    const untouched = await state014(db)
    await assert.rejects(() => new OrdersV2Service(client014(db)).create(input, customer), { code: 'CHECKOUT_UNAVAILABLE' })
    assert.deepEqual(await state014(db), untouched)
    const receipt = await service.create(input, customer, 'isolated-final-acceptance')
    assert.deepEqual([receipt.subtotal, receipt.discount, receipt.shippingFee, receipt.total], [6700, 0, 0, 6700])
    assert.equal(receipt.lines.length, 5); assert(receipt.lines.some(line => line.size === '12 ml')); assert(receipt.lines.some(line => line.size === '50 ml'))
    assert.equal((await db.query('select customer_id from orders where id=$1', [receipt.id])).rows[0].customer_id, customer)
    const movements = (await db.query("select variant_id,quantity_delta from inventory_movements where reference_id=$1 and reason='Order placed'", [receipt.id])).rows
    assert.equal(movements.length, 4); assert.equal(movements.find(m => m.variant_id === first).quantity_delta, -5); assert.equal(movements.find(m => m.variant_id === second).quantity_delta, -1)
    assert.equal((await db.query('select sum(quantity*unit_price)::numeric value from order_items where order_id=$1', [receipt.id])).rows[0].value, '6700.00')
    const saved = await state014(db); assert.equal((await service.create(input, customer)).idempotent, true); assert.deepEqual(await state014(db), saved)
    await updatePack(f, f.fixed, { mode: 'fixed', fixedRegularPrice: 1000, components: [{ testerVariantId: second, quantityPerPack: 3, displayOrder: 0 }] })
    await mutate014(f, receipt.id, 'cancel', { reason: 'Restore frozen five-type fixture' })
    assert.deepEqual(await stocks(), before)
    assert.equal((await db.query("select count(*)::int n from inventory_movements where reference_id=$1 and reason='Order cancelled'", [receipt.id])).rows[0].n, 4)
    assert.equal((await db.query('select count(*)::int n from inventory_movements m join product_variants v on v.id=m.variant_id where m.reference_id=$1 and v.product_id=any($2::uuid[])', [receipt.id, [f.fixed.product.id, f.configurable.product.id]])).rows[0].n, 0)
  })
  await scenario('Concurrent configurable purchases cannot oversell; no partial order/payment or duplicate stock deduction', async () => {
    await db.query('update product_variants set stock_quantity=2 where id=$1', [first])
    const input = await requestV2(db, [configuredLine(f, [{ variantId: first, quantityPerPack: 2 }])])
    const other = { ...structuredClone(input), idempotencyKey: randomUUID() }
    const database = (await db.query('select current_database() name')).rows[0].name
    const a = await connection(database), b = await connection(database); a.nativePid = a.processID; b.nativePid = b.processID
    const before = (await db.query('select count(*)::int n from orders')).rows[0].n
    let pending
    try {
      await a.query('begin;set local role service_role'); const receipt = await orderV2(a, input)
      await b.query('set role service_role'); pending = orderV2(b, other).then(value => ({ value }), error => ({ error }))
      await waitBlocked(db, b, a); await a.query('commit')
      const losing = await pending; assert(losing.error); assert.match(losing.error.message, /V2_(INSUFFICIENT_STOCK|SELECTION_UNAVAILABLE)/)
      assert.equal((await db.query('select count(*)::int n from orders')).rows[0].n, before + 1)
      assert.equal((await db.query('select stock_quantity from product_variants where id=$1', [first])).rows[0].stock_quantity, 0)
      assert.equal((await db.query('select count(*)::int n from payments where order_id=$1', [receipt.id])).rows[0].n, 1)
      assert.equal((await db.query("select count(*)::int n from inventory_movements where reference_id=$1 and reason='Order placed'", [receipt.id])).rows[0].n, 1)
      const mutation = randomUUID(), payload = { reason: 'Concurrent frozen restoration' }
      await a.query('begin'); const cancellation = await mutate014({ db: a, admin }, receipt.id, 'cancel', payload, { mutation, revision: '0' })
      pending = mutate014({ db: b, admin }, receipt.id, 'cancel', payload, { mutation, revision: '0' }).then(value => ({ value }), error => ({ error }))
      await waitBlocked(db, b, a); await a.query('commit')
      const duplicate = await pending; assert.equal(duplicate.error, undefined); assert.deepEqual(duplicate.value, { ...cancellation, replayed: true })
      assert.equal((await db.query('select stock_quantity from product_variants where id=$1', [first])).rows[0].stock_quantity, 2)
      assert.equal((await db.query("select count(*)::int n from inventory_movements where reference_id=$1 and reason='Order cancelled'", [receipt.id])).rows[0].n, 1)
      assert.equal((await db.query("select count(*)::int n from order_status_history where order_id=$1 and to_status='Cancelled'", [receipt.id])).rows[0].n, 1)
      // A new purchase waits for an in-flight cancellation's physical restoration.
      // Neither transaction consults a replacement recipe or bypasses stock locks.
      const next = await service.create({ ...input, idempotencyKey: randomUUID() })
      await a.query('begin'); await mutate014({ db: a, admin }, next.id, 'cancel', payload, { revision: '0' })
      pending = orderV2(b, { ...input, idempotencyKey: randomUUID() }).then(value => ({ value }), error => ({ error }))
      await waitBlocked(db, b, a); await a.query('commit')
      const afterRestoration = await pending; assert.equal(afterRestoration.error, undefined); assert(afterRestoration.value.id)
      assert.equal((await db.query('select stock_quantity from product_variants where id=$1', [first])).rows[0].stock_quantity, 0)
      assert.equal((await db.query('select count(*)::int n from orders')).rows[0].n, before + 3)
      assert.equal((await db.query("select count(*)::int n from inventory_movements where reference_id=$1 and reason='Order placed'", [afterRestoration.value.id])).rows[0].n, 1)
    } finally { await a.query('rollback'); if (pending) await pending; await a.end(); await b.end() }
  })
})
