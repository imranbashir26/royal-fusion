import './services/guestOrderViewClient'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { createBlogIntegration } from './services/blogIntegrationConfig'
import { installSettingsNavigationGuard } from './admin/useSettingsNavigationGuard'

const blogIntegration = createBlogIntegration(import.meta.env)
installSettingsNavigationGuard()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App blogIntegration={blogIntegration} />
    </BrowserRouter>
  </StrictMode>,
)
