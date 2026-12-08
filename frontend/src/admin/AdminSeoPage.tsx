import { Link } from 'react-router-dom'
import { AdminSeoSettingsPage } from './AdminPhase3Pages'

export function AdminSeoPage({ initialMode = 'seo' }: { initialMode?: 'seo' | 'editable-pages' }) {
  void initialMode
  return (
    <div className="space-y-5">
      <p className="text-sm text-brownroyal/70">Static-page SEO is managed here. <Link to="/admin/editable-pages" className="underline">Custom Policy Pages</Link> manages policy content preparation separately.</p>
      <AdminSeoSettingsPage />
    </div>
  )
}
