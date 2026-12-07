import assert from 'node:assert/strict'
import { before, after } from 'node:test'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash,randomUUID,randomBytes } from 'node:crypto'
import { createServer } from 'vite'
import { productId, secondVariantId, productRow, variantRow } from '../variantFixtures.mjs'

// Uses an installed Playwright package or the desktop's bundled runtime; no downloads.
const require = createRequire(import.meta.url)
let playwright
try { playwright = require('playwright') } catch {
  try {
    playwright = require(process.env.ROYAL_FUSION_PLAYWRIGHT_PATH
      ?? path.join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))
  } catch {
    throw new Error('Browser tests require an external Playwright runtime. Set ROYAL_FUSION_PLAYWRIGHT_PATH to the installed playwright package directory. Use its Chromium runtime or install Google Chrome. No browser or dependency is downloaded by this test.')
  }
}
let server, browser; export let origin
export const otherId = 'b4035721-28fc-4539-a988-a08264c5a862'
const otherProduct = { ...productRow, id: otherId, slug: 'royal-test', name: 'Royal Test', price: 4500 }
export const otherVariant = { ...variantRow, id: secondVariantId, product_id: otherId, option_value: '100 ml', regular_price: 4500 }

before(async () => {
  server = await createServer({
    root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'),
    cacheDir: 'node_modules/.vite-variants-browser',
    envFile: false, logLevel: 'silent',
    plugins: [{
      name: 'phase2-refresh-harness',
      configureServer(vite) {
        vite.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith('/__phase2/')) return next()
          res.setHeader('Content-Type', 'text/html')
          res.end(await vite.transformIndexHtml(req.url, '<div id="root"></div><script type="module" src="/@id/phase2-harness"></script>'))
        })
      },
      resolveId(id) { if (id === 'phase2-harness') return id },
      load(id) {
        if (id !== 'phase2-harness') return
        return `
          import React from 'react';
          import { createRoot } from 'react-dom/client';
          import { BrowserRouter, Routes, Route, useNavigate } from 'react-router-dom';
          import { StorefrontProvider, useStorefront } from '/src/storefront/StorefrontProvider.tsx';
          import { ProductDetailsPage } from '/src/pages/ProductDetailsPage.tsx';
          import { CartPage } from '/src/pages/CartPage.tsx';
          import { CheckoutPage } from '/src/pages/CheckoutPage.tsx';
          import { CartDrawer } from '/src/components/layout/CartDrawer.tsx';
          import { useCartStore } from '/src/store/cartStore.ts';
          const h = React.createElement;
          function Harness() {
            const { refresh, isLoading, catalogError, products } = useStorefront();
            const navigate = useNavigate();
            const [completedRefreshes, setCompletedRefreshes] = React.useState(0);
            const [refreshing, setRefreshing] = React.useState(false);
            async function refreshFromButton() {
              setRefreshing(true);
              try { await refresh(); setCompletedRefreshes(count => count + 1); }
              finally { setRefreshing(false); }
            }
            return h(React.Fragment, null,
              h('button', { 'data-testid': 'refresh', 'data-refresh-completed': completedRefreshes, disabled: isLoading || refreshing, onClick: refreshFromButton }, 'Refresh catalog'),
              h('output', { 'data-testid': 'catalog' }, isLoading || refreshing ? 'loading' : catalogError ?? 'success:' + products.length),
              h('button', { onClick: () => navigate('/__phase2/product/royal-test') }, 'Change product'),
              h('button', { onClick: () => useCartStore.getState().openCart() }, 'Open test cart'),
              h('main', null, h(Routes, null,
                h(Route, { path: '/__phase2/product/:slug', element: h(ProductDetailsPage) }),
                h(Route, { path: '/__phase2/cart', element: h(CartPage) }),
                h(Route, { path: '/__phase2/checkout', element: h(CheckoutPage) })
              )), h(CartDrawer));
          }
          createRoot(document.getElementById('root')).render(h(StorefrontProvider, null, h(BrowserRouter, null, h(Harness))));
        `
      },
    }],
    define: {
      'import.meta.env.PROD': 'true',
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://catalog.invalid'),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_test_fixture'),
      'import.meta.env.VITE_API_URL': JSON.stringify('/api'),
      'import.meta.env.VITE_SANITY_PROJECT_ID': JSON.stringify(''),
      'import.meta.env.VITE_SANITY_DATASET': JSON.stringify(''),
    },
    server: { host: '127.0.0.1', port: 0, strictPort: false },
  })
  await server.listen()
  origin = `http://127.0.0.1:${server.httpServer.address().port}`
  browser = await playwright.chromium.launch({ headless: true, channel: process.env.RF_BROWSER_CHANNEL || 'chromium', timeout: 30000 })
}, { timeout: 60000 })

