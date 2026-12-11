import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from '@/components/shadcn/toast'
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
        {/* Messages stay four seconds unless a call asks for longer. */}
        <Toaster timeout={4000} />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
