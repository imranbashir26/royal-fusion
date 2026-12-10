import { useCartTesterPacks } from '../storefront/useCartTesterPacks'
import { resolveCartItem } from '../services/productVariants'
import {ProductPrice} from '../components/products/ProductPrice'
import { ShoppingBag, Trash2 } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { EmptyState } from '../components/common/EmptyState'
import { PageHeader } from '../components/common/PageHeader'
import { QuantityStepper } from '../components/common/QuantityStepper'
import { CartProductImage } from '../components/products/CartProductImage'
import { useCartStore } from '../store/cartStore'
import { useStorefront } from '../storefront/StorefrontProvider'
import { buttonClasses } from '../utils/buttonClasses'
import { formatCheckoutCurrency as formatCurrency } from '../utils/checkoutMoney'

export function CartPage() {
  const location = useLocation()
  const { products } = useStorefront()
  const {
    items,
    selectedLineIds,
    removeItem,
    setAllItemsSelected,
    toggleItemSelection,
    updateQuantity,
  } = useCartStore()
  const { testerPacks, packsLoading, packsError, refreshPacks } = useCartTesterPacks(items)
  const hasPacks = items.some(item => item.kind === 'fixed_tester_pack' || item.kind === 'configurable_tester_pack')
  const selectedLineIdSet = new Set(selectedLineIds)
  const enrichedItems = items
    .map((item) => resolveCartItem(item, products, testerPacks))

  const selectedItems = enrichedItems.filter((item) => selectedLineIdSet.has(item.lineId) && item.eligible)
  const invalidSelection = enrichedItems.some((item) => selectedLineIdSet.has(item.lineId) && !item.eligible)
  const subtotal = selectedItems.reduce(
    (total, item) => total + Math.round(item.unitPrice * 100) * item.quantity,
    0,
  ) / 100
  const selectedQuantity = selectedItems.reduce((total, item) => total + item.quantity, 0)
  const allSelected =
    enrichedItems.length > 0 && enrichedItems.every((item) => selectedLineIdSet.has(item.lineId))
  const selectionMessage = invalidSelection ? 'Adjust or deselect unavailable items to continue.' : selectedItems.length === 0
    ? (location.state as { cartMessage?: string } | null)?.cartMessage ??
      'Select at least one product to continue.'
    : ''

  if (enrichedItems.length === 0) {
    return (
      <>
        <PageHeader
          description="Your selected perfumes, attars, and gift sets will appear here."
          eyebrow="Cart"
          title="Royal Cart"
        />
        <section className="container-lux py-12">
          <EmptyState
            description="Your cart is waiting for its first Royal Fusion fragrance."
            title="No items in cart"
          />
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader
        description="Review your selected fragrance sizes and quantities before checkout."
        eyebrow="Cart"
        title="Royal Cart"
      />
      <section className="container-lux grid grid-cols-1 gap-8 py-12 md:py-16 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-champagne/25 bg-ivory/88 px-4 py-3">
            <label className="inline-flex cursor-pointer items-center gap-3 font-semibold text-brownroyal">
              <input
                checked={allSelected}
                className="h-5 w-5 accent-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oldgold focus-visible:ring-offset-2"
                onChange={(event) => setAllItemsSelected(event.target.checked)}
                type="checkbox"
              />
              Select All
            </label>
            <p className="text-sm font-semibold text-brownroyal/65">
              {selectedItems.length} of {enrichedItems.length} items selected
            </p>
          </div>
          {enrichedItems.map((item) => (
            <article
              className="rounded-lg border border-champagne/25 bg-ivory/88 p-4 shadow-sm"
              key={item.lineId}
            >
              <div className="flex gap-4">
                <label className="flex shrink-0 cursor-pointer items-start pt-2">
                  <input
                    checked={selectedLineIdSet.has(item.lineId)}
                    className="h-5 w-5 accent-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oldgold focus-visible:ring-offset-2"
                    onChange={() => toggleItemSelection(item.lineId)}
                    type="checkbox"
                  />
                  <span className="sr-only">Select {item.product.name}, {item.size}</span>
                </label>
                <div className="grid min-w-0 flex-1 grid-cols-1 gap-5 md:grid-cols-[130px_minmax(0,1fr)_auto] md:items-center">
                  <CartProductImage name={item.product.name}
                    image={products.find(product => product.id === item.productId)?.cardImage || item.product.image}
                    background={products.find(product => product.id === item.productId)?.cardBackgroundColor} />
                  <div>
                    <Link to={item.kind === 'fixed_tester_pack' || item.kind === 'configurable_tester_pack' ? `/discovery-packs/${item.packId}` : item.product.slug ? `/product/${item.product.slug}` : '/shop'}>
                      <h2 className="font-serif text-3xl font-semibold text-burgundy">{item.product.name}</h2>
                    </Link>
                    <p className="mt-1 text-sm text-brownroyal/60">{item.size}</p>
                    {item.variant && <p className="mt-1 text-xs text-brownroyal/60">{item.variant.stockQuantity} in stock</p>}
                    {item.kind === 'configurable_tester_pack' && item.selections && (
                      <p className="mt-1 text-xs text-brownroyal/70">
                        Included: {item.selections.map((s) => `${s.quantityPerPack}x ${s.testerName ?? s.variantId.slice(0, 8)}`).join(', ')}
                      </p>
                    )}
                    {item.message && <p className="mt-2 text-sm text-burgundy" role="status">{item.message}</p>}
                    <p className="mt-3 font-bold text-brownroyal">{item.lineAmount === null ? (item.eligible ? 'Quoted at checkout' : 'Unavailable') : (item.kind ? formatCurrency(item.unitPrice) : <ProductPrice product={products.find(p => p.id === item.productId)!} variant={item.variant} />)}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 md:flex-col md:items-end">
                    <QuantityStepper
                      disabled={item.kind === 'fixed_tester_pack' || item.kind === 'configurable_tester_pack' ? item.maxQuantity < 1 : !item.eligible}
                      max={item.maxQuantity}
                      onChange={(value) => updateQuantity(item.lineId, value, products, testerPacks)}
                      value={item.quantity}
                    />
                    <button
                      aria-label={`Remove ${item.product.name}`}
                      className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-bold text-burgundy transition hover:bg-burgundy/8"
                      onClick={() => removeItem(item.lineId)}
                      type="button"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
        <aside className="h-fit rounded-lg border border-champagne/25 bg-ivory/90 p-6 shadow-xl shadow-brownroyal/10 lg:sticky lg:top-24">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-full bg-champagne/18 text-oldgold">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="font-serif text-3xl font-semibold text-burgundy">Order Summary</h2>
          </div>
          <div className="space-y-3 border-y border-champagne/25 py-4 text-sm text-brownroyal/70">
            <div className="flex justify-between">
              <span>Selected quantity</span>
              <span>{selectedQuantity}</span>
            </div>
            <div className="flex justify-between">
              <span>{hasPacks ? 'Catalog estimate' : 'Subtotal'}</span>
              <span>{selectedItems.some(item => item.lineAmount === null) ? 'Quoted at checkout' : formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>Shipping</span>
              <span>Calculated at checkout</span>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-between">
            <span className="font-bold text-brownroyal">{hasPacks ? 'Estimated merchandise' : 'Total'}</span>
            <span className="text-2xl font-extrabold text-burgundy">{selectedItems.some(item => item.lineAmount === null) ? 'Quoted at checkout' : formatCurrency(subtotal)}</span>
          </div>
          {hasPacks && <p className="my-3 text-sm text-burgundy" role="status">{packsLoading ? 'Checking discovery pack availability...' : packsError || 'Final pack prices, discounts, shipping and totals are confirmed by the checkout quote.'}{packsError && <button type="button" className="ml-2 underline" onClick={refreshPacks}>Retry</button>}</p>}
          {selectionMessage && (
            <p className="mt-4 text-sm font-semibold text-burgundy" role="status">
              {selectionMessage}
            </p>
          )}
          {selectedItems.length > 0 && !invalidSelection ? (
            <Link className={buttonClasses({ className: 'mt-6 w-full' })} to="/checkout">
              Proceed to Checkout
            </Link>
          ) : (
            <button className={buttonClasses({ className: 'mt-6 w-full' })} disabled type="button">
              Proceed to Checkout
            </button>
          )}
        </aside>
      </section>
    </>
  )
}
