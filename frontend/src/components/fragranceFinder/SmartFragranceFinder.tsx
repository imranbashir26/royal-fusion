import { ArrowLeft, ArrowRight, Candy, Check, Compass, Droplets, Flame, Flower2, Heart, RotateCcw, Search, SlidersHorizontal, Sparkles, TreePine, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStorefront } from '../../storefront/StorefrontProvider'
import { buttonClasses } from '../../utils/buttonClasses'
import { AnimatedSection } from '../common/AnimatedSection'
import { buildFragranceCatalogue, discoverFragrances, emptyAnswers, familyLabels, favouriteChoices, normalizeScent, similarFragrances, strengthLabels, styleLabels } from '../../services/smartFragranceFinder'
import type { Family, FavouriteChoice, FinderAnswers, FragranceMatch, ProductKind, Strength, Style } from '../../services/smartFragranceFinder'
import './SmartFragranceFinder.css'

type Screen = 'intro' | 'favourites' | 'intent' | 'quiz' | 'results'
const familyIcons: Record<Family, LucideIcon> = { fresh: Sparkles, sweet: Candy, woody: TreePine, oud: Droplets, spicy: Flame, floral: Flower2 }
const familyDescriptions: Record<Family, string> = { fresh: 'Bright citrus, green and airy notes', sweet: 'Vanilla, gourmand and sweet notes', woody: 'Woods, vetiver and earthy notes', oud: 'Recorded oud or agarwood character', spicy: 'Pepper, warm spices and saffron', floral: 'Rose, jasmine and floral bouquets' }
const familyKeys = Object.keys(familyLabels) as Family[]
const questions = ['Which scents do you love?', 'Which scents do you dislike?', 'How strong should your fragrance be?', 'Which fragrance style do you prefer?']
const stepLabels = ['Scents you love', 'Scents to avoid', 'Strength', 'Fragrance style']
const kinds: Array<'All Products' | ProductKind> = ['All Products', 'Perfumes', 'Attars', 'Testers']
const action = (secondary = false) => buttonClasses({ variant: secondary ? 'outline' : 'primary', className: 'rf-smart-action' })

function ResultCard({ match }: { match: FragranceMatch }) {
  const { product, kind } = match.profile
  const image = product.cardImage || product.image
  const [imageFailed, setImageFailed] = useState(false)
  const sizes = [...new Set((product.variants ?? []).map(v => v.optionValue).filter(Boolean))]
  const size = sizes.join(' / ') || product.bottleSize || product.sizeOptions.map(s => s.label).filter(Boolean).join(' / ')
  const variants = product.variants
  const stockStatus = variants?.some(v => v.active && v.available && v.stockQuantity > 0) ? 'In stock'
    : variants?.length && variants.every(v => v.stockQuantity === 0) ? 'Out of stock'
    : variants ? 'Currently unavailable' : 'Stock status unavailable'
  return <article className="rf-smart-result-card">
    <Link to={`/product/${product.slug}`} className="rf-smart-result-image" aria-label={`View ${product.name}`}>
      {image && !imageFailed ? <img src={image} alt={product.name} loading="lazy" decoding="async" onError={() => setImageFailed(true)} /> : <span className="rf-smart-no-photo"><Flower2 aria-hidden="true" /><span>Photograph unavailable</span></span>}
    </Link>
    <div className="rf-smart-result-body">
      <h4><Link to={`/product/${product.slug}`}>{product.name}</Link></h4>
      <p className="rf-smart-muted">{kind === 'Perfumes' ? 'Perfume' : kind === 'Attars' ? 'Attar' : 'Tester'}{size ? ` · ${size}` : ''}</p>
      <p className="rf-smart-availability">{stockStatus}</p>
      <Link className="rf-smart-product-link" to={`/product/${product.slug}`}>View Product <ArrowRight aria-hidden="true" size={16} /></Link>
    </div>
  </article>
}

