import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from '@/index';
import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from '@/features/auth';
import { installCsrfFetch } from '@/utils/installCsrfFetch';

// Attach the CSRF header to same-origin API calls before anything renders/fetches.
installCsrfFetch();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
)
