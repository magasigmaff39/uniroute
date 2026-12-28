import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './context/ToastContext'
import { I18nProvider } from './i18n/I18nContext'
import { installErrorReporting } from './lib/telemetry'
import { initAnalytics } from './lib/analytics'

// Browser errors reach the admin panel (Ошибки → frontend).
installErrorReporting()
// Visitor statistics (Firebase Console → Analytics); production build only.
initAnalytics()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
)