function FavouritePreviews({ choices, onRemove }: { choices: FavouriteChoice[]; onRemove?: (key: string) => void }) {
  return <div className="rf-smart-favourite-previews">{choices.map(choice => {
    const product = choice.article.product
    return <article className="rf-smart-favourite-preview" key={choice.key}>
      <Link to={`/product/${product.slug}`} aria-label={`View ${product.name}`} className="rf-smart-preview-photo"><img src={product.cardImage || product.image} alt={product.name} loading="lazy" /></Link>
      <Link to={`/product/${product.slug}`} className="rf-smart-preview-name">{product.name}</Link>
      {onRemove && <button type="button" onClick={() => onRemove(choice.key)} aria-label={`Remove ${product.name}`}><X size={18} aria-hidden="true" /></button>}
    </article>
  })}</div>
}

export function SmartFragranceFinder() {
  const { products, isLoading, catalogError, refresh } = useStorefront()
  const [screen, setScreen] = useState<Screen>('intro')
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<FinderAnswers>(emptyAnswers)
  const [favouriteKeys, setFavouriteKeys] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState<'similar' | 'quiz'>('quiz')
  const [fromFavourites, setFromFavourites] = useState(false)
  const [category, setCategory] = useState<'All Products' | ProductKind>('All Products')
  const heading = useRef<HTMLHeadingElement>(null)
  const lastView = useRef('intro:0')
  const catalogue = useMemo(() => buildFragranceCatalogue(products), [products])
  const choices = useMemo(() => favouriteChoices(catalogue), [catalogue])
  const selectedFavourites = useMemo(() => choices.filter(choice => favouriteKeys.includes(choice.key)), [choices, favouriteKeys])
  const visibleChoices = useMemo(() => {
    const terms = normalizeScent(search).split(' ').filter(Boolean)
    return choices.filter(choice => terms.every(term => choice.search.includes(term)))
  }, [choices, search])
  const discovered = useMemo(() => discoverFragrances(catalogue, answers), [catalogue, answers])
  const similar = useMemo(() => similarFragrances(catalogue, selectedFavourites), [catalogue, selectedFavourites])
  const matches = mode === 'similar' ? similar : discovered.matches
  const alternatives = mode === 'quiz' && !matches.length ? discovered.alternatives : []
  const displayed = matches.length ? matches : alternatives
  const filtered = category === 'All Products' ? displayed : displayed.filter(match => match.profile.kind === category)
  const ready = !isLoading && !catalogError && catalogue.length > 0
  const strengthCount = catalogue.filter(p => p.strength !== null).length
  const unrestricted = !answers.likes.length && !answers.dislikes.length && answers.strength === 'any' && answers.style === 'any'
  const title = screen === 'intro' ? 'Do you already have a favourite fragrance?' : screen === 'favourites' ? 'Which fragrances do you already love?' : screen === 'intent' ? 'What would you like to discover?' : screen === 'quiz' ? questions[step] : 'Your Fragrance Matches'

  useEffect(() => {
    const view = `${screen}:${step}`
    if (lastView.current === view) return
    lastView.current = view
    heading.current?.focus({ preventScroll: true })
    heading.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }, [screen, step])

  const startQuiz = (fromFavourite: boolean) => { setFromFavourites(fromFavourite); setMode('quiz'); setStep(0); setScreen('quiz') }
  const showResults = (nextMode: 'similar' | 'quiz') => { setMode(nextMode); setCategory('All Products'); setScreen('results') }
  const startAgain = () => { setAnswers(emptyAnswers()); setFavouriteKeys([]); setSearch(''); setStep(0); setCategory('All Products'); setFromFavourites(false); setScreen('intro') }
  const toggleFavourite = (key: string) => setFavouriteKeys(previous => {
    const valid = previous.filter(id => choices.some(choice => choice.key === id))
    return valid.includes(key) ? valid.filter(id => id !== key) : valid.length < 2 ? [...valid, key] : valid
  })
  const toggleFamily = (family: Family, disliked: boolean) => setAnswers(previous => {
    const field = disliked ? 'dislikes' : 'likes'
    const current = previous[field]
    const next = current.includes(family) ? current.filter(f => f !== family) : current.length < 3 ? [...current, family] : current
    return { ...previous, [field]: next, ...(disliked ? {} : { dislikes: previous.dislikes.filter(f => !next.includes(f)) }) }
  })
  const back = () => {
    if (screen === 'favourites') setScreen('intro')
    else if (screen === 'intent') setScreen('favourites')
    else if (screen === 'quiz' && step > 0) setStep(previous => previous - 1)
    else setScreen(fromFavourites ? 'intent' : 'intro')
  }
  const summary = mode === 'similar'
    ? `Similar to ${selectedFavourites.map(f => f.label).join(' and ') || 'your selected favourites'}`
    : `Likes: ${answers.likes.length ? answers.likes.map(f => familyLabels[f]).join(', ') : 'No preference'} · Avoid: ${answers.dislikes.length ? answers.dislikes.map(f => familyLabels[f]).join(', ') : 'Nothing in particular'} · Strength: ${strengthLabels[answers.strength]} · Style: ${styleLabels[answers.style]}`

  return <AnimatedSection>
    <section id="smart-fragrance-finder" className="container-lux rf-smart-finder" aria-labelledby="smart-fragrance-finder-heading">
      <div className="rf-smart-shell">
        <header className="rf-smart-header">
          <div><p className="rf-smart-eyebrow">FRAGRANCE FINDER</p><h2 id="smart-fragrance-finder-heading">Find Your Perfect Fragrance</h2><p className="rf-smart-muted">Answer a few simple questions and discover fragrances that match your taste.</p></div>
          <span className="rf-smart-seal" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" focusable="false"><rect x="9" y="3" width="6" height="3" rx="1" /><path d="M10 6v3m4-3v3M9 9h6a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7a3 3 0 0 1 3-3Z" /><rect x="9" y="13" width="6" height="5" rx="1" /></svg></span>
        </header>
        {screen === 'quiz' && <nav aria-label="Fragrance discovery progress" className="rf-smart-progress"><ol>{stepLabels.map((label, i) => <li key={label} aria-current={i === step ? 'step' : undefined} className={i <= step ? 'rf-smart-step-active' : ''}><span>{i < step ? <Check size={14} aria-hidden="true" /> : i + 1}</span><span>{label}</span></li>)}</ol></nav>}
        <div className="rf-smart-content">
          <p className="rf-smart-eyebrow">{screen === 'quiz' ? `QUESTION ${step + 1} OF 4` : screen === 'results' ? 'YOUR DISCOVERY' : 'A SCENT THAT FEELS LIKE YOU'}</p>
          <h3 ref={heading} tabIndex={-1} className="rf-smart-question">{title}</h3>
          {isLoading && <p role="status" className="rf-smart-notice">Loading the current fragrance catalogue…</p>}
          {!isLoading && catalogError && <div role="status" className="rf-smart-notice"><p>The current fragrance catalogue is unavailable. Your choices are kept here while you retry.</p><button type="button" className={action(true)} onClick={() => void refresh()}>Reload catalogue</button></div>}
          {!isLoading && !catalogError && !catalogue.length && <p role="status" className="rf-smart-notice">No eligible published fragrances are available right now. Please try again later.</p>}

          {screen === 'intro' && <>
            <p className="rf-smart-intro-copy">Follow a familiar favourite or let your preferences lead the way. No account or email needed.</p>
            <div className="rf-smart-choice-grid rf-smart-intro-grid">
              <button className="rf-smart-choice rf-smart-path" type="button" disabled={!ready} onClick={() => setScreen('favourites')}><Heart aria-hidden="true" /><strong>Yes, I have a favourite</strong><span>Find fragrances similar to the ones I love.</span><ArrowRight aria-hidden="true" /></button>
              <button className="rf-smart-choice rf-smart-path" type="button" disabled={!ready} onClick={() => startQuiz(false)}><Sparkles aria-hidden="true" /><strong>No, help me discover one</strong><span>Discover my fragrance through a short quiz.</span><ArrowRight aria-hidden="true" /></button>
            </div>
            <p className="rf-smart-small">Perfumes, attars and individual testers. Recommendations come from the current published catalogue.</p>
          </>}

          {screen === 'favourites' && <>
            <p className="rf-smart-muted" id="smart-finder-favourites-help">Choose up to two. Search Royal Fusion names or the original fragrance name and brand wherever recorded in the catalogue.</p>
            <label className="rf-smart-search"><Search size={20} aria-hidden="true" /><input type="search" aria-label="Search favourite fragrances" aria-describedby="smart-finder-favourites-help" placeholder="Search a fragrance or recorded designer…" value={search} onChange={event => setSearch(event.target.value)} /></label>
            <div className="rf-smart-selected" aria-live="polite"><span>{selectedFavourites.length} of 2 selected</span></div>
            {ready && <FavouritePreviews choices={selectedFavourites} onRemove={toggleFavourite} />}
            {ready && <div className="rf-smart-favourite-list" role="group" aria-label="Available favourite fragrances">{visibleChoices.map(choice => {
              const selected = favouriteKeys.includes(choice.key)
              return <button type="button" className="rf-smart-choice rf-smart-favourite" key={choice.key} aria-pressed={selected} disabled={!selected && selectedFavourites.length >= 2} onClick={() => toggleFavourite(choice.key)}><strong>{choice.label}</strong><span className="rf-smart-check" aria-hidden="true">{selected ? <Check size={18} /> : <Heart size={18} />}</span></button>
            })}</div>}
            {ready && !visibleChoices.length && <p role="status" className="rf-smart-notice">No recorded fragrances match this search. Try a Royal Fusion name, or continue with the questionnaire.</p>}
            <button type="button" className="rf-smart-text-button" disabled={!ready} onClick={() => startQuiz(false)}>I can&apos;t find my fragrance <ArrowRight size={16} aria-hidden="true" /></button>
            <div className="rf-smart-footer"><button type="button" className={action(true)} onClick={back}><ArrowLeft size={16} aria-hidden="true" />Back</button><button type="button" className={action()} disabled={!ready || !selectedFavourites.length} onClick={() => setScreen('intent')}>Continue<ArrowRight size={16} aria-hidden="true" /></button></div>
          </>}

          {screen === 'intent' && <>
            <p className="rf-smart-muted">{selectedFavourites.length ? 'Your selected Royal Fusion fragrances' : 'Please select an available fragrance.'}</p>
            {ready && <FavouritePreviews choices={selectedFavourites} />}
            <div className="rf-smart-choice-grid rf-smart-intro-grid">
              <button type="button" className="rf-smart-choice rf-smart-path" disabled={!ready || !selectedFavourites.length} onClick={() => showResults('similar')}><Heart aria-hidden="true" /><strong>Find something similar</strong><span>Explore the same inspiration and meaningful note similarities.</span><ArrowRight aria-hidden="true" /></button>
              <button type="button" className="rf-smart-choice rf-smart-path" disabled={!ready} onClick={() => startQuiz(true)}><Compass aria-hidden="true" /><strong>Discover something different</strong><span>Let four preference questions guide a new discovery.</span><ArrowRight aria-hidden="true" /></button>
            </div><div className="rf-smart-footer"><button type="button" className={action(true)} onClick={back}><ArrowLeft size={16} aria-hidden="true" />Back</button></div>
          </>}

          {screen === 'quiz' && <>
            {step < 2 ? <>
              <p className="rf-smart-muted" id="smart-finder-family-help">Select up to three.{step === 1 ? ' Scents you like are excluded here.' : ' Or keep an open mind with No preference.'}</p>
              <div className="rf-smart-choice-grid rf-smart-families" role="group" aria-label={questions[step]} aria-describedby="smart-finder-family-help">
                {familyKeys.filter(family => step !== 1 || !answers.likes.includes(family)).map(family => {
                  const Icon = familyIcons[family], selected = (step === 0 ? answers.likes : answers.dislikes).includes(family)
                  const atLimit = (step === 0 ? answers.likes : answers.dislikes).length >= 3
                  return <button type="button" className="rf-smart-choice rf-smart-family" key={family} aria-pressed={selected} disabled={!selected && atLimit} onClick={() => toggleFamily(family, step === 1)}><Icon aria-hidden="true" /><strong>{familyLabels[family]}</strong><span>{familyDescriptions[family]}</span>{selected && <Check className="rf-smart-choice-tick" size={17} aria-hidden="true" />}</button>
                })}
                <button type="button" className="rf-smart-choice rf-smart-family" aria-pressed={(step === 0 ? answers.likes : answers.dislikes).length === 0} onClick={() => setAnswers(previous => ({ ...previous, [step === 0 ? 'likes' : 'dislikes']: [] }))}><Compass aria-hidden="true" /><strong>{step === 0 ? 'No preference' : 'Nothing in particular'}</strong><span>{step === 0 ? 'Explore every scent family' : 'No fragrance families to avoid'}</span></button>
              </div><p className="rf-smart-small" aria-live="polite">{(step === 0 ? answers.likes : answers.dislikes).length} of 3 selected</p>
            </> : step === 2 ? <>
              <p className="rf-smart-muted">Choose the presence you prefer. Only explicit recorded projection labels can support this filter; longevity is never used.</p>
              <div className="rf-smart-choice-grid rf-smart-single-options" role="group" aria-label={questions[step]}>{(Object.keys(strengthLabels) as Strength[]).map(value => <button type="button" className="rf-smart-choice rf-smart-single" key={value} aria-pressed={answers.strength === value} onClick={() => setAnswers(previous => ({ ...previous, strength: value }))}><span>{strengthLabels[value]}</span>{answers.strength === value && <Check size={18} aria-hidden="true" />}</button>)}</div>
              {ready && strengthCount < catalogue.length && <p className="rf-smart-notice">{strengthCount === 0 ? 'Strength is not recorded for the current catalogue.' : `${catalogue.length - strengthCount} fragrances have no recorded strength.`} Choose No preference for unrestricted strength, or select a strength to see whether confirmed matches exist. Unknown-strength alternatives are labelled separately.</p>}
            </> : <>
              <p className="rf-smart-muted">Match the fragrance style recorded in the catalogue, or explore every style.</p>
              <div className="rf-smart-choice-grid rf-smart-single-options" role="group" aria-label={questions[step]}>{(Object.keys(styleLabels) as Style[]).map(value => <button type="button" className="rf-smart-choice rf-smart-single" key={value} aria-pressed={answers.style === value} onClick={() => setAnswers(previous => ({ ...previous, style: value }))}><span>{styleLabels[value]}</span>{answers.style === value && <Check size={18} aria-hidden="true" />}</button>)}</div>
            </>}
            <div className="rf-smart-footer"><button type="button" className={action(true)} onClick={back}><ArrowLeft size={16} aria-hidden="true" />Back</button><button type="button" className={action()} disabled={!ready} onClick={() => step < 3 ? setStep(previous => previous + 1) : showResults('quiz')}>{step === 3 ? 'Discover My Fragrances' : 'Continue'}<ArrowRight size={16} aria-hidden="true" /></button></div>
          </>}

          {screen === 'results' && <>
            <p className="rf-smart-summary">{summary}</p>
            <div className="rf-smart-result-actions"><button className={action(true)} type="button" onClick={() => { if (mode === 'similar') setScreen('favourites'); else { setStep(0); setScreen('quiz') } }}><SlidersHorizontal aria-hidden="true" size={16} />Edit My Preferences</button><button type="button" className={action(true)} onClick={startAgain}><RotateCcw aria-hidden="true" size={16} />Start Again</button></div>
            {ready && <>
              <p role="status" className="rf-smart-result-count">{alternatives.length ? `${alternatives.length} products matching your other preferences` : `${matches.length} ${matches.length === 1 ? 'matching product' : 'matching products'}`}</p>
              {mode === 'quiz' && unrestricted && <p className="rf-smart-notice">You chose No preference throughout. This is the eligible catalogue, not a personalized compatibility claim.</p>}
              {!matches.length && <p className="rf-smart-notice">{alternatives.length ? 'No confirmed strength matches. These products match your other preferences, but their strength is not recorded.' : 'No exact matches were found for the information available. Try editing your preferences; missing attributes are never assumed to match.'}</p>}
              <div className="rf-smart-result-filters" role="group" aria-label="Filter fragrance matches">{kinds.map(kind => <button type="button" key={kind} aria-pressed={category === kind} onClick={() => setCategory(kind)}>{kind}<span>{kind === 'All Products' ? displayed.length : displayed.filter(match => match.profile.kind === kind).length}</span></button>)}</div>
              <div className="rf-smart-results">{filtered.map(match => <ResultCard key={match.profile.product.id} match={match} />)}</div>
              {displayed.length > 0 && !filtered.length && <p className="rf-smart-notice">No {category.toLowerCase()} in these results. Choose All Products to view the available matches.</p>}
              <p className="rf-smart-small">Based on saved fragrance profiles, inspirations and notes. Note-family associations are explanatory, not a scientific compatibility guarantee. Availability and ordering restrictions continue to apply.</p>
            </>}
          </>}
        </div>
      </div>
    </section>
  </AnimatedSection>
}
