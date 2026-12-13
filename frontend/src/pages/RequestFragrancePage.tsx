import { ArrowLeft, ArrowRight, Camera, Check, Droplets, Music2, Users, Video } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useStorefront } from '../storefront/StorefrontProvider'
import { buttonClasses } from '../utils/buttonClasses'
import { RequestBottleIcon } from '../components/home/FragranceRequestPromo'
import { submitFragranceRequest, type FragranceRequestPayload, type RequestedProductType } from '../services/fragranceRequestsApi'
import './RequestFragrancePage.css'

const initial = () => ({ productType: '' as '' | RequestedProductType, fragranceName: '', brandName: '', customerName: '', email: '', whatsapp: '' })
const suggestions = [
  { name: 'Imagination', brand: 'Louis Vuitton' }, { name: 'Lost Cherry', brand: 'Tom Ford' },
  { name: 'Sauvage Elixir', brand: 'Dior' }, { name: 'Libre', brand: 'Yves Saint Laurent' },
  { name: 'Tobacco Vanille', brand: 'Tom Ford' }, { name: 'L’Immensité', brand: 'Louis Vuitton' },
  { name: 'Delina', brand: 'Parfums de Marly' }, { name: 'Good Girl', brand: 'Carolina Herrera' },
]
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
function socialUrl(value: string, hosts: string[]) {
  try { const url = new URL(value), host = url.hostname.replace(/^www\./, ''); return url.protocol === 'https:' && !url.username && !url.password && url.pathname.length > 1 && hosts.some(h => host === h || host.endsWith(`.${h}`)) ? url.href : '' } catch { return '' }
}
export function RequestFragrancePage() {
  const { products, settings, isLoading, catalogError } = useStorefront()
  const [step, setStep] = useState(0), [form, setForm] = useState(initial), [errors, setErrors] = useState<Record<string, string>>({})
  const [sending, setSending] = useState(false), [failure, setFailure] = useState('')
  const [receipt, setReceipt] = useState<FragranceRequestPayload | null>(null)
  const busy = useRef(false), attempt = useRef<{ key: string; signature: string } | null>(null)
  const formRef = useRef<HTMLFormElement>(null), heading = useRef<HTMLHeadingElement>(null), lastStep = useRef(0)
  const set = (key: keyof ReturnType<typeof initial>, value: string) => { setForm(previous => ({ ...previous, [key]: value })); setErrors({}); setFailure('') }
  useEffect(() => { if (lastStep.current === step) return; lastStep.current = step; heading.current?.focus({ preventScroll: true }) }, [step])
  const offered = useMemo(() => products.filter(p => p.status === 'Published' && p.active === true && p.commerceKind === 'standard' && (form.productType === 'Attar' ? p.isAttar : !p.isAttar && /^(perfumes?|eau de parfum|extrait de parfum)$/i.test(p.category))).map(p => normalize(p.inspiredBy || '')), [products, form.productType])
  const availableSuggestions = suggestions.filter(s => !offered.some(name => [normalize(s.name), normalize(`${s.name} by ${s.brand}`), normalize(`${s.name} ${s.brand}`), normalize(`${s.brand} ${s.name}`)].includes(name))).slice(0, 4)
  const social = [
    { label: 'Instagram', href: socialUrl(settings.instagramLink, ['instagram.com']), icon: Camera },
    { label: 'TikTok', href: socialUrl(settings.tiktokLink, ['tiktok.com']), icon: Music2 },
    { label: 'Facebook', href: socialUrl(settings.facebookLink, ['facebook.com', 'fb.com']), icon: Users },
    { label: 'YouTube', href: socialUrl(settings.youtubeLink, ['youtube.com', 'youtu.be']), icon: Video },
  ].filter(s => s.href)
  const validate = (through: number) => {
    const next: Record<string, string> = {}
    if (!['Perfume', 'Attar'].includes(form.productType)) next.productType = 'Choose Perfume or Attar.'
    const validText = (key: 'fragranceName' | 'brandName' | 'customerName', min: number, max: number, label: string) => { const value = form[key].trim(); if (value.length < min || value.length > max || /[<>\u0000-\u001f\u007f]/.test(value)) next[key] = `${label} must be ${min}–${max} characters without markup or control characters.` }
    if (through >= 1) { validText('fragranceName', 1, 120, 'Fragrance name'); validText('brandName', 1, 100, 'Brand name') }
    if (through >= 2) {
      validText('customerName', 2, 80, 'Full name')
      if (form.email.trim().length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(form.email.trim())) next.email = 'Enter a valid email address.'
      const whatsapp = form.whatsapp.trim(), digits = whatsapp.replace(/\D/g, '')
      if (whatsapp && (whatsapp.length > 32 || !/^\+?[0-9 ()-]+$/.test(whatsapp) || digits.length < 7 || digits.length > 15)) next.whatsapp = 'Enter a valid WhatsApp number, or leave this blank.'
    }
    setErrors(next)
    if (Object.keys(next).length) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
    return !Object.keys(next).length
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy.current) return
    if (!validate(step)) return
    if (step < 2) { setStep(previous => previous + 1); return }
    busy.current = true; setSending(true); setFailure('')
    const payload: FragranceRequestPayload = { productType: form.productType as RequestedProductType, fragranceName: form.fragranceName.trim(), brandName: form.brandName.trim(), customerName: form.customerName.trim(), email: form.email.trim().toLowerCase(), whatsapp: form.whatsapp.trim() }
    try {
      const signature = JSON.stringify(payload)
      if (!attempt.current || attempt.current.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() }
      await submitFragranceRequest(payload, attempt.current.key)
      setReceipt(payload); setForm(initial()); attempt.current = null
    } catch (cause) { setFailure(cause instanceof Error ? cause.message : 'Submission could not be confirmed. Please retry with the same details.') }
    finally { busy.current = false; setSending(false) }
  }
  const field = (key: 'fragranceName' | 'brandName' | 'customerName' | 'email' | 'whatsapp', label: string, max: number, type = 'text', required = true) => <label className="request-field">{label}{required ? ' *' : ' (optional)'}<input value={form[key]} type={type} required={required} maxLength={max} disabled={sending} onChange={event => set(key, event.target.value)} autoComplete={key === 'customerName' ? 'name' : key === 'email' ? 'email' : key === 'whatsapp' ? 'tel' : 'off'} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `request-error-${key}` : undefined}/>{errors[key] && <span id={`request-error-${key}`} role="alert">{errors[key]}</span>}</label>
  return <section className="container-lux py-10 md:py-16" id="request-fragrance-page"><div className="request-shell">
    <p className="eyebrow-label">YOUR CHOICE. OUR NEXT CREATION.</p><h1 className="mt-3 font-serif text-4xl font-semibold text-royal-burgundy">Request a Fragrance</h1>
    <ol className="request-progress" aria-label="Request progress">{['Product type', 'Fragrance details', 'Your details'].map((label, i) => <li key={label} aria-current={!receipt && step === i ? 'step' : undefined} className={receipt || i <= step ? 'request-progress-active' : ''}><span>{receipt || i < step ? <Check size={16} aria-hidden="true"/> : i + 1}</span>{label}</li>)}</ol>
    {receipt ? <div role="status" className="space-y-5"><h2 className="font-serif text-3xl text-royal-burgundy">Your Request Has Been Submitted!</h2><p>Thank you for sharing your favourite fragrance with us. We&apos;ll explore the possibility of bringing it to the Royal Fusion collection.</p><p className="request-summary">{receipt.fragranceName} · {receipt.brandName} · {receipt.productType}</p><h3 className="font-serif text-2xl text-royal-burgundy">Stay Connected With Us</h3><p>Follow us for new fragrance launches, exclusive offers and exciting updates.</p><div className="flex flex-wrap gap-3">{social.map(({ label, href, icon: Icon }) => <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full border border-champagne/50 text-royal-burgundy"><Icon aria-hidden="true" size={20}/></a>)}</div><div className="request-actions"><Link to="/shop" className={buttonClasses({})}>Explore Our Collection</Link><button type="button" className={buttonClasses({ variant: 'outline' })} onClick={() => { setReceipt(null); setStep(0); setErrors({}); setFailure('') }}>Request Another Fragrance</button></div></div> : <form ref={formRef} onSubmit={submit} noValidate>
      <p className="text-sm text-muted-taupe">Step {step + 1} of 3</p><h2 ref={heading} tabIndex={-1} className="my-4 font-serif text-3xl text-royal-burgundy">{['What would you like us to create?', 'Which fragrance would you love?', 'Almost done!'][step]}</h2>
      {step === 0 && <><div className="request-options" role="group" aria-label="Requested product type">{(['Perfume', 'Attar'] as const).map(type => <button type="button" key={type} className="request-option" aria-pressed={form.productType === type} aria-invalid={Boolean(errors.productType)} onClick={() => set('productType', type)}>{type === 'Perfume' ? <RequestBottleIcon className="h-9 w-9"/> : <Droplets size={34} aria-hidden="true"/>}<strong>{type}</strong><span>{type === 'Perfume' ? '50 ml spray fragrance.' : '12 ml fragrance oil.'}</span></button>)}</div>{errors.productType && <p role="alert" className="text-sm text-royal-burgundy">{errors.productType}</p>}</>}
      {step === 1 && <>{!isLoading && !catalogError && <><p className="mb-3 text-sm text-muted-taupe">Choose a suggestion or enter any fragrance and brand below.</p><div className="request-suggestions">{availableSuggestions.map(s => <button key={s.name} type="button" onClick={() => { setForm(previous => ({ ...previous, fragranceName: s.name, brandName: s.brand })); setErrors({}) }}><strong>{s.name}</strong><span>{s.brand}</span></button>)}</div></>}{(isLoading || catalogError) && <p role="status" className="mb-4 text-sm text-muted-taupe">{isLoading ? 'Checking the current collection for suggestions…' : 'Suggestions are unavailable. You can still enter a fragrance manually.'}</p>}<div className="request-fields">{field('fragranceName', 'Original fragrance name', 120)}{field('brandName', 'Original brand name', 100)}</div></>}
      {step === 2 && <><p className="request-summary">{form.fragranceName.trim()} · {form.brandName.trim()} · {form.productType}</p><div className="request-fields">{field('customerName', 'Full name', 80)}{field('email', 'Email address', 254, 'email')}{field('whatsapp', 'WhatsApp number', 32, 'tel', false)}</div><p className="mt-5 text-sm leading-relaxed text-muted-taupe">We use your contact information to manage and respond to this request. Read our <Link className="text-royal-burgundy underline" to="/privacy-policy">Privacy Policy</Link>.</p></>}
      {failure && <p role="alert" className="mt-5 rounded-lg border border-soft-border bg-soft-cream p-4 text-sm text-royal-burgundy">{failure}</p>}
      <div className="request-actions">{step > 0 && <button type="button" disabled={sending} className={buttonClasses({ variant: 'outline' })} onClick={() => { setStep(previous => previous - 1); setErrors({}); setFailure('') }}><ArrowLeft size={16} aria-hidden="true"/>Back</button>}<button type="submit" disabled={sending} className={buttonClasses({ className: 'h-auto min-h-11 py-3' })}>{sending ? 'Submitting…' : step === 2 ? 'Submit Request' : 'Continue'}<ArrowRight size={16} aria-hidden="true"/></button></div>
    </form>}
  </div></section>
}
