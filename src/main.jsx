import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from '@/index';
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '@/features/auth';
import { EntitlementProvider } from '@/features/entitlements';
import { OrganizationProvider } from '@/features/organization';
import { I18nProvider } from '@/features/i18n';
import { installCsrfFetch } from '@/utils/installCsrfFetch';

// Attach the CSRF header to same-origin API calls before anything renders/fetches.
installCsrfFetch();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {/* Outermost -- has no auth dependency, and public routes (landing page,
          /templates, /illustration, /poster) render outside ProtectedAppLayout, so
          translated copy must be available before/without a session. */}
      <I18nProvider>
        <AuthProvider>
          {/* Inside AuthProvider deliberately -- it re-fetches on sign-in, so it
              needs to observe auth state. */}
          <EntitlementProvider>
            <OrganizationProvider>
              <App />
            </OrganizationProvider>
          </EntitlementProvider>
        </AuthProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>
)
