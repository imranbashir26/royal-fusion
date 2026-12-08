import { ShoppingBag, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { PageHeader } from '../components/common/PageHeader'
import { ProductCard } from '../components/products/ProductCard'
import { TesterPackCard } from '../components/testerPacks/TesterPackCard'
import { useCartStore } from '../store/cartStore'
import { useWishlistStore } from '../store/wishlistStore'
import { useStorefront } from '../storefront/StorefrontProvider'
import { defaultVariant } from '../services/productVariants'
import { publicTesterPacksApi, type PublicTesterPack } from '../services/publicTesterPacksApi'
import { buttonClasses } from '../utils/buttonClasses'

export function WishlistPage() {
  const { products, isLoading } = useStorefront()
  const productIds = useWishlistStore(state => state.productIds)
  const remove = useWishlistStore(state => state.remove)
  const { addItem, addFixedPack, items: cartItems } = useCartStore()
  const [packs, setPacks] = useState<PublicTesterPack[]>([])
  const [packsLoading, setPacksLoading] = useState(false)
  const [packsError, setPacksError] = useState(false)
  const needsPacks = productIds.some(id => !products.some(product => product.id === id))
  useEffect(() => {
    if (!needsPacks) { setPacksLoading(false); setPacksError(false); return }
    let active = true
    setPacksLoading(true); setPacksError(false)
    publicTesterPacksApi.listAll().then(rows => { if (active) setPacks(rows) })
      .catch(() => { if (active) setPacksError(true) })
      .finally(() => { if (active) setPacksLoading(false) })
    return () => { active = false }
  }, [needsPacks])
  const wishlistProducts = products.filter(product => productIds.includes(product.id))
  const wishlistPacks = packs.filter(pack => productIds.includes(pack.id))
  const removeButton = (id: string, name: string) => <button type="button"
    aria-label={`Remove ${name} from saved fragrances`} className={buttonClasses({ variant: 'ghost', className: 'w-full' })}
    onClick={() => remove(id)}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove</button>
  return <>
    <PageHeader description="Your saved Royal Fusion perfumes, attars, and gift ideas." eyebrow="Wishlist" title="Saved Fragrances" />
    <section className="container-lux py-12">
      {(isLoading || packsLoading) && <p role="status">Loading saved fragrances...</p>}
      {packsError && <p role="status">Some saved discovery packs could not be loaded. Your saved items are unchanged.</p>}
      {!isLoading && !packsLoading && !packsError && !wishlistProducts.length && !wishlistPacks.length &&
        <EmptyState actionLabel="Browse Perfumes" actionTo="/shop" description="Tap the heart on any product to build your Royal Fusion wishlist." title="No saved fragrances" />}
      <div className="grid auto-rows-fr gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {wishlistProducts.map(product => {
          const variant = defaultVariant(product)
          const inCart = cartItems.filter(item => item.variantId === variant?.id).reduce((total, item) => total + item.quantity, 0)
          const canAdd = Boolean(variant && inCart < Math.min(99, variant.stockQuantity))
          return <ProductCard key={product.id} product={product} actions={<div className="space-y-1">
            <Button className="w-full" disabled={!canAdd} onClick={() => {
              if (variant && canAdd && addItem(product, variant.id)) remove(product.id)
            }}><ShoppingBag className="h-4 w-4" aria-hidden="true" />Move to Cart</Button>
            {removeButton(product.id, product.name)}
          </div>} />
        })}
        {wishlistPacks.map(pack => <div key={pack.id} className="flex h-full flex-col">
          <TesterPackCard pack={pack} className="flex-1" savedView />
          {pack.mode === 'fixed' ? <Button disabled={!pack.available || cartItems.filter(item => item.kind === 'fixed_tester_pack' && item.packId === pack.id).reduce((sum, item) => sum + item.quantity, 0) >= (pack.availablePackCount ?? 0)} onClick={() => {
            if (addFixedPack(pack)) remove(pack.id)
          }}>Move to Cart</Button> : <Link className={buttonClasses({})} to={`/discovery-packs/${pack.slug || pack.id}`}>Choose Testers</Link>}
          {removeButton(pack.id, pack.name)}
        </div>)}
      </div>
    </section>
  </>
}
