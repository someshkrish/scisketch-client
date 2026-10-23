import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App';
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '@/features/auth';
import { EntitlementProvider } from '@/features/entitlements';
import { OrganizationProvider } from '@/features/organization';
import { I18nProvider } from '@/features/i18n';
import { installApiBase } from '@/utils/apiBase';
import { installCsrfFetch } from '@/utils/installCsrfFetch';
import { installApiErrorReporter } from '@/utils/installApiErrorReporter';
import GlobalApiErrorToast from '@/components/GlobalApiErrorToast';

// Point `/api/...` at API_BASE_URL when set (no-op otherwise). Must be first: it is the innermost fetch wrapper.
installApiBase();
// Attach the CSRF header to same-origin API calls before anything renders/fetches.
installCsrfFetch();
// Must come after the CSRF install: it wraps the already-wrapped fetch to report 5xx/network failures.
installApiErrorReporter();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {/* Outermost -- has no auth dependency, and public routes (landing page,
          /templates, /illustration, /poster) render outside ProtectedAppLayout, so
          translated copy must be available before/without a session. */}
      <I18nProvider>
        <GlobalApiErrorToast />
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
