import { useCartTesterPacks } from '../../storefront/useCartTesterPacks'
import { resolveCartItem } from '../../services/productVariants'
import { AnimatePresence, motion } from 'framer-motion'
import { ShoppingBag, Trash2, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCartStore } from '../../store/cartStore'
import { useStorefront } from '../../storefront/StorefrontProvider'
import { buttonClasses } from '../../utils/buttonClasses'
import { formatCheckoutCurrency as formatCurrency } from '../../utils/checkoutMoney'
import { QuantityStepper } from '../common/QuantityStepper'
import { ProductBottle } from '../products/ProductBottle'
import { useRef } from 'react'
import { useDialogFocus } from '../../hooks/useDialogFocus'

export function CartDrawer() {
  const { products } = useStorefront()
  const {
    isCartOpen,
    closeCart,
    items,
    selectedLineIds,
    removeItem,
    setAllItemsSelected,
    toggleItemSelection,
    updateQuantity,
  } = useCartStore()
  const dialog = useRef<HTMLElement>(null)
  useDialogFocus(isCartOpen, dialog, closeCart)
  const { testerPacks, packsLoading, packsError, refreshPacks } = useCartTesterPacks(isCartOpen ? items : [])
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
  const allSelected =
    enrichedItems.length > 0 && enrichedItems.every((item) => selectedLineIdSet.has(item.lineId))

  return (
    <AnimatePresence>
      {isCartOpen && (
        <motion.aside
          ref={dialog}
          aria-label="Cart drawer"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-brownroyal/45 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeCart}
        >
          <motion.div
            className="ml-auto flex h-[100dvh] w-full max-w-md flex-col bg-ivory shadow-2xl"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-champagne/25 px-5 py-4">
              <div>
                <p className="font-serif text-2xl font-semibold text-burgundy">Royal Cart</p>
                <p className="text-sm text-brownroyal/60">
                  {selectedItems.length} of {enrichedItems.length} items selected
                </p>
              </div>
              <button
                aria-label="Close cart"
                className="grid h-10 w-10 place-items-center rounded-full bg-champagne/12 text-brownroyal"
                onClick={closeCart}
                type="button"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="luxury-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
              {enrichedItems.length === 0 ? (
                <div className="grid h-full place-items-center text-center">
                  <div>
                    <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-full bg-champagne/18 text-oldgold">
                      <ShoppingBag className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <p className="font-serif text-3xl font-semibold text-burgundy">Your cart is empty</p>
                    <p className="mt-2 text-brownroyal/65">Add a royal fragrance to begin checkout.</p>
                    <Link className={buttonClasses({ className: 'mt-6' })} onClick={closeCart} to="/shop">
                      Shop Collection
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-champagne/25 bg-marble/70 px-4 py-3 font-semibold text-brownroyal">
                    <input
                      checked={allSelected}
                      className="h-5 w-5 accent-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oldgold focus-visible:ring-offset-2"
                      onChange={(event) => setAllItemsSelected(event.target.checked)}
                      type="checkbox"
                    />
                    Select All
                  </label>
                  {enrichedItems.map((item) => (
                    <div
                      className="rounded-lg border border-champagne/25 bg-marble/70 p-4"
                      key={item.lineId}
                    >
                      <div className="flex gap-3">
                        <label className="flex shrink-0 cursor-pointer items-start pt-2">
                          <input
                            checked={selectedLineIdSet.has(item.lineId)}
                            className="h-5 w-5 accent-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oldgold focus-visible:ring-offset-2"
                            onChange={() => toggleItemSelection(item.lineId)}
                            type="checkbox"
                          />
                          <span className="sr-only">Select {item.product.name}, {item.size}</span>
                        </label>
                        <div className="w-24 shrink-0 rounded-lg bg-cream">
                          <ProductBottle
                            compact
                            className="h-28 w-24"
                            name={item.product.name}
                            tone={item.product.image}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex justify-between gap-3">
                            <div>
                              <p className="font-serif text-xl font-semibold text-burgundy">
                                {item.product.name}
                              </p>
                              <p className="text-sm text-brownroyal/60">{item.size}</p>
                              {item.kind === 'configurable_tester_pack' && item.selections && (
                                <p className="mt-1 text-xs text-brownroyal/70">
                                  Included: {item.selections.map((s) => `${s.quantityPerPack}x ${s.testerName ?? s.variantId.slice(0, 8)}`).join(', ')}
                                </p>
                              )}
                              {item.variant && <p className="mt-1 text-xs text-brownroyal/60">{item.variant.stockQuantity} in stock</p>}
                              {item.message && <p className="mt-2 text-sm text-burgundy" role="status">{item.message}</p>}
                            </div>
                            <button
                              aria-label={`Remove ${item.product.name}`}
                              className="grid h-9 w-9 place-items-center rounded-full text-brownroyal/60 transition hover:bg-burgundy/8 hover:text-burgundy"
                              onClick={() => removeItem(item.lineId)}
                              type="button"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="mt-4 flex items-center justify-between gap-3">
                            <QuantityStepper
                              disabled={item.kind === 'fixed_tester_pack' || item.kind === 'configurable_tester_pack' ? item.maxQuantity < 1 : !item.eligible}
                              max={item.maxQuantity}
                              onChange={(value) => updateQuantity(item.lineId, value, products, testerPacks)}
                              value={item.quantity}
                            />
                            <p className="font-extrabold text-brownroyal">
                              {item.lineAmount === null ? (item.eligible ? 'Quoted at checkout' : 'Unavailable') : formatCurrency(item.lineAmount)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {enrichedItems.length > 0 && (
              <div className="shrink-0 border-t border-champagne/25 bg-marble p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                <div className="mb-4 flex items-center justify-between">
                  <span className="text-brownroyal/70">{hasPacks ? 'Catalog estimate' : 'Selected subtotal'}</span>
                  <span className="text-xl font-extrabold text-burgundy">{selectedItems.some(item => item.lineAmount === null) ? 'Quoted at checkout' : formatCurrency(subtotal)}</span>
                </div>
                {hasPacks && <p className="my-3 text-sm text-burgundy" role="status">{packsLoading ? 'Checking discovery pack availability...' : packsError || 'Final pack prices, discounts, shipping and totals are confirmed by the checkout quote.'}{packsError && <button type="button" className="ml-2 underline" onClick={refreshPacks}>Retry</button>}</p>}
                {(selectedItems.length === 0 || invalidSelection) && (
                  <p className="mb-4 text-sm font-semibold text-burgundy" role="status">
                    {invalidSelection ? 'Adjust or deselect unavailable items to continue.' : 'Select at least one product to continue.'}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <Link
                    className={buttonClasses({ variant: 'outline' })}
                    onClick={closeCart}
                    to="/cart"
                  >
                    View Cart
                  </Link>
                  {selectedItems.length > 0 && !invalidSelection ? (
                    <Link className={buttonClasses({})} onClick={closeCart} to="/checkout">
                      Checkout
                    </Link>
                  ) : (
                    <button className={buttonClasses({})} disabled type="button">
                      Checkout
                    </button>
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
