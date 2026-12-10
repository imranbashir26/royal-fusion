import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { EmptyState } from '../components/common/EmptyState'
import { PageHeader } from '../components/common/PageHeader'
import { ProductGrid } from '../components/products/ProductGrid'
import { scentNotes } from '../data/scentNotes'
import { catalogRouteCategory, compareNewArrivals, highlightFilterFromParams, matchesCatalogFacets, type HighlightFilter } from '../services/catalogFacets'
import { collectionProductIdsForSlug } from '../services/productionMappers'
import {productDisplayPrice} from '../services/productVariants'
import { useStorefront } from '../storefront/StorefrontProvider'
import { cn } from '../utils/cn'
import { formatCurrency } from '../utils/format'
import { useDialogFocus } from '../hooks/useDialogFocus'

const sortOptions = [
  'Featured',
  'Best Selling',
  'Price Low to High',
  'Price High to Low',
  'New Arrivals',
]

const genders = ['Men', 'Women', 'Unisex']
const scentFamilies = [...new Set(['All', ...scentNotes.map((note) => note.name), 'Oud', 'Fresh', 'Spicy', 'Sweet'])]

export function ShopPage() {
  const { products, categories, collections = [] } = useStorefront()
  const [searchParams, setSearchParams] = useSearchParams()
  const collectionSlug = searchParams.get('collection')
  const query = searchParams.get('q') ?? ''
  const category = catalogRouteCategory(searchParams.get('category'))
  const gender = searchParams.get('gender') ?? 'All'
  const scent = searchParams.get('scent') ?? 'All'
  const requestedPrice = searchParams.get('maxPrice')
  const maxPrice = requestedPrice !== null && Number.isFinite(Number(requestedPrice))
    ? Math.max(0, Math.min(7000, Number(requestedPrice)))
    : 7000
  const highlight = highlightFilterFromParams(searchParams)
  const requestedSort = searchParams.get('sort')
  const sort = requestedSort && sortOptions.includes(requestedSort)
    ? requestedSort
    : highlight === 'best'
      ? 'Best Selling'
      : highlight === 'new'
        ? 'New Arrivals'
        : 'Featured'
  const [isFilterOpen, setIsFilterOpen] = useState(false)
  const filterDialog = useRef<HTMLElement>(null)
  useDialogFocus(isFilterOpen, filterDialog, () => setIsFilterOpen(false), undefined, '(min-width: 1024px)')

  const updateFilter = (key: string, value: string | null, replace = true) => {
    const next = new URLSearchParams(searchParams)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setSearchParams(next, { replace })
  }

  const updateHighlight = (value: HighlightFilter) => {
    const next = new URLSearchParams(searchParams)
    next.delete('best')
    next.delete('new')
    next.delete('rating')
    if (value === 'best') next.set('best', 'true')
    if (value === 'new') next.set('new', 'true')
    if (value === 'rating') next.set('rating', '4.8')
    setSearchParams(next, { replace: true })
  }

  const categoryOptions = useMemo(() => {
    const seen = new Set<string>()
    return categories.flatMap((item) => {
      const slug = catalogRouteCategory(item.slug || item.name)
      if (seen.has(slug)) return []
      seen.add(slug)
      return [{ slug, name: slug === 'perfumes' ? 'Perfumes' : item.name }]
    })
  }, [categories])

  const categoryCounts = useMemo(() => Object.fromEntries(categoryOptions.map(({ slug }) => [
    slug, products.filter((product) => matchesCatalogFacets(product, { category: slug, gender: 'All', highlight: 'none', attarsOnly: false })).length,
  ])), [categoryOptions, products])

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const assignedIds = collectionSlug ? collectionProductIdsForSlug(collections, collectionSlug) : null
    const result = products.filter((product) => {
      const matchesSearch =
        !normalized ||
        [product.name, product.category, product.scentFamily, product.shortDescription]
          .join(' ')
          .toLowerCase()
          .includes(normalized)

      return (
        (!assignedIds || assignedIds.has(product.id)) &&
        matchesSearch &&
        matchesCatalogFacets(product, { category, gender, highlight, attarsOnly: false }) &&
        (scent === 'All' || product.scentFamily === scent) &&
        (productDisplayPrice(product) === null || productDisplayPrice(product)! <= maxPrice)
      )
    })

    return result.sort((a, b) => {
      if (sort === 'Best Selling') return Number(b.isBestSeller) - Number(a.isBestSeller)
      if (sort === 'Price Low to High' || sort === 'Price High to Low') {
        const first = productDisplayPrice(a), second = productDisplayPrice(b)
        if (first === null) return second === null ? 0 : 1
        if (second === null) return -1
        return sort === 'Price Low to High' ? first - second : second - first
      }
      if (sort === 'New Arrivals') return compareNewArrivals(a, b)
      return Number(b.isFeatured) - Number(a.isFeatured)
    })
  }, [category, collectionSlug, collections, gender, highlight, maxPrice, products, query, scent, sort])

  const resetFilters = () => {
    setSearchParams(new URLSearchParams(), { replace: true })
  }

  const filterPanel = (
    <FilterPanel
      highlight={highlight}
      categories={categoryOptions}
      categoryCounts={categoryCounts}
      category={category}
      gender={gender}
      maxPrice={maxPrice}
      onHighlightChange={updateHighlight}
      onCategoryChange={(value) => updateFilter('category', value === 'perfumes' ? null : value, false)}
      onGenderChange={(value) => updateFilter('gender', value === 'All' ? null : value)}
      onMaxPriceChange={(value) => updateFilter('maxPrice', value === 7000 ? null : String(value))}
      onReset={resetFilters}
      onScentChange={(value) => updateFilter('scent', value === 'All' ? null : value)}
      scent={scent}
    />
  )

  return (
    <>
      <PageHeader
        description="Browse luxury perfumes, attars, best sellers, and gift-ready fragrance impressions with boutique-grade filters."
        eyebrow="Shop"
        title="Royal Perfume Boutique"
      />

      <section className="container-lux py-10 md:py-14">
        <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_auto_auto] lg:items-center">
          <label className="flex h-12 items-center gap-3 rounded-full border border-champagne/35 bg-ivory px-4 shadow-sm">
            <Search className="h-5 w-5 text-oldgold" aria-hidden="true" />
            <input
              className="min-w-0 flex-1 bg-transparent text-sm font-semibold text-brownroyal outline-none placeholder:text-brownroyal/45"
              onChange={(event) => updateFilter('q', event.target.value || null)}
              placeholder="Search perfumes, attars, oud, floral..."
              value={query}
            />
          </label>

          <button
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-champagne/35 bg-ivory px-5 text-sm font-bold text-brownroyal shadow-sm lg:hidden"
            aria-controls="shop-mobile-filters"
            aria-expanded={isFilterOpen}
            onClick={() => setIsFilterOpen(true)}
            type="button"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters
          </button>

          <label className="relative">
            <select
              className="h-12 w-full appearance-none rounded-full border border-champagne/35 bg-ivory px-5 pr-11 text-sm font-bold text-brownroyal shadow-sm outline-none lg:w-56"
              aria-label="Sort products"
              onChange={(event) => updateFilter('sort', event.target.value === 'Featured' ? null : event.target.value)}
              value={sort}
            >
              {sortOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-oldgold" aria-hidden="true" />
          </label>
        </div>

        <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(250px,290px)_minmax(0,1fr)]">
          <aside className="hidden lg:block">{filterPanel}</aside>
          <div className="min-w-0">
            <div className="mb-5 flex items-center justify-between gap-4">
              <p className="text-sm font-semibold text-brownroyal/65">
                Showing {filteredProducts.length} luxury fragrance
                {filteredProducts.length === 1 ? '' : 's'}
              </p>
            </div>
            {filteredProducts.length > 0 ? (
              <ProductGrid products={filteredProducts} />
            ) : (
              <EmptyState
                actionLabel="Reset Filters"
                actionTo="/shop"
                description="No products match the current filter combination. Try broadening notes, price, or rating."
                title="No fragrance matched"
              >
                <Button className="mt-6" onClick={resetFilters} variant="outline">
                  Clear Current Filters
                </Button>
              </EmptyState>
            )}
          </div>
        </div>
      </section>

      <AnimatePresence>
        {isFilterOpen && (
          <motion.div
            className="fixed inset-0 z-50 bg-brownroyal/45 backdrop-blur-sm lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsFilterOpen(false)}
          >
            <motion.aside
              ref={filterDialog}
              aria-label="Filters"
              aria-modal="true"
              id="shop-mobile-filters"
              role="dialog"
              className="ml-auto h-[100dvh] w-full max-w-sm overflow-y-auto overscroll-contain bg-ivory p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-5 flex items-center justify-between">
                <p className="font-serif text-3xl font-semibold text-burgundy">Filters</p>
                <button
                  aria-label="Close filters"
                  className="grid h-10 w-10 place-items-center rounded-full bg-champagne/15 text-brownroyal"
                  onClick={() => setIsFilterOpen(false)}
                  type="button"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              {filterPanel}
              <Button className="mt-5 w-full" onClick={() => setIsFilterOpen(false)}>
                Apply Filters
              </Button>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function FilterPanel({
  categories,
  categoryCounts,
  category,
  gender,
  scent,
  maxPrice,
  highlight,
  onCategoryChange,
  onGenderChange,
  onScentChange,
  onMaxPriceChange,
  onHighlightChange,
  onReset,
}: {
  category: string
  gender: string
  scent: string
  maxPrice: number
  highlight: HighlightFilter
  categories: Array<{ name: string; slug: string }>
  categoryCounts: Record<string, number>
  onCategoryChange: (value: string) => void
  onGenderChange: (value: string) => void
  onScentChange: (value: string) => void
  onMaxPriceChange: (value: number) => void
  onHighlightChange: (value: HighlightFilter) => void
  onReset: () => void
}) {
  return (
    <div className="rounded-xl border border-champagne/30 bg-ivory/95 p-5 shadow-[0_8px_30px_rgba(48,35,30,0.05)]">
      <div className="flex items-center justify-between gap-3 border-b border-champagne/25 pb-5">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-burgundy">
          <SlidersHorizontal className="h-5 w-5 text-oldgold" aria-hidden="true" /> Filters
        </h2>
        <button className="rounded px-2 py-1 text-xs font-bold uppercase tracking-wider text-oldgold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy" onClick={onReset} type="button">
          Reset
        </button>
      </div>
      <div className="divide-y divide-champagne/25">
        <section className="py-5" aria-label="Category">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-oldgold">Category</h3>
          <fieldset className="space-y-1.5">
            <legend className="sr-only">Category</legend>
            {categories.map((item) => (
              <label className={cn(
                'flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-burgundy',
                category === item.slug ? 'border-burgundy bg-burgundy/8 font-bold text-burgundy' : 'border-transparent text-brownroyal hover:border-champagne/35 hover:bg-marble',
              )} key={item.slug}>
                <input className="sr-only" type="radio" name="shop-category" value={item.slug} checked={category === item.slug} onChange={() => onCategoryChange(item.slug)} />
                <span>{item.name}</span><span className="tabular-nums text-xs text-brownroyal/55">{categoryCounts[item.slug] ?? 0}</span>
              </label>
            ))}
          </fieldset>
        </section>
        <section className="space-y-4 py-5" aria-label="Fragrance profile">
          <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-oldgold">Fragrance profile</h3>
          <label className="block text-sm font-semibold text-brownroyal">Gender
            <select className="mt-2 min-h-11 w-full rounded-lg border border-champagne/35 bg-white px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-burgundy" value={gender} onChange={(event) => onGenderChange(event.target.value)}>
              {['All', ...genders].map((item) => <option key={item} value={item}>{item === 'All' ? 'Any gender' : item}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-brownroyal">Scent family
            <select className="mt-2 min-h-11 w-full rounded-lg border border-champagne/35 bg-white px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-burgundy" value={scent} onChange={(event) => onScentChange(event.target.value)}>
              {scentFamilies.map((item) => <option key={item} value={item}>{item === 'All' ? 'All scent families' : item}</option>)}
            </select>
          </label>
        </section>
        <section className="py-5" aria-label="Maximum price">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-oldgold">Maximum price</h3>
            <output className="text-sm font-bold tabular-nums text-burgundy">{formatCurrency(maxPrice)}</output>
          </div>
          <input aria-label="Maximum price" className="mt-4 w-full accent-burgundy" max={7000} min={0} onChange={(event) => onMaxPriceChange(Number(event.target.value))} step={100} type="range" value={maxPrice} />
          <div className="mt-1 flex justify-between text-xs tabular-nums text-brownroyal/55"><span>{formatCurrency(0)}</span><span>{formatCurrency(7000)}</span></div>
        </section>
        <fieldset className="space-y-2 pt-5" aria-label="Highlights and rating">
          <legend className="mb-3 text-xs font-bold uppercase tracking-[0.18em] text-oldgold">Highlights & rating</legend>
          <HighlightRow checked={highlight === 'none'} label="No preference" value="none" onChange={onHighlightChange} />
          <HighlightRow checked={highlight === 'best'} label="Best sellers only" value="best" onChange={onHighlightChange} />
          <HighlightRow checked={highlight === 'new'} label="New arrivals only" value="new" onChange={onHighlightChange} />
          <HighlightRow checked={highlight === 'rating'} label="Rating 4.8+" value="rating" onChange={onHighlightChange} />
        </fieldset>
      </div>
    </div>
  )
}

function HighlightRow({
  checked,
  label,
  value,
  onChange,
}: {
  checked: boolean
  label: string
  value: HighlightFilter
  onChange: (value: HighlightFilter) => void
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-champagne/25 bg-marble/70 px-4 py-3 text-sm font-semibold text-brownroyal">
      {label}
      <input
        checked={checked}
        className="h-4 w-4 accent-burgundy"
        name="shop-highlight"
        onChange={() => onChange(value)}
        type="radio"
        value={value}
      />
    </label>
  )
}
