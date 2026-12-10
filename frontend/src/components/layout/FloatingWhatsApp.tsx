import { useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import whatsappLogo from '../../assets/icons/whatsapp-official.svg'
import { useStorefront } from '../../storefront/StorefrontProvider'
import { whatsappUrl } from '../../utils/contactDetails'
import './FloatingWhatsApp.css'

export function FloatingWhatsApp() {
  const { settings } = useStorefront()
  const { pathname } = useLocation()
  const href = whatsappUrl(settings.whatsappNumber)
  const [footerVisible, setFooterVisible] = useState(false)
  useEffect(() => {
    const footer = document.querySelector('footer')
    if (!footer) return
    const observer = new IntersectionObserver(([entry]) => setFooterVisible(entry.isIntersecting))
    observer.observe(footer)
    return () => observer.disconnect()
  }, [])
  // Leave purchase controls unobstructed. Contact links remain in the footer.
  if (!href || pathname === '/cart' || pathname.startsWith('/checkout')) return null

  return (
    <a
      aria-label="Chat on WhatsApp"
      className={`floating-whatsapp fixed z-30 grid h-12 w-12 place-items-center rounded-full bg-white shadow-2xl shadow-brownroyal/20 transition hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-royal-burgundy md:h-14 md:w-14 motion-reduce:transform-none${footerVisible ? ' invisible pointer-events-none' : ''}`}
      href={`${href}?text=Assalamualaikum%20Royal%20Fusion,%20I%20want%20to%20explore%20your%20perfumes.`}
      rel="noreferrer"
      target="_blank"
    >
      <img src={whatsappLogo} width={32} height={32} className="h-7 w-7 object-contain md:h-8 md:w-8" alt="" aria-hidden="true" />
    </a>
  )
}
