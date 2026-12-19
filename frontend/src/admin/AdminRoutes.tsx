import { Navigate, Route, Routes } from 'react-router-dom'
import { AdminDashboardPage } from './AdminDashboardPage'
import { AdminReportsPage } from './AdminReportsPage'
import { AdminFragranceFinderPage } from './AdminFragranceFinderPage'
import { AdminCollectionsPage } from './AdminCollectionsPage'
import { AdminPromotionsPage } from './AdminPromotionsPage'
import { AdminTesterPacksPage } from './AdminTesterPacksPage'
import { AdminLayout } from './AdminLayout'
import { AdminOrdersPage } from './AdminOrdersPage'
import { AdminOrderDetailsPage } from './AdminOrderDetailsPage'
import { AdminResourceManager } from './AdminResourcePage'
import { AdminReviewsPage } from './AdminReviewsPage'
import { AdminBlogsPage } from './AdminBlogsPage'
import { AdminTestimonialsPage } from './AdminTestimonialsPage'
import { AdminSeoPage } from './AdminSeoPage'
import { AdminPolicyPages } from './AdminPolicyPages'
import { AdminSettingsPage } from './AdminSettingsPage'
import { AdminUsersPage } from './AdminUsersPage'
import { AdminContactMessagesPage } from './AdminContactMessagesPage'
import { AdminFragranceRequestsPage } from './AdminFragranceRequestsPage'
import { AdminWhatsAppPage } from './AdminWhatsAppPage'
import { AdminCustomersPage, AdminCouponsPage } from './AdminPhase3Pages'

export function AdminRoutes() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<Navigate replace to="dashboard" />} />
        <Route path="dashboard" element={<AdminDashboardPage />} />
        <Route path="reports" element={<AdminReportsPage />} />
        <Route path="tester-packs" element={<AdminTesterPacksPage />} />
        <Route path="products" element={<AdminResourceManager resource="products" />} />
        <Route path="categories" element={<AdminResourceManager resource="categories" />} />
        <Route path="collections" element={<AdminCollectionsPage />} />
        <Route path="fragrance-finder" element={<AdminFragranceFinderPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="orders/:id" element={<AdminOrderDetailsPage />} />
        <Route path="customers" element={<AdminCustomersPage />} />
        <Route path="coupons" element={<AdminCouponsPage />} />
        <Route path="banners" element={<AdminPromotionsPage />} />
        <Route path="blogs" element={<AdminBlogsPage />} />
        <Route path="testimonials" element={<AdminTestimonialsPage />} />
        <Route path="reviews" element={<AdminReviewsPage />} />
        <Route path="contact-messages" element={<AdminContactMessagesPage />} />
        <Route path="fragrance-requests" element={<AdminFragranceRequestsPage />} />
        <Route path="whatsapp" element={<AdminWhatsAppPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
        <Route path="seo" element={<AdminSeoPage key="seo" initialMode="seo" />} />
        <Route path="editable-pages" element={<AdminPolicyPages />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="*" element={<Navigate replace to="/admin/dashboard" />} />
      </Route>
    </Routes>
  )
}
