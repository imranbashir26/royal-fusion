import { AnimatePresence, motion } from 'framer-motion'
import { Eye, EyeOff, LogOut, Mail, Phone, User, X } from 'lucide-react'
import type { FormEvent } from 'react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../common/Button'
import { CustomerOrderHistory } from './CustomerOrderHistory'
import {GuestOrderLinkRequestForm} from './GuestOrderLinkRequestForm'
import { useCustomerAuthStore, type CustomerProfileUpdate } from '../../store/customerAuthStore'
import { cn } from '../../utils/cn'

interface AccountModalProps {
  initialTab?: CustomerTab
  isOpen: boolean
  onClose: () => void
}

type AccountMode = 'signin' | 'signup'
type CustomerTab = 'profile' | 'orders'
type FieldErrors = Partial<Record<string, string>>

const emptyAuthForm = {
  name: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
}

export function AccountModal({ isOpen, onClose, initialTab = 'profile' }: AccountModalProps) {
  const currentCustomer = useCustomerAuthStore((state) => state.currentCustomer)
  const isRestoring = useCustomerAuthStore(state => state.isRestoring)
  const sessionMessage = useCustomerAuthStore(state => state.sessionMessage)
  const dialogRef = useRef<HTMLElement | null>(null)
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const signIn = useCustomerAuthStore((state) => state.signIn)
  const signUp = useCustomerAuthStore((state) => state.signUp)
  const updateProfile = useCustomerAuthStore((state) => state.updateProfile)
  const logout = useCustomerAuthStore((state) => state.logout)
  const restoreSession = useCustomerAuthStore((state) => state.restoreSession)
  const [mode, setMode] = useState<AccountMode>('signin')
  const [customerTab, setCustomerTab] = useState<CustomerTab>(initialTab)
  const [authForm, setAuthForm] = useState(emptyAuthForm)
  const [profileOwnerId, setProfileOwnerId] = useState('')
  const [profileForm, setProfileForm] = useState<CustomerProfileUpdate>({
    name: '',
    phone: '',
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [message, setMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    setErrors({})
    setMessage('')
    setCustomerTab(initialTab)
  }, [isOpen, initialTab])

  useEffect(() => {
    if (isOpen) void restoreSession().catch(error => setErrors({ form: error instanceof Error ? error.message : 'Account unavailable.' }))
  }, [isOpen, restoreSession])

  useEffect(() => {
    if (!currentCustomer) {
      setProfileForm({ name: '', phone: '' }); setProfileOwnerId('')
      return
    }
    setProfileOwnerId(currentCustomer.id)
    setProfileForm({
      name: currentCustomer.name,
      phone: currentCustomer.phone,
    })
  }, [currentCustomer])

  useEffect(() => {
    if (!isOpen) return
    const trigger = document.activeElement as HTMLElement | null
    const frame = requestAnimationFrame(() => closeRef.current?.focus())
    const keyboard = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"][aria-label="Order Receipt"]')) return
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); return }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const controls = [...dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]')].filter(el => el.getClientRects().length > 0)
      const first = controls[0], last = controls.at(-1)
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    window.addEventListener('keydown', keyboard)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', keyboard); if (trigger?.isConnected) trigger.focus() }
  }, [isOpen])

  useEffect(() => {
    if (isOpen && currentCustomer && customerTab === 'orders') {
      try { localStorage.removeItem('rf:account-destination') } catch { /* Storage is optional. */ }
    }
  }, [isOpen, currentCustomer, customerTab])

  const visibleProfileForm = currentCustomer && profileOwnerId !== currentCustomer.id
    ? { name: currentCustomer.name, phone: currentCustomer.phone } : profileForm
  const panelTitle = useMemo(() => {
    if (currentCustomer) {
      return customerTab === 'orders' ? 'Your Order History' : 'Your Royal Profile'
    }
    return mode === 'signin' ? 'Sign in to Royal Fusion' : 'Create your account'
  }, [currentCustomer, mode, customerTab])

  const handleAuthSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validateAuthForm(authForm, mode)
    setErrors(validation)
    setMessage('')
    if (Object.keys(validation).length > 0) return

    setIsSaving(true)
    try {
      if (mode === 'signin') {
        await signIn({ identifier: authForm.email, password: authForm.password })
        setMessage(customerTab === 'orders' ? 'Welcome back. Your orders are ready.' : 'Welcome back. Your profile is ready.')
      } else {
        await signUp({
          name: authForm.name,
          email: authForm.email,
          phone: authForm.phone,
          password: authForm.password,
        })
        setMessage('Check your email to verify your account, then sign in.')
        setMode('signin')
      }
      setAuthForm(emptyAuthForm)
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Unable to continue.' })
    } finally {
      setIsSaving(false)
    }
  }

  const handleProfileSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const validation = validateProfileForm(visibleProfileForm)
    setErrors(validation)
    setMessage('')
    if (Object.keys(validation).length > 0) return

    setIsSaving(true)
    try {
      await updateProfile(visibleProfileForm)
      setMessage('Profile updated successfully.')
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Unable to update profile.' })
    } finally { setIsSaving(false) }
  }

  const handleLogout = () => {
    setErrors({}); setMessage(''); setAuthForm(emptyAuthForm)
    void logout().catch(error => setErrors({ form: error instanceof Error ? error.message : 'Sign out unavailable.' }))
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[65] bg-brownroyal/45 p-3 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Customer account"
            className="ml-auto flex h-full w-full max-w-md flex-col overflow-hidden rounded-lg border border-champagne/35 bg-ivory shadow-2xl"
            initial={{ x: 48, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 48, opacity: 0 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-champagne/25 bg-marble px-5 py-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-oldgold">Account</p>
                <h2 className="mt-1 font-serif text-3xl font-semibold text-burgundy">{panelTitle}</h2>
              </div>
              <button
                ref={closeRef}
                aria-label="Close account panel"
                className="grid h-10 w-10 place-items-center rounded-full border border-champagne/35 text-brownroyal transition hover:bg-champagne/15"
                onClick={onClose}
                type="button"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
              {!currentCustomer && customerTab === 'orders' && <div className="mb-4 space-y-2 text-sm text-brownroyal/80">
                <GuestOrderLinkRequestForm />
                <p>Sign in to My Orders to view your order status and any saved courier name or tracking number. This is not live courier tracking.</p>
                <p>Ordered as a guest? Create or sign in to a verified account using the original checkout email. Where guest claiming is available, use the private one-time code from your confirmation email to add the order. Codes expire seven days after order creation; matching email alone does not grant access.</p>
                <Link to="/contact?topic=order-tracking" onClick={onClose} className="underline">Missing or expired code, or claiming unavailable? Contact order support.</Link>
              </div>}
              {isRestoring ? <p role="status">Checking your account session...</p> : currentCustomer ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 rounded-full border border-champagne/30 bg-marble p-1">
                    <button
                      className={cn(
                        'rounded-full px-4 py-2 text-sm font-bold transition',
                        customerTab === 'profile'
                          ? 'bg-burgundy text-ivory shadow-sm'
                          : 'text-brownroyal hover:bg-champagne/12'
                      )}
                      aria-pressed={customerTab === 'profile'}
                      onClick={() => { setCustomerTab('profile'); setErrors({}); setMessage('') }}
                      type="button"
                    >
                      Profile
                    </button>
                    <button
                      className={cn(
                        'rounded-full px-4 py-2 text-sm font-bold transition',
                        customerTab === 'orders'
                          ? 'bg-burgundy text-ivory shadow-sm'
                          : 'text-brownroyal hover:bg-champagne/12'
                      )}
                      aria-pressed={customerTab === 'orders'}
                      onClick={() => { setCustomerTab('orders'); setErrors({}); setMessage('') }}
                      type="button"
                    >
                      My Orders
                    </button>
                  </div>

                  {customerTab === 'orders' ? (
                    <CustomerOrderHistory key={currentCustomer.id} onExploreClick={onClose} />
                  ) : (
                    <form className="space-y-4" onSubmit={handleProfileSubmit}>
                      <ProfileHeader
                        email={currentCustomer.email}
                        name={currentCustomer.name}
                        phone={currentCustomer.phone}
                      />
                      <Field
                        error={errors.name}
                        label="Full name"
                        onChange={(value) => setProfileForm((current) => ({ ...current, name: value }))}
                        required
                        value={visibleProfileForm.name}
                      />

                      <Field
                        error={errors.phone}
                        label="Phone number (optional)"
                        onChange={(value) => setProfileForm((current) => ({ ...current, phone: value }))}
                        value={visibleProfileForm.phone}
                      />

                      <Alert errors={errors} message={message} />
                      <div className="flex flex-col gap-3 sm:flex-row">
                        <Button className="flex-1" type="submit" disabled={isSaving}>Update Profile</Button>
                      </div>
                    </form>
                  )}
                  <Button className="w-full" onClick={handleLogout} variant="outline">
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Logout
                  </Button>
                </div>
              ) : (
                <>
                  {sessionMessage && <p role="status" className="mb-4 text-sm text-burgundy">{sessionMessage}</p>}
                  <div className="mb-5 grid grid-cols-2 rounded-full border border-champagne/30 bg-marble p-1">
                    {(['signin', 'signup'] as AccountMode[]).map((item) => (
                      <button
                        className={cn(
                          'rounded-full px-4 py-2 text-sm font-bold transition',
                          mode === item ? 'bg-burgundy text-ivory shadow-sm' : 'text-brownroyal hover:bg-champagne/12',
                        )}
                        key={item}
                        onClick={() => setMode(item)}
                        type="button"
                      >
                        {item === 'signin' ? 'Sign In' : 'Sign Up'}
                      </button>
                    ))}
                  </div>
                  <form className="space-y-4" onSubmit={handleAuthSubmit}>
                    {mode === 'signup' && (
                      <>
                        <Field
                          error={errors.name}
                          label="Full name"
                          onChange={(value) => setAuthForm((current) => ({ ...current, name: value }))}
                          required
                          value={authForm.name}
                        />
                        <Field
                          error={errors.phone}
                          label="Phone number (optional)"
                          onChange={(value) => setAuthForm((current) => ({ ...current, phone: value }))}
                          value={authForm.phone}
                        />
                      </>
                    )}
                    <Field
                      error={errors.email}
                      label="Email address"
                      onChange={(value) => setAuthForm((current) => ({ ...current, email: value }))}
                      required
                      type="email"
                      value={authForm.email}
                    />
                    <Field
                      error={errors.password}
                      key={mode}
                      label="Password"
                      onChange={(value) => setAuthForm((current) => ({ ...current, password: value }))}
                      required
                      type="password"
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                      value={authForm.password}
                    />
                    {mode === 'signup' && (
                      <Field
                        error={errors.confirmPassword}
                        label="Confirm password"
                        onChange={(value) => setAuthForm((current) => ({ ...current, confirmPassword: value }))}
                        required
                        type="password"
                        autoComplete="new-password"
                        value={authForm.confirmPassword}
                      />
                    )}
                    <Alert errors={errors} message={message} />
                    <Button className="w-full" disabled={isSaving} type="submit">
                      {isSaving ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
                    </Button>
                    {mode === 'signup' && (
                      <p className="mt-3 text-center text-xs text-brownroyal/70 leading-relaxed">
                        By creating an account, you agree to our{' '}
                        <Link to="/terms-and-conditions" onClick={onClose} className="underline hover:text-burgundy">
                          Terms and Conditions
                        </Link>{' '}
                        and{' '}
                        <Link to="/privacy-policy" onClick={onClose} className="underline hover:text-burgundy">
                          Privacy Policy
                        </Link>.
                      </p>
                    )}
                  </form>
                </>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function ProfileHeader({ name, email, phone }: { name: string; email: string; phone: string }) {
  const primaryContact = email || phone
  return (
    <div className="rounded-lg border border-champagne/25 bg-marble p-4">
      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-oldgold">Account overview</p>
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 place-items-center rounded-full bg-burgundy text-ivory">
          <User className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <p className="font-serif text-2xl font-semibold text-burgundy">{name}</p>
          <p className="flex items-center gap-2 text-sm text-brownroyal/70">
            {email ? <Mail className="h-4 w-4" aria-hidden="true" /> : <Phone className="h-4 w-4" aria-hidden="true" />}
            {primaryContact}
          </p>
          {email && phone && <p className="mt-1 text-sm text-brownroyal/70">{phone}</p>}
        </div>
      </div>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  error,
  type = 'text',
  required = false,
  autoComplete,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  type?: 'text' | 'email' | 'password'
  required?: boolean
  autoComplete?: string
}) {
  const [visible, setVisible] = useState(false)
  const inputId = useId()
  return (
    <div className="block">
    <label className="block" htmlFor={inputId}>
      <span className="mb-2 block text-sm font-bold text-brownroyal">
        {label}
        {required && <span className="text-burgundy"> *</span>}
      </span>
    </label>
      <div className="relative">
      <input
        id={inputId}
        className={cn(
          'h-12 w-full rounded-full border bg-marble px-4 outline-none transition focus:border-burgundy',
          error ? 'border-burgundy' : 'border-champagne/35',
          type === 'password' && 'pr-14',
        )}
        onChange={(event) => onChange(event.target.value)}
        type={type === 'password' && visible ? 'text' : type}
        autoComplete={autoComplete ?? (type === 'email' ? 'email' : undefined)}
        required={required}
        aria-invalid={Boolean(error)}
        value={value}
      />
      {type === 'password' && <button type="button" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        aria-pressed={visible} onClick={() => setVisible(current => !current)}
        className="absolute right-1 top-0 grid h-12 w-12 place-items-center rounded-full text-burgundy focus-visible:outline-2 focus-visible:outline-burgundy">
        {visible ? <EyeOff aria-hidden="true" className="h-5 w-5" /> : <Eye aria-hidden="true" className="h-5 w-5" />}
      </button>}
      </div>
      {error && <span className="mt-1 block text-xs font-semibold text-burgundy">{error}</span>}
    </div>
  )
}

function Alert({ errors, message }: { errors: FieldErrors; message: string }) {
  if (errors.form) {
    return <p role="alert" className="rounded-lg border border-burgundy/20 bg-burgundy/8 px-4 py-3 text-sm font-semibold text-burgundy">{errors.form}</p>
  }
  if (message) {
    return <p role="status" className="rounded-lg border border-[#2f8f5b]/20 bg-[#2f8f5b]/10 px-4 py-3 text-sm font-semibold text-[#2f8f5b]">{message}</p>
  }
  return null
}

function validateAuthForm(form: typeof emptyAuthForm, mode: AccountMode) {
  const errors: FieldErrors = {}
  if (mode === 'signup' && form.name.trim().length < 2) errors.name = 'Enter your full name.'
  if (!isValidEmail(form.email)) errors.email = 'Enter a valid email address.'

  if (form.phone.trim() && !isValidPhone(form.phone)) errors.phone = 'Enter a valid phone number.'
  if (mode === 'signup' ? !isStrongPassword(form.password) : form.password.length < 8) {
    errors.password = 'Use 8+ characters with uppercase, lowercase, number, and symbol.'
  }
  if (mode === 'signup' && form.password !== form.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.'
  }
  return errors
}

function validateProfileForm(form: CustomerProfileUpdate) {
  const errors: FieldErrors = {}
  if (form.name.trim().length < 2) errors.name = 'Enter your full name.'
  if (form.phone.trim() && !isValidPhone(form.phone)) errors.phone = 'Enter a valid phone number.'
  return errors
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

function isValidPhone(value: string) {
  return /^\+?[0-9\s().-]{7,20}$/.test(value.trim())
}

function isStrongPassword(value: string) {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,}$/.test(value)
}
