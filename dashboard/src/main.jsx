import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { MotionConfig } from 'motion/react'
import { AuthProvider } from './lib/auth'
import ConfirmProvider from './components/ConfirmProvider'
import './index.css'
import './lib/theme'
import App from './App.jsx'

// Vite rewrites BASE_URL to '/admin/' for a production build and leaves it
// as '/' in dev, so the router follows wherever the SPA is mounted without
// a second place to keep in sync. React Router wants no trailing slash.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={basename}>
      <AuthProvider>
        {/* Movement stands down for anyone who asks their device for less. */}
        <MotionConfig reducedMotion="user">
          <ConfirmProvider>
            <App />
          </ConfirmProvider>
        </MotionConfig>
        <Toaster
          position="top-right"
          reverseOrder={false}
          gutter={8}
          toastOptions={{
            duration: 4000,
            style: {
              background: 'var(--color-paper)',
              color: 'var(--color-ink)',
              border: '1px solid var(--color-rule-2)',
              borderRadius: '8px',
              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
            },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
