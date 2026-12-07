import { BlogNavigationLink } from '../blog/BlogNavigationLink'
import { ArrowRight, Camera, Mail, MapPin, Music2, Phone, Users, Video } from 'lucide-react'
import logo from '../../assets/brand/logo.png'
import { publicAddress, publicEmail, publicPhone } from '../../utils/contactDetails'
import { useStorefront } from '../../storefront/StorefrontProvider'

const footerGroups = [
  {
    title: 'Shop',
    links: [
      { label: 'All Fragrances', to: '/shop' },
      { label: 'Best Sellers', to: '/shop?best=true' },
      { label: 'Gift Sets', to: '/shop?category=gift-sets' },
      { label: 'Attars', to: '/shop?category=attars' },
      { label: 'Testers', to: '/shop?category=testers' },
    ],
  },
  {
    title: 'Explore',
    links: [
      { label: 'Collections', to: '/collections' },
      { label: 'Fragrance Journal', to: '/blogs' },
      { label: 'Our Story', to: '/about' },
    ],
  },
  {
    title: 'Customer Care',
    links: [
      { label: 'Contact Us', to: '/contact' },
      { label: 'About & FAQs', to: '/about' },
      { label: 'Shipping Policy', to: '/shipping-policy' },
      { label: 'Returns & Exchanges', to: '/returns-refunds' },
      { label: 'Privacy Policy', to: '/privacy-policy' },
      { label: 'Terms & Conditions', to: '/terms-and-conditions' },
    ],
  },
]

function configuredSocialUrl(raw: string | undefined, domains: string[]) {
  try {
    const url = new URL(raw ?? '')
    const host = url.hostname.replace(/^www\./, '')
    return url.protocol === 'https:' &&
      domains.some((domain) => host === domain || host.endsWith(`.${domain}`)) &&
      url.pathname.length > 1
      ? url.toString()
      : ''
  } catch {
    return ''
  }
}

export function Footer() {
  const { settings } = useStorefront()
  const phone = publicPhone(settings.phoneNumber)
  const email = publicEmail(settings.emailAddress)
  const address = publicAddress(settings.businessAddress)
  const socialLinks = [
    { label: 'Instagram', href: configuredSocialUrl(settings.instagramLink, ['instagram.com']), icon: Camera },
    { label: 'Facebook', href: configuredSocialUrl(settings.facebookLink, ['facebook.com', 'fb.com']), icon: Users },
    { label: 'TikTok', href: configuredSocialUrl(settings.tiktokLink, ['tiktok.com']), icon: Music2 },
    { label: 'YouTube', href: configuredSocialUrl(settings.youtubeLink, ['youtube.com', 'youtu.be']), icon: Video },
  ].filter((link) => link.href)
  return (
    <footer className="bg-deep-wine text-warm-ivory">
        <div className="container-lux grid gap-x-8 gap-y-10 py-12 sm:grid-cols-2 sm:gap-x-10 md:py-14 lg:grid-cols-[1.2fr_1fr_1fr] xl:grid-cols-[1.5fr_0.9fr_0.9fr_1.15fr_1.25fr]">
          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
            <BlogNavigationLink className="inline-flex items-center gap-3 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-warm-ivory" to="/">
              <img alt="Royal Fusion logo" className="h-13 w-13 rounded-full bg-warm-ivory object-contain p-0.5" height={52} src={logo} width={52} />
              <span className="font-serif text-3xl font-semibold leading-none text-warm-ivory">Royal Fusion</span>
            </BlogNavigationLink>
            <p className="mt-5 max-w-[310px] text-sm leading-[1.7] text-warm-ivory/80">
              {settings.footerDescription && !settings.footerDescription.toLowerCase().includes('prototype')
                ? settings.footerDescription
                : 'Royal Fusion brings expressive fragrances and refined presentation together, creating scents for the moments that matter.'}
            </p>
            {socialLinks.length > 0 && (
              <div aria-label="Royal Fusion social profiles" className="mt-6 flex gap-2.5">
                {socialLinks.map(({ label, href, icon: Icon }) => (
                  <a
                    aria-label={label}
                    className="grid h-10 w-10 place-items-center rounded-lg border border-white/20 text-warm-ivory transition-colors hover:border-champagne hover:text-champagne focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warm-ivory motion-reduce:transition-none"
                    href={href}
                    key={label}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </a>
                ))}
              </div>
            )}
          </div>

          {footerGroups.map((group) => (
            <nav aria-label={group.title} className="min-w-0" key={group.title}>
              <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e0b861]">{group.title}</h2>
              <ul className="mt-5 space-y-2.5">
                {group.links.map(({ label, to }) => (
                  <li key={label}>
                    <BlogNavigationLink
                      className="inline-flex min-h-8 items-center rounded-sm text-sm leading-6 text-warm-ivory/85 transition-colors hover:text-champagne focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warm-ivory motion-reduce:transition-none"
                      to={to}
                    >
                      {label}
                    </BlogNavigationLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div className="min-w-0 sm:col-span-1 lg:col-span-2 xl:col-span-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#e0b861]">Contact</h2>
            <p className="mt-5 max-w-[240px] text-sm leading-[1.65] text-warm-ivory/80">
              Questions about fragrances or your order? We’re here to help.
            </p>
            <div className="mt-4 space-y-2.5 text-sm text-warm-ivory/85">
              {phone && (
                <a className="flex items-start gap-2 hover:text-champagne focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warm-ivory" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                  <Phone aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#e0b861]" />
                  {phone}
                </a>
              )}
              {email && (
                <a className="flex items-start gap-2 break-all hover:text-champagne focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warm-ivory" href={`mailto:${email}`}>
                  <Mail aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#e0b861]" />
                  {email}
                </a>
              )}
              {address && (
                <p className="flex items-start gap-2">
                  <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#e0b861]" />
                  {address}
                </p>
              )}
            </div>
            <BlogNavigationLink className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-champagne/60 px-5 py-2.5 text-sm font-semibold text-warm-ivory transition-colors hover:border-champagne hover:bg-champagne/10 hover:text-champagne focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-warm-ivory" to="/contact">
              Get in Touch <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </BlogNavigationLink>
          </div>
        </div>

        <div className="border-t border-white/15">
          <div className="container-lux flex flex-col items-center gap-2 py-5 text-center text-xs text-warm-ivory/75 sm:flex-row sm:justify-between sm:text-left">
            <p>© {new Date().getFullYear()} Royal Fusion. All rights reserved.</p>
            <p>Powered by Rapido Solutions Co.</p>
          </div>
        </div>
    </footer>
  )
}
