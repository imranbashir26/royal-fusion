import {captureViewFragment} from './services/guestOrderViewClient'
import { AnimatePresence } from 'framer-motion'
import type { ElementType, ReactNode } from 'react'
import { lazy, Suspense, useCallback, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AdminAuthProvider, useAdminAuth } from './admin/AdminAuthProvider'
import { PageTransition } from './components/animations/PageTransition'
import { Preloader } from './components/animations/Preloader'
import { Layout } from './components/layout/Layout'
import { SeoManager } from './components/layout/SeoManager'
import { PolicyDelivery } from './components/policies/PolicyDelivery'
import { RouteScrollManager } from './components/layout/RouteScrollManager'
import { StorefrontProvider } from './storefront/StorefrontProvider'
import { PublicBlogProvider, type BlogIntegration } from './blog/PublicBlogProvider'
import {RouteMetadataProvider} from './services/RouteMetadataProvider'

const AdminLoginPage = lazy(() => import('./admin/AdminLoginPage').then((module) => ({ default: module.AdminLoginPage })))
const AdminRoutes = lazy(() => import('./admin/AdminRoutes').then((module) => ({ default: module.AdminRoutes })))
const AboutPage = lazy(() => import('./pages/AboutPage').then((module) => ({ default: module.AboutPage })))
const AttarsPage = lazy(() => import('./pages/AttarsPage').then((module) => ({ default: module.AttarsPage })))
const BlogDetailsPage = lazy(() => import('./pages/BlogDetailsPage').then((module) => ({ default: module.BlogDetailsPage })))
const BlogsPage = lazy(() => import('./pages/BlogsPage').then((module) => ({ default: module.BlogsPage })))
const CartPage = lazy(() => import('./pages/CartPage').then((module) => ({ default: module.CartPage })))
const CheckoutPage = lazy(() => import('./pages/CheckoutPage').then((module) => ({ default: module.CheckoutPage })))
const CheckoutSuccessPage = lazy(() => import('./pages/CheckoutSuccessPage').then((module) => ({ default: module.CheckoutSuccessPage })))
const GuestOrderViewPage = lazy(() => import('./pages/GuestOrderViewPage').then(module => ({default:module.GuestOrderViewPage})))
const CollectionsPage = lazy(() => import('./pages/CollectionsPage').then((module) => ({ default: module.CollectionsPage })))
const ContactPage = lazy(() => import('./pages/ContactPage').then((module) => ({ default: module.ContactPage })))
const DiscoveryPacksPage = lazy(() => import('./pages/DiscoveryPacksPage').then((module) => ({ default: module.DiscoveryPacksPage })))
const FragranceFinderPage = lazy(() => import('./pages/FragranceFinderPage').then((module) => ({ default: module.FragranceFinderPage })))
const RequestFragrancePage = lazy(() => import('./pages/RequestFragrancePage').then((module) => ({ default: module.RequestFragrancePage })))
const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })))
const ProductDetailsPage = lazy(() => import('./pages/ProductDetailsPage').then((module) => ({ default: module.ProductDetailsPage })))
const ShopPage = lazy(() => import('./pages/ShopPage').then((module) => ({ default: module.ShopPage })))
const TesterPackDetailsPage = lazy(() => import('./pages/TesterPackDetailsPage').then((module) => ({ default: module.TesterPackDetailsPage })))
const WishlistPage = lazy(() => import('./pages/WishlistPage').then((module) => ({ default: module.WishlistPage })))
const PrivacyPolicyPage = lazy(() => import('./pages/PrivacyPolicyPage').then((module) => ({ default: module.PrivacyPolicyPage })))
const TermsPage = lazy(() => import('./pages/TermsPage').then((module) => ({ default: module.TermsPage })))
const ShippingPolicyPage = lazy(() => import('./pages/ShippingPolicyPage').then((module) => ({ default: module.ShippingPolicyPage })))
const ReturnsRefundsPage = lazy(() => import('./pages/ReturnsRefundsPage').then((module) => ({ default: module.ReturnsRefundsPage })))

function App({ blogIntegration }: { blogIntegration?: BlogIntegration } = {}) {
  const location = useLocation()
  if(location.pathname === '/orders/view'){captureViewFragment();return <Suspense fallback={<FullscreenLoader label="Opening private order page..." />}><GuestOrderViewPage /></Suspense>}
  return (
    <StorefrontProvider legacyBlogs={blogIntegration?.enabled !== true}>
      <AdminAuthProvider>
        <PublicBlogProvider integration={blogIntegration}><RouteMetadataProvider>
        <SeoManager />
        <Routes>
          <Route
            path="/admin/login"
            element={
              <Suspense fallback={<FullscreenLoader label="Loading admin login..." />}>
                <AdminLoginPage />
              </Suspense>
            }
          />
          <Route
            path="/admin/*"
            element={
              <ProtectedAdminRoute>
                <Suspense fallback={<FullscreenLoader label="Loading admin dashboard..." />}>
                  <AdminRoutes />
                </Suspense>
              </ProtectedAdminRoute>
            }
          />
          <Route path="/*" element={<PublicApp />} />
        </Routes>
        <RouteScrollManager />
        </RouteMetadataProvider></PublicBlogProvider>
      </AdminAuthProvider>
    </StorefrontProvider>
  )
}

