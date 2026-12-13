import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AnimatedSection } from '../common/AnimatedSection'
import { buttonClasses } from '../../utils/buttonClasses'

export function RequestBottleIcon({ className = '' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="3" rx="1"/><path d="M10 6v3m4-3v3M9 9h6a3 3 0 0 1 3 3v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7a3 3 0 0 1 3-3Z"/><rect x="9" y="13" width="6" height="5" rx="1"/></svg>
}
export function FragranceRequestPromo() {
  return <AnimatedSection className="!pt-0"><div className="container-lux"><div className="flex flex-col items-start gap-6 rounded-2xl border border-soft-border bg-warm-ivory p-6 sm:flex-row sm:items-center sm:p-9">
    <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full border border-champagne/50 text-champagne"><RequestBottleIcon className="h-9 w-9"/></span>
    <div className="min-w-0 flex-1"><p className="eyebrow-label">YOUR CHOICE. OUR NEXT CREATION.</p><h2 className="mt-2 font-serif text-3xl font-semibold text-royal-burgundy">Can&apos;t Find Your Favourite Fragrance?</h2><p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-taupe">Tell us which fragrance you would love to see in our collection. Your favourite could be our next creation.</p></div>
    <div className="shrink-0"><Link className={buttonClasses({ className: 'h-auto min-h-11 py-3' })} to="/request-a-fragrance">Request a Fragrance<ArrowRight size={16} aria-hidden="true"/></Link><p className="mt-2 text-center text-xs text-muted-taupe">Just three simple steps.</p></div>
  </div></div></AnimatedSection>
}
