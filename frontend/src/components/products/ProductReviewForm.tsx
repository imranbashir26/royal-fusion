import { Star } from 'lucide-react'
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../common/Button'
import { submitProductReview } from '../../services/publicReviewsService'

export function ProductReviewForm({ productId }: { productId: string }) {
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [rating, setRating] = useState(0)
  const [hoverRating, setHoverRating] = useState(0)
  const ratingButtons = useRef<Array<HTMLButtonElement | null>>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState('')
  const [error, setError] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!rating) { setError('Choose a rating from 1 to 5.'); return }
    setBusy(true)
    try {
      const message = await submitProductReview({ productId, name: name.trim(), city: city.trim(), rating, text: text.trim() })
      setSuccess(message)
      setName('')
      setCity('')
      setRating(0)
      setHoverRating(0)
      setText('')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Your review could not be submitted.')
    } finally {
      setBusy(false)
    }
  }

  const onRatingKeyDown = (event: KeyboardEvent<HTMLButtonElement>, value: number) => {
    let next = value
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = value === 5 ? 1 : value + 1
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = value === 1 ? 5 : value - 1
    else if (event.key === 'Home') next = 1
    else if (event.key === 'End') next = 5
    else if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); setRating(value); return }
    else return
    event.preventDefault()
    setRating(next)
    ratingButtons.current[next - 1]?.focus()
  }

  return (
    <form className="rounded-2xl border border-champagne/35 bg-ivory p-6 shadow-[0_16px_48px_rgba(48,35,30,0.08)] sm:p-8" onSubmit={(event) => void submit(event)}>
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-oldgold">Share your experience</p>
      <h3 className="mt-2 font-serif text-3xl font-semibold text-burgundy">Write a Review</h3>
      <p className="mt-2 text-sm leading-6 text-brownroyal/65">Tell us what stood out. Your review will appear after moderation.</p>
      <fieldset className="mt-7 border-t border-champagne/25 pt-6">
        <legend className="sr-only">Rating</legend>
        <p className="text-sm font-semibold text-brownroyal">Your rating</p>
        <div aria-label="Rating" className="mt-2 flex w-fit gap-1" onPointerLeave={() => setHoverRating(0)} role="radiogroup">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              aria-checked={rating === value}
              aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
              className="grid h-11 w-11 place-items-center rounded-md text-oldgold transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-burgundy"
              key={value}
              onClick={() => setRating(value)}
              onKeyDown={(event) => onRatingKeyDown(event, value)}
              onPointerEnter={(event) => { if (event.pointerType === 'mouse' || event.pointerType === 'pen') setHoverRating(value) }}
              ref={(element) => { ratingButtons.current[value - 1] = element }}
              role="radio"
              tabIndex={value === (rating || 1) ? 0 : -1}
              type="button"
            >
              <Star aria-hidden="true" className={`h-8 w-8 ${value <= (hoverRating || rating) ? 'fill-current' : 'fill-none'}`} strokeWidth={1.7} />
            </button>
          ))}
        </div>
        <p aria-live="polite" className="mt-1 text-sm text-brownroyal/65">{rating ? `${rating} of 5 stars selected` : 'Choose a rating'}</p>
      </fieldset>
      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold text-brownroyal">Name
          <input className="min-h-12 rounded-lg border border-champagne/40 bg-white px-4 font-normal outline-none transition focus:border-burgundy focus:ring-2 focus:ring-burgundy/15" maxLength={80} minLength={2} onChange={(event) => setName(event.target.value)} required value={name} />
        </label>
        <label className="grid gap-1 text-sm font-semibold text-brownroyal">City (optional)
          <input className="min-h-12 rounded-lg border border-champagne/40 bg-white px-4 font-normal outline-none transition focus:border-burgundy focus:ring-2 focus:ring-burgundy/15" maxLength={80} onChange={(event) => setCity(event.target.value)} value={city} />
        </label>
      </div>
      <label className="mt-5 grid gap-1 text-sm font-semibold text-brownroyal">Your review
        <textarea className="min-h-36 rounded-lg border border-champagne/40 bg-white p-4 font-normal leading-6 outline-none transition focus:border-burgundy focus:ring-2 focus:ring-burgundy/15" maxLength={2000} minLength={10} onChange={(event) => setText(event.target.value)} required value={text} />
      </label>
      {error && <p className="mt-3 text-sm text-red-800" role="alert">{error}</p>}
      {success && <p className="mt-3 text-sm text-brownroyal" role="status">{success}</p>}
      <Button className="mt-6 w-full sm:w-auto" disabled={busy} type="submit">{busy ? 'Submitting…' : 'Submit Review'}</Button>
    </form>
  )
}
