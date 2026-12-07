// Loaded only by the isolated browser test, never by application routes.
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { PolicyDelivery } from '../../src/components/policies/PolicyDelivery'
import '../../src/index.css'

createRoot(document.getElementById('root')!).render(<BrowserRouter><PolicyDelivery policyKey="privacy-policy" enabled>
  <p>OBSOLETE STATIC FIXTURE MUST NEVER REPLACE CMS</p>
</PolicyDelivery></BrowserRouter>)