function PublicApp() {
  const [isIntroVisible, setIsIntroVisible] = useState(() => {
    return !window.sessionStorage.getItem('royal-fusion-intro-played')
  })

  const handleIntroComplete = useCallback(() => {
    window.sessionStorage.setItem('royal-fusion-intro-played', 'true')
    setIsIntroVisible(false)
  }, [])

  return (
    <Layout>
      <AnimatedRoutes />
      <AnimatePresence>
        {isIntroVisible && <Preloader onComplete={handleIntroComplete} />}
      </AnimatePresence>
    </Layout>
  )
}

function ProtectedAdminRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isAdministrator, isLoading } = useAdminAuth()

  if (isLoading) {
    return <FullscreenLoader label="Loading admin session..." />
  }

  if (!isAuthenticated) return <Navigate replace to="/admin/login" />
  if (!isAdministrator) {
    return <div className="grid min-h-screen place-items-center bg-marble px-4 text-center text-burgundy" role="alert">Administrator access is required.</div>
  }
  return children
}

function FullscreenLoader({ label }: { label: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-marble text-burgundy">
      <span className="font-semibold">{label}</span>
    </div>
  )
}

function publicPage(Page: ElementType) {
  return (
    <Suspense fallback={<main className="min-h-[100svh]" aria-busy="true" />}>
      <PageTransition>
        <Page />
      </PageTransition>
    </Suspense>
  )
}

function TesterPackRedirect() {
  const { slugOrId } = useParams()
  return <Navigate replace to={slugOrId ? `/discovery-packs/${slugOrId}` : '/discovery-packs'} />
}

function AnimatedRoutes() {
  const location = useLocation()

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={publicPage(HomePage)} />
        <Route path="/shop" element={publicPage(ShopPage)} />
        <Route path="/product/:slug" element={publicPage(ProductDetailsPage)} />
        <Route path="/collections" element={publicPage(CollectionsPage)} />
        <Route path="/fragrance-finder" element={publicPage(FragranceFinderPage)} />
        <Route path="/request-a-fragrance" element={publicPage(RequestFragrancePage)} />
        <Route path="/discovery-packs" element={publicPage(DiscoveryPacksPage)} />
        <Route path="/discovery-packs/:slugOrId" element={publicPage(TesterPackDetailsPage)} />
        <Route path="/tester-packs" element={<Navigate replace to="/discovery-packs" />} />
        <Route path="/tester-packs/:slugOrId" element={<TesterPackRedirect />} />
        <Route path="/attars" element={publicPage(AttarsPage)} />
        <Route path="/blogs" element={publicPage(BlogsPage)} />
        <Route path="/blogs/:slug" element={publicPage(BlogDetailsPage)} />
        <Route path="/about" element={publicPage(AboutPage)} />
        <Route path="/account" element={<Navigate replace to="/" />} />
        <Route path="/contact" element={publicPage(ContactPage)} />
        <Route path="/cart" element={publicPage(CartPage)} />
        <Route path="/checkout" element={publicPage(CheckoutPage)} />
        <Route path="/checkout/success" element={publicPage(CheckoutSuccessPage)} />
        <Route path="/wishlist" element={publicPage(WishlistPage)} />
        <Route path="/privacy-policy" element={<PolicyDelivery policyKey="privacy-policy">{publicPage(PrivacyPolicyPage)}</PolicyDelivery>} />
        <Route path="/terms-and-conditions" element={<PolicyDelivery policyKey="terms-and-conditions">{publicPage(TermsPage)}</PolicyDelivery>} />
        <Route path="/terms" element={<Navigate replace to="/terms-and-conditions" />} />
        <Route path="/terms-of-service" element={<Navigate replace to="/terms-and-conditions" />} />
        <Route path="/shipping-policy" element={<PolicyDelivery policyKey="shipping-policy">{publicPage(ShippingPolicyPage)}</PolicyDelivery>} />
        <Route path="/returns-refunds" element={<PolicyDelivery policyKey="returns-refunds">{publicPage(ReturnsRefundsPage)}</PolicyDelivery>} />
        <Route path="/return-policy" element={<Navigate replace to="/returns-refunds" />} />
        <Route path="*" element={publicPage(NotFoundPage)} />
      </Routes>
    </AnimatePresence>
  )
}

export default App
