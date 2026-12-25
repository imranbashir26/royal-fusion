import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AccountModal } from '../account/AccountModal'
import { AnnouncementBar } from './AnnouncementBar'
import { CartDrawer } from './CartDrawer'
import { FloatingWhatsApp } from './FloatingWhatsApp'
import { Footer } from './Footer'
import { MobileBottomBar } from './MobileBottomBar'
import { Navbar, internalTrackingPath } from './Navbar'
import { SearchOverlay } from './SearchOverlay'

interface LayoutProps {
  children: ReactNode
}

export function Layout({ children }: LayoutProps) {
  const location = useLocation()
  const navigate = useNavigate()
  // A fixed UI destination only: never store identity, order details or claim codes.
  const [accountTab, setAccountTab] = useState<'profile' | 'orders'>(() => {
    try { return localStorage.getItem('rf:account-destination') === 'orders' ? 'orders' : 'profile' } catch { return 'profile' }
  })
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [isAccountOpen, setIsAccountOpen] = useState(location.pathname === '/account' && accountTab === 'orders')

  useEffect(() => {
    if (new URLSearchParams(location.search).get('account') !== 'orders') return
    try { localStorage.setItem('rf:account-destination', 'orders') } catch { /* The current panel still retains its destination. */ }
    setAccountTab('orders')
    setIsAccountOpen(true)
    const search = new URLSearchParams(location.search)
    search.delete('account')
    navigate({ pathname: internalTrackingPath(location.pathname), search: search.toString(), hash: location.hash }, { replace: true })
  }, [location, navigate])

  return (
    <div data-storefront-layout className="min-h-screen overflow-x-hidden pb-[calc(5rem+env(safe-area-inset-bottom))] text-brownroyal md:pb-0">
      <AnnouncementBar />
      <Navbar
        onAccountOpen={() => setIsAccountOpen(true)}
        onSearchOpen={() => setIsSearchOpen(true)}
      />
      {children}
      <Footer />
      <SearchOverlay isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
      <AccountModal initialTab={accountTab} isOpen={isAccountOpen} onClose={() => setIsAccountOpen(false)} />
      <CartDrawer />
      <FloatingWhatsApp />
      <MobileBottomBar onSearchOpen={() => setIsSearchOpen(true)} />
    </div>
  )
}
