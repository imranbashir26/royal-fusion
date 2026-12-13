import { Heart, RotateCcw, ShieldCheck, ShoppingBag, Star, Truck, Zap } from 'lucide-react'
import type { ReactElement } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { QuantityStepper } from '../components/common/QuantityStepper'
import { RatingStars } from '../components/common/RatingStars'
import { SectionHeading } from '../components/common/SectionHeading'
import { ProductMediaGallery } from '../components/products/ProductMediaGallery'
import { ProductGrid } from '../components/products/ProductGrid'
import { ProductReviewForm } from '../components/products/ProductReviewForm'
import { collectionNamesForProduct } from '../services/productionMappers'
import { defaultVariant, isVariantEligible, selectedProductVariant } from '../services/productVariants'
import {ProductPrice} from '../components/products/ProductPrice'
import { primaryProductBadge } from '../services/productBadges'
import { relatedProductsFor } from '../services/relatedProducts'
import { shippingDisplayMessage } from '../services/shippingDisplay'
import { useCartStore } from '../store/cartStore'
import { useWishlistStore } from '../store/wishlistStore'
import { useStorefront } from '../storefront/StorefrontProvider'
import { buttonClasses } from '../utils/buttonClasses'
import { cn } from '../utils/cn'

export function ProductDetailsPage() {
  const { products, reviews, collections = [], shipping, isLoading, catalogError } = useStorefront()
  const { slug } = useParams()
  const navigate = useNavigate()
  const product = products.find((item) => item.slug === slug)
  const addItem = useCartStore((state) => state.addItem)
  const toggleWishlist = useWishlistStore((state) => state.toggle)
  const isWishlisted = useWishlistStore((state) => (product ? state.has(product.id) : false))

  const [selectedVariantId, setSelectedVariantId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [cartMessage, setCartMessage] = useState('')
  const previousIdentity = useRef('')
  const cartItems = useCartStore((state) => state.items)

  const selectedVariant = selectedProductVariant(product, selectedVariantId)
  const alreadyInCart = cartItems.filter((item) => item.variantId === selectedVariant?.id)
    .reduce((total, item) => total + item.quantity, 0)
  const maxQuantity = Math.max(0, Math.min(99, (selectedVariant?.stockQuantity ?? 0) - alreadyInCart))
  const canAdd = isVariantEligible(selectedVariant, quantity) && quantity <= maxQuantity

  useEffect(() => {
    const identity = JSON.stringify([slug, product?.id])
    const changed = previousIdentity.current !== identity
    previousIdentity.current = identity
    setSelectedVariantId((current) => changed
      ? product ? defaultVariant(product)?.id ?? '' : ''
      : selectedProductVariant(product, current)?.id ?? '')
    if (changed) {
      setQuantity(1)
      setCartMessage('')
    }
  }, [product, slug])

  useEffect(() => {
    setQuantity((current) => Math.max(1, Math.min(current, maxQuantity)))
  }, [selectedVariant?.id, maxQuantity])
  const collectionNames = product ? collectionNamesForProduct(collections, product.id) : []
  const productReviews = product ? reviews.filter((review) => review.productId === product.id) : []

  const relatedProducts = useMemo(() => {
    if (!product) return []
    return relatedProductsFor(product, products)
  }, [product, products])

  if (isLoading && !product) {
    return <section className="container-lux py-16" role="status">Loading fragrance...</section>
  }

  if (!product) {
    return (
      <section className="container-lux py-16">
        <EmptyState
          description={catalogError ?? 'The fragrance you are looking for is not currently available.'}
          title="Fragrance not found"
        />
      </section>
    )
  }

  const handleAddToCart = () => {
    if (!selectedVariant || !canAdd || !addItem(product, selectedVariant.id, quantity)) {
      setCartMessage('This size or quantity is unavailable. Please check your cart.')
      return false
    }
    setCartMessage('')
    return true
  }
  const handleBuyNow = () => {
    if (handleAddToCart()) navigate('/checkout')
  }
  const badge = primaryProductBadge(product)
  const occasion = product.occasion.join(', ')
  const hasSpecifications = Boolean(product.longevity || product.sillage || occasion)

  return (
    <>
      <section className="container-lux grid min-w-0 gap-10 py-10 md:py-14 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1fr)] lg:items-stretch">
        <div className="min-w-0">
          <div className="mx-auto flex w-full max-w-[590px] flex-col lg:h-full">
            <ProductMediaGallery identityKey={product.id} name={product.name} main={product.image} gallery={product.gallery} videos={product.videos} />
            <div className="pt-8 lg:mt-auto">
              <div className="rounded-lg border border-champagne/25 bg-ivory/88 p-5 sm:p-6">
                <h2 className="font-serif text-2xl font-semibold text-burgundy sm:text-3xl">Fragrance Notes</h2>
                <div className="mt-5 grid grid-cols-3 gap-3 sm:gap-5">
                  <NoteList title="Top" notes={product.notes.top} />
                  <NoteList title="Middle" notes={product.notes.middle} />
                  <NoteList title="Base" notes={product.notes.base} />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex min-w-0 flex-col">
          {collectionNames.length > 0 && (
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-oldgold">{collectionNames.join(' · ')}</p>
          )}
          <h1 className="mt-3 font-serif text-5xl font-bold leading-none text-burgundy md:text-7xl">
            {product.name}
          </h1>
          <p className="mt-5 text-lg leading-8 text-brownroyal/74">{product.description}</p>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <RatingStars count={product.reviewCount} rating={product.rating} />
            {badge && <span className="rounded-full bg-champagne/18 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-oldgold">{badge}</span>}
            <span className="rounded-full bg-burgundy/8 px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-burgundy">
              {selectedVariant?.stockQuantity ?? 0} in stock
            </span>
          </div>

          <div className="mt-7 flex items-end gap-3">
            <div className="text-3xl font-extrabold text-brownroyal"><ProductPrice product={product} variant={selectedVariant ?? product.variants?.find(v => v.id === selectedVariantId)} /></div>
          </div>

          <div className="mt-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.2em] text-oldgold">Select Size</h2>
            <div className="flex flex-wrap gap-3">
              {(product.variants ?? []).map((option) => (
                <button
                  className={cn(
                    'rounded-full border px-5 py-3 text-sm font-bold transition',
                    selectedVariant?.id === option.id
                      ? 'border-burgundy bg-burgundy text-ivory'
                      : 'border-champagne/35 bg-ivory text-brownroyal hover:border-oldgold',
                  )}
                  key={option.id}
                  disabled={!isVariantEligible(option)}
                  onClick={() => { setSelectedVariantId(option.id); setQuantity(1); setCartMessage('') }}
                  type="button"
                >
                  {option.optionValue}
                </button>
              ))}
            </div>
            {!selectedVariant && <p className="mt-3 text-sm text-burgundy" role="status">This fragrance is currently unavailable.</p>}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <QuantityStepper onChange={setQuantity} value={quantity} max={maxQuantity} disabled={maxQuantity < 1} />
            <Button disabled={!canAdd} onClick={handleAddToCart} size="lg">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              Add to Cart
            </Button>
            <Button disabled={!canAdd} onClick={handleBuyNow} size="lg" variant="secondary">
              <Zap className="h-5 w-5" aria-hidden="true" />
              Buy Now
            </Button>
            <button
              className={buttonClasses({ variant: isWishlisted ? 'primary' : 'outline', size: 'lg' })}
              onClick={() => toggleWishlist(product.id)}
              type="button"
            >
              <Heart className={cn('h-5 w-5', isWishlisted && 'fill-current')} aria-hidden="true" />
              Wishlist
            </button>
          </div>

          {cartMessage && <p className="mt-3 text-sm text-burgundy" role="alert">{cartMessage}</p>}

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <InfoCard icon={<Truck />} title="Shipping" text={shippingDisplayMessage(shipping)} />
            <InfoCard icon={<RotateCcw />} title="Returns" text="See our Returns, Refunds & Exchanges Policy for eligibility and conditions." />
            <InfoCard icon={<ShieldCheck />} title="Payments" text="Cash on Delivery and bank transfer." />
          </div>

          {hasSpecifications && <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-auto lg:pt-10 xl:grid-cols-3">
            {product.longevity && <Spec title="Longevity" value={product.longevity} />}
            {product.sillage && <Spec title="Sillage" value={product.sillage} />}
            {occasion && <Spec title="Occasion" value={occasion} />}
          </div>}
        </div>
      </section>

      <section className="border-y border-champagne/20 bg-gradient-to-b from-marble/75 to-cream/70 py-16 md:py-20">
        <div className="container-lux">
          <div className="mb-9 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.24em] text-oldgold">Reviews</p>
            <h2 className="mt-3 font-serif text-4xl font-semibold text-burgundy md:text-5xl">Customer Impressions</h2>
            <p className="mt-3 text-base leading-7 text-brownroyal/70">Thoughts shared by customers about this fragrance.</p>
          </div>
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(340px,0.88fr)] lg:gap-10">
            <div className="min-w-0 space-y-5">
              {productReviews.length > 0 ? (
                <>
                  {product.rating !== null && <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-champagne/30 bg-ivory p-6 shadow-sm">
                    <span className="font-serif text-5xl font-semibold leading-none text-burgundy">{product.rating.toFixed(1)}</span>
                    <div>
                      <RatingStars rating={product.rating} count={product.reviewCount} />
                      <p className="mt-1 text-sm text-brownroyal/65">From {productReviews.length} approved {productReviews.length === 1 ? 'review' : 'reviews'}</p>
                    </div>
                  </div>}
                  <div className="space-y-4">
                    {productReviews.map((review) => (
                      <article className="rounded-2xl border border-champagne/30 bg-ivory p-6 shadow-sm sm:p-7" key={review.id}>
                        <RatingStars rating={review.rating} />
                        <blockquote className="mt-4 text-base leading-8 text-brownroyal/80">“{review.text}”</blockquote>
                        <div className="mt-5 border-t border-champagne/25 pt-4">
                          <p className="font-serif text-xl font-semibold text-burgundy">{review.name}</p>
                          {review.city && <p className="mt-0.5 text-sm text-brownroyal/55">{review.city}</p>}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-champagne/30 bg-ivory px-6 py-12 text-center shadow-sm sm:px-10">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-champagne/15 text-oldgold"><Star aria-hidden="true" className="h-7 w-7" /></div>
                  <h3 className="mt-5 font-serif text-2xl font-semibold text-burgundy">No impressions yet</h3>
                  <p className="mx-auto mt-2 max-w-sm text-sm leading-7 text-brownroyal/65">Be the first to share your experience with this fragrance. Reviews appear after moderation.</p>
                </div>
              )}
            </div>
            <ProductReviewForm key={product.id} productId={product.id} />
          </div>
        </div>
      </section>

      {relatedProducts.length > 0 && (
        <section className="container-lux py-14">
          <SectionHeading
            description={`More ${product.scentFamily.toLowerCase()} fragrances from the Royal Fusion catalog.`}
            eyebrow="Related Products"
            title="Complete the Ritual"
          />
          <ProductGrid products={relatedProducts} />
        </section>
      )}
    </>
  )
}

function InfoCard({ icon, title, text }: { icon: ReactElement; title: string; text: string }) {
  return (
    <div className="rounded-lg border border-champagne/25 bg-ivory/86 p-4">
      <div className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-champagne/16 text-oldgold">
        {icon}
      </div>
      <h3 className="font-serif text-2xl font-semibold text-burgundy">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-brownroyal/65">{text}</p>
    </div>
  )
}

function Spec({ title, value }: { title: string; value: string }) {
  return (
    <div className="rounded-lg border border-champagne/25 bg-marble/75 p-4">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-oldgold">{title}</p>
      <p className="mt-2 font-semibold text-brownroyal">{value}</p>
    </div>
  )
}

function NoteList({ title, notes }: { title: string; notes: string[] }) {
  return (
    <div>
      <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-oldgold">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-brownroyal/72">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </div>
  )
}
