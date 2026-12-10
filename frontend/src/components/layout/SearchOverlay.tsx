import { AnimatePresence, motion } from 'framer-motion'
import { Search, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { productMatchesSearch } from '../../services/productSearch'
import { useStorefront } from '../../storefront/StorefrontProvider'
import { cn } from '../../utils/cn'
import {ProductPrice} from '../products/ProductPrice'
import { ProductBottle } from '../products/ProductBottle'
import { useDialogFocus } from '../../hooks/useDialogFocus'

interface SearchOverlayProps {
  isOpen: boolean
  onClose: () => void
}

export function SearchOverlay({ isOpen, onClose }: SearchOverlayProps) {
  const { products, collections = [] } = useStorefront()
  const [query, setQuery] = useState('')
  const dialog = useRef<HTMLDivElement>(null)
  useDialogFocus(isOpen, dialog, onClose)

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return products.slice(0, 4)
    return products.filter((product) => productMatchesSearch(product, collections, normalized))
  }, [products, collections, query])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-label="Search fragrances"
          className="fixed inset-0 z-50 flex items-start justify-center bg-brownroyal/45 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="mt-2 flex max-h-[calc(100dvh-3rem)] min-w-0 w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-champagne/35 bg-ivory shadow-2xl sm:mt-8 sm:max-h-[calc(100dvh-5rem)]"
            initial={{ y: 24, scale: 0.98, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 18, scale: 0.98, opacity: 0 }}
            transition={{ duration: 0.28 }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-center gap-3 border-b border-champagne/25 px-4 py-3">
              <Search className="h-5 w-5 shrink-0 text-oldgold" aria-hidden="true" />
              <input
                aria-label="Search fragrances"
                className="h-12 min-w-0 flex-1 bg-transparent text-base font-semibold text-burgundy outline-none placeholder:text-brownroyal/45 sm:text-lg"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search perfumes, attars, notes..."
                value={query}
              />
              <button
                aria-label="Close search"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-champagne/12 text-brownroyal"
                onClick={onClose}
                type="button"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="luxury-scrollbar min-h-0 overflow-y-auto overscroll-contain p-4">
              <div className={cn('grid gap-3', results.length > 0 && 'sm:grid-cols-2')}>
                {results.map((product) => (
                  <Link
                    className="flex gap-4 rounded-lg border border-champagne/20 bg-marble/70 p-3 transition hover:border-champagne/55 hover:bg-cream/80"
                    key={product.id}
                    onClick={onClose}
                    to={`/product/${product.slug}`}
                  >
                    <div className="w-24 shrink-0 rounded-lg bg-gradient-to-br from-cream to-ivory">
                      <ProductBottle compact className="h-28 w-24" name={product.name} tone={product.image} />
                    </div>
                    <div className="min-w-0 py-1">
                      <p className="font-serif text-xl font-semibold text-burgundy">{product.name}</p>
                      <p className="mt-1 text-sm text-brownroyal/65">{product.shortDescription}</p>
                      <p className="mt-2 text-sm font-extrabold text-brownroyal">
                        <ProductPrice product={product} />
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
              {results.length === 0 && (
                <div className="py-12 text-center">
                  <p className="font-serif text-3xl font-semibold text-burgundy">No fragrance found</p>
                  <p className="mt-2 text-brownroyal/65">Try oud, floral, citrus, woody, or attar.</p>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