after(async () => {
  await browser?.close()
  await server?.close()
})

export async function pageFixture(t, { admin = null, webLocks = true, checkout = null, variants = [variantRow, otherVariant], legacy, wishlist = false, products = [productRow, otherProduct], variantError = false } = {}) {
  const catalog = { products, variants, variantError, productError: false, priceError:false, priceOverrides:{}, priceReads:[] }
  const context = await browser.newContext({ serviceWorkers: 'block' })
  t.after(() => context.close())
  await context.addInitScript(({ webLocks, legacy, wishlist, productId }) => {
    if (!webLocks) Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined })
    sessionStorage.setItem('royal-fusion-intro-played', 'true')
    if (legacy && !sessionStorage.getItem('cart-fixture-seeded')) {
      localStorage.setItem('royal-fusion-cart', JSON.stringify(legacy))
      sessionStorage.setItem('cart-fixture-seeded', 'true')
    }
    if (wishlist) localStorage.setItem('royal-fusion-wishlist', JSON.stringify({ state: { productIds: [productId] }, version: 0 }))
  }, { webLocks, legacy, wishlist, productId })
  const orders = [], variantReads = [], errors = []
  const issued=new Map()
  const quoteIdentity=body=>JSON.stringify([(body.lines??body.items??[]).map(l=>({variantId:l.variantId,quantity:l.quantity})),body.shipping.city,body.shipping.province,body.email??body.contact?.email,body.couponCode??''])
  const receiptFor=(body,amounts,idempotent)=>({contractVersion:2,snapshotVersion:2,id:body.idempotencyKey,idempotencyKey:body.idempotencyKey,orderNumber:'RF-20261002-1234ABCD',status:'Pending',paymentStatus:'Unpaid',paymentMethod:body.paymentMethod,...amounts,currency:'PKR',idempotent})
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (admin && url.pathname.startsWith('/api/')) {
      admin.paths ??= []; admin.paths.push(url.pathname)
      if (url.pathname.startsWith('/api/v1/admin/orders')) return admin.handle(route, url)
    }
    if (url.pathname.includes('/rpc/')) { orders.push(url.pathname); return route.abort() }
    if (url.pathname.endsWith('/public/orders')) {
      if (!checkout) { orders.push(url.pathname); return route.abort() }
      const rawBody = route.request().postDataJSON()
      const body = { ...rawBody }
      if (rawBody.lines && !rawBody.items) {
        body.items = rawBody.lines.map(l => ({ variantId: l.variantId, quantity: l.quantity }))
      }
      if (checkout.historicalRequest?.idempotencyKey === body.idempotencyKey) {
        orders.push(checkout.historicalRequest)
      } else {
        orders.push(body)
      }
      if (checkout.pending) await checkout.pending
      const conflict=code=>route.fulfill({status:409,json:{error:{code,message:'Checkout attempt cannot be reused.'}}})
      // Historical replay is an explicitly seeded committed fixture, never an
      // unconditional success for unissued saved requests.
      if(checkout.historicalRequest?.idempotencyKey===body.idempotencyKey){
        return route.fulfill({json:{data:receiptFor(body,checkout.historicalAmounts,true)}})
      }
      const attempt=issued.get(body.idempotencyKey)
      if(!attempt)return route.fulfill({status:503,json:{error:{code:'CHECKOUT_UNAVAILABLE',message:'Saved attempt requires recovery.'}}})
      if(body.quoteFingerprint!==attempt.quote.quoteFingerprint||quoteIdentity(body)!==attempt.identity)return conflict('IDEMPOTENCY_CONFLICT')
      if(attempt.request)assert.deepEqual(rawBody,attempt.request)
      if(attempt.state==='retired')return conflict('QUOTE_CHANGED')
      if(attempt.state==='committed')return route.fulfill({json:{data:{...attempt.receipt,idempotent:true}}})
      if (checkout.mode === 'network') return route.abort()
      if (checkout.mode === 'quoteChanged') {
        attempt.state='retired';attempt.request=structuredClone(rawBody)
        checkout.mode = 'success'; checkout.shippingFee = 1000
        return route.fulfill({ status: 409, json: { error: { code: 'QUOTE_CHANGED', message: 'Review the updated total and confirm again.' } } })
      }
      if (checkout.mode === 'stock') return route.fulfill({ status: 409, json: { error: { code: 'INSUFFICIENT_STOCK', message: 'Not enough stock.' } } })
      const {subtotal,discount,shippingFee,total}=attempt.quote
      attempt.receipt=receiptFor(body,{subtotal,discount,shippingFee,total},false);
      if(attempt.quote.lines)attempt.receipt.lines=attempt.quote.lines.map(line=>({...structuredClone(line),id:randomUUID()}));
      if (checkout.v1ReceiptLines && url.pathname.endsWith('/v1/public/orders')) {
        delete attempt.receipt.contractVersion; delete attempt.receipt.snapshotVersion
        attempt.receipt.lines = structuredClone(checkout.v1ReceiptLines)
      }
      if(attempt.quote.pricingOutcome){
        attempt.receipt.pricingOutcome=structuredClone(attempt.quote.pricingOutcome)
        if(url.pathname.endsWith('/v1/public/orders')){
          attempt.receipt.pricingOutcome.acceptedQuoteFingerprint=createHash('sha256').update('rf:v1:capability:008:'+attempt.quote.quoteFingerprint,'utf8').digest('hex')
        }
      }
      attempt.request=structuredClone(rawBody);attempt.state='committed'
      return route.fulfill({ json: { data: checkout.mode === 'malformed' ? { id: 'bad' } : attempt.receipt } })
    }
    if (url.pathname.endsWith('/v1/auth/session')) return route.fulfill({ json: { data: admin?.session ?? { authenticated: false, csrfToken: 'fixture-csrf' } } })
    if (url.pathname.endsWith('/checkout/quote') && checkout) {
      const body = route.request().postDataJSON(); checkout.quotes ??= []; checkout.quotes.push(body)
      checkout.quotePaths ??= []; checkout.quotePaths.push(url.pathname)
      if(checkout.invalidCoupon && body.couponCode)return route.fulfill({status:422,json:{error:{code:'INVALID_COUPON',message:'This coupon cannot be applied to your order.'}}})
      const lineList = body.lines ?? body.items ?? []
      const subtotal = lineList.reduce((sum, item) => sum + item.quantity * 2900, 0), shippingFee = checkout.shippingFee ?? 777
      // Explicit normalized server-response amounts support presentation tests;
      // receipts replay those issued values without recomputing a financial quote.
      const amounts=checkout.amounts??{subtotal,discount:0,shippingFee,total:subtotal+shippingFee}
      assert.deepEqual(Object.keys(amounts).sort(),['discount','shippingFee','subtotal','total'])
      const quote={contractVersion:2,idempotencyKey:randomUUID(),...amounts,currency:'PKR',shippingMethodId:'60000000-0000-4000-8000-000000000001',paymentMethods:['Cash on Delivery'],orderingEnabled:checkout.orderingEnabled!==false,quoteFingerprint:randomBytes(32).toString('hex')}
      // Explicit HTTP fixtures only; no SQL or catalog-derived pricing claim.
      if(checkout.selectedLines)quote.lines=structuredClone(checkout.selectedLines)
      if(checkout.pricingOutcome)quote.pricingOutcome={...structuredClone(checkout.pricingOutcome),acceptedQuoteFingerprint:quote.quoteFingerprint}
      issued.set(quote.idempotencyKey,{identity:quoteIdentity(body),quote,state:'active'});checkout.issuedQuotes??=[];checkout.issuedQuotes.push(quote)
      return route.fulfill({json:{data:quote}})
    }
    const fulfill = (body) => route.fulfill({ json: body, headers: { 'access-control-allow-origin': '*' } })
    if (url.pathname.endsWith('/v2/public/catalog/variant-prices')) {
      catalog.priceReads.push(url.search)
      if(catalog.priceError)return route.fulfill({status:503,json:{error:{code:'CATALOG_PRICING_UNAVAILABLE'}}})
      const requested=url.searchParams.get('ids').split(',')
      return fulfill({data:{currency:'PKR',items:catalog.variants.filter(v=>requested.includes(v.id)&&v.active&&v.available&&catalog.products.some(p=>p.id===v.product_id)).map(v=>({
        variantId:v.id,productId:v.product_id,regularPrice:Number(v.regular_price),effectivePrice:Number(v.sale_price??v.regular_price),price:Number(v.sale_price??v.regular_price),salePrice:v.sale_price==null?null:Number(v.sale_price),saleActive:v.sale_price!=null,pricingAt:new Date().toISOString(),validUntil:null,...catalog.priceOverrides[v.id],
      }))}})
    }
    if (url.hostname === 'catalog.invalid') {
      const table = url.pathname.split('/').at(-1)
      if (table === 'products') {
        await new Promise((resolve) => setTimeout(resolve, 350))
        if (catalog.productError) return route.fulfill({ status: 500, json: { message: 'Product fixture failure' } })
        return fulfill(catalog.products)
      }
      if (table === 'product_variants') {
        variantReads.push(url.search)
        if (catalog.variantError) return route.fulfill({ status: 500, json: { message: 'Variant fixture failure' } })
        return fulfill(catalog.variants.filter((variant) =>
          (url.searchParams.get('active') !== 'eq.true' || variant.active)
          && (url.searchParams.get('available') !== 'eq.true' || variant.available)))
      }
      if (table === 'categories') return fulfill([{ id: 'category', name: 'Eau de Parfum', slug: 'eau-de-parfum' }])
      if (table === 'public_site_settings') return fulfill([
        { key: 'shipping', value: { defaultShippingFee: 250, freeShippingAbove: 7000 } },
        { key: 'payments', value: [{ id: 'cod', name: 'Cash on Delivery', active: true }] },
      ])
      return fulfill([])
    }
    if (url.origin === origin && url.pathname.startsWith('/api/')) return fulfill({ data: [] })
    if (url.origin === origin) return route.continue()
    return route.abort() // Every external request is intercepted; never contacts production.
  })
  const page = await context.newPage()
  page.on('pageerror', (error) => errors.push(error.message))
  t.after(() => { assert.deepEqual(errors, []); if (!checkout) assert.deepEqual(orders, []) })
  return { page, orders, variantReads, catalog }
}

export async function storedCart(page) {
  return page.evaluate(async () => {
    const saved = JSON.parse(localStorage.getItem('royal-fusion-cart'))
    if (!saved) return saved
    // The canonical persisted cart includes a base snapshot plus durable entry deltas.
    const { useCartStore } = await import('/src/store/cartStore.ts')
    useCartStore.getState().syncFromStorage()
    const { items, selectedLineIds, lineInstances, lineAppliedUnits } = useCartStore.getState()
    return { ...saved, state: { ...saved.state, items, selectedLineIds, lineInstances, lineAppliedUnits } }
  })
}
