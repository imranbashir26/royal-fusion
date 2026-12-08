import { ArrowRight, CircleCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { CanonicalOrderReceipt } from '../types'
import { useCheckoutIntentStore } from '../store/checkoutIntentStore'
import { formatCheckoutCurrency } from '../utils/checkoutMoney'

function paymentExplanation(receipt: CanonicalOrderReceipt) {
  if (receipt.paymentMethod === 'Cash on Delivery') {
    if (receipt.paymentStatus === 'Paid') return 'Payment has been recorded for this order.'
    if (receipt.paymentStatus === 'Unpaid' && ['Pending', 'Confirmed', 'Processing', 'Shipped'].includes(receipt.status)) {
      return 'Cash on Delivery was selected. Payment is due upon delivery.'
    }
    return `Cash on Delivery was selected. Payment status: ${receipt.paymentStatus}.`
  }
  if (receipt.paymentStatus === 'Paid') return 'Your bank transfer payment has been recorded.'
  if (receipt.paymentStatus === 'Pending') return 'Your bank transfer payment is awaiting verification.'
  if (receipt.paymentStatus === 'Failed') return 'Your bank transfer payment has not been confirmed.'
  if (receipt.paymentStatus === 'Refunded') return 'The payment status for this order is Refunded.'
  return 'Bank Transfer was selected. Payment has not been recorded yet.'
}

function nextStep(receipt: CanonicalOrderReceipt) {
  if (receipt.status === 'Pending') return 'Your order has been received and is awaiting processing.'
  if (receipt.status === 'Confirmed') return 'Your order has been confirmed.'
  if (receipt.status === 'Processing') return 'Your order is being processed.'
  if (receipt.status === 'Shipped') return 'Your order has been marked as shipped.'
  if (receipt.status === 'Delivered') return 'Your order has been marked as delivered.'
  return `Your order is ${receipt.status.toLowerCase()}. Keep your order number for reference.`
}

function pricingNote(receipt: CanonicalOrderReceipt) {
  const outcome = receipt.pricingOutcome
  if (!outcome) return null
  if (outcome.couponOutcome === 'applied') return 'Coupon applied to regular prices.'
  if (outcome.couponOutcome === 'tie') return 'Totals are equal; sale pricing retained and coupon not used.'
  if (outcome.couponOutcome === 'sale_better') return 'Existing sale prices provide a lower merchandise total; coupon not used.'
  return null
}

export function CheckoutSuccessPage() {
  const { receipt, completion } = useCheckoutIntentStore()
  // Historical receipts are display-only. Mounting this route never changes a cart.
  if (!receipt || !completion) return <section className="container-lux py-16" role="status"><h1 className="font-serif text-3xl">No order confirmation is available</h1><Link to="/checkout">Return to checkout</Link></section>

  const lines = Array.isArray(receipt.lines) ? receipt.lines : []
  const note = pricingNote(receipt)

  return <>
    <section className="border-b border-soft-border/70 bg-gradient-to-b from-warm-ivory to-soft-cream/60">
      <div className="container-lux flex flex-col items-center px-4 py-12 text-center md:py-16">
        <span className="mb-5 grid h-14 w-14 place-items-center rounded-full border border-champagne/50 bg-pure-white text-royal-burgundy shadow-sm" aria-hidden="true"><CircleCheck className="h-8 w-8" strokeWidth={1.5} /></span>
        <p className="eyebrow-label mb-3">Order received</p>
        <h1 className="font-serif text-4xl font-semibold text-royal-burgundy sm:text-5xl">Thank You for Your Order!</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-taupe md:text-lg">Your order has been received successfully. Thank you for shopping with Royal Fusion.</p>
      </div>
    </section>

    <div className="container-lux max-w-5xl px-4 py-8 md:py-12">
      <section aria-label="Order information" className="rounded-2xl border border-soft-border/80 bg-pure-white p-6 shadow-xs md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-taupe">Order number</p>
        <p className="mt-2 break-all font-serif text-2xl font-semibold text-royal-burgundy sm:text-3xl">{receipt.orderNumber}</p>
        <dl className="mt-6 grid gap-5 border-t border-soft-border/70 pt-6 sm:grid-cols-3">
          <div><dt className="text-sm text-muted-taupe">Order status</dt><dd className="mt-1 font-semibold text-espresso">{receipt.status}</dd></div>
          <div><dt className="text-sm text-muted-taupe">Payment method</dt><dd className="mt-1 font-semibold text-espresso">{receipt.paymentMethod}</dd></div>
          <div><dt className="text-sm text-muted-taupe">Payment status</dt><dd className="mt-1 font-semibold text-espresso">{receipt.paymentStatus}</dd></div>
        </dl>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        <section aria-labelledby="ordered-items-title" className="rounded-2xl border border-soft-border/80 bg-pure-white p-6 shadow-xs md:p-8">
          <h2 id="ordered-items-title" className="font-serif text-2xl font-semibold text-royal-burgundy">Items Ordered</h2>
          {lines.length ? <ul aria-label="Items Ordered" className="mt-5 divide-y divide-soft-border/70">
            {lines.map((line, index) => {
              const name = typeof line.name === 'string' && line.name.trim() ? line.name.trim() : `Fragrance item ${index + 1}`
              const size = typeof line.size === 'string' && line.size.trim() ? line.size.trim() : null
              return <li key={'id' in line && typeof line.id === 'string' ? line.id : index} className="py-5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="font-semibold text-espresso">{name}{size && <span className="font-normal text-muted-taupe"> — {size}</span>} <span className="whitespace-nowrap font-normal text-muted-taupe">× {line.quantity}</span></p>
                  <p className="font-semibold text-royal-burgundy">{formatCheckoutCurrency(line.lineTotal)}</p>
                </div>
                <p className="mt-1 text-sm text-muted-taupe">Unit price: {formatCheckoutCurrency(line.unitPrice)}</p>
              </li>
            })}
          </ul> : <p className="mt-4 text-sm leading-relaxed text-muted-taupe">Item details are unavailable in this saved confirmation. Keep your order number for reference.</p>}
        </section>

        <section aria-labelledby="order-summary-title" className="rounded-2xl border border-soft-border/80 bg-pure-white p-6 shadow-xs">
          <h2 id="order-summary-title" className="font-serif text-2xl font-semibold text-royal-burgundy">Order Summary</h2>
          <dl className="mt-5 space-y-3">
            <div className="flex justify-between gap-4"><dt className="text-muted-taupe">Subtotal</dt><dd className="font-medium text-espresso">{formatCheckoutCurrency(receipt.subtotal)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted-taupe">Discount</dt><dd className="font-medium text-espresso">{formatCheckoutCurrency(receipt.discount)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted-taupe">Shipping</dt><dd className="font-medium text-espresso">{formatCheckoutCurrency(receipt.shippingFee)}</dd></div>
            <div className="flex justify-between gap-4 border-t border-soft-border/70 pt-4 text-lg"><dt className="font-semibold text-espresso">Total</dt><dd className="font-semibold text-royal-burgundy">{formatCheckoutCurrency(receipt.total)}</dd></div>
          </dl>
          {note && <div className="mt-5 border-t border-soft-border/70 pt-4 text-sm leading-relaxed text-muted-taupe">
            <p>{note}</p>
            {receipt.pricingOutcome?.appliedCouponCode && <p className="mt-1">Applied coupon: {receipt.pricingOutcome.appliedCouponCode}</p>}
          </div>}
        </section>

        <section aria-labelledby="payment-title" className="rounded-2xl border border-soft-border/80 bg-warm-ivory/70 p-6 lg:col-start-2">
          <h2 id="payment-title" className="font-serif text-xl font-semibold text-royal-burgundy">Payment</h2>
          <p className="mt-2 text-sm leading-relaxed text-espresso">{paymentExplanation(receipt)}</p>
        </section>

        <section aria-labelledby="next-steps-title" className="rounded-2xl border border-champagne/40 bg-soft-cream/50 p-6 md:p-8 lg:col-start-1 lg:row-start-2">
          <h2 id="next-steps-title" className="font-serif text-2xl font-semibold text-royal-burgundy">What Happens Next?</h2>
          <p className="mt-2 text-sm leading-relaxed text-espresso">{nextStep(receipt)} {receipt.status === 'Pending' && receipt.paymentMethod === 'Cash on Delivery' && receipt.paymentStatus === 'Unpaid' && 'Payment is due upon delivery.'}</p>
        </section>
      </div>

      <Link to="/shop" className="mt-8 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-royal-burgundy px-6 py-3 text-center font-semibold text-pure-white transition-colors hover:bg-burgundy focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-burgundy sm:w-auto">
        Continue Shopping <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  </>
}
