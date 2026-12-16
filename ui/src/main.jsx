import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { configure, AccessProvider, ThemeProvider } from '@xeplr/ui-account'
import App from './App.jsx'
import { registerMTs } from '@xeplr/ui-account'
import { tenancy } from './tenancy.js'
import './index.css'
import '@xeplr/ui-account/src/designs/theme.css'

// Auth requests are same-origin in dev — vite proxies /auth/api to AUTH_URL
// (see vite.config.js, which reads it from .env).
configure('')

// TENANCY — the same levels as the API. authFetch then sends the chosen
// company on every request.
registerMTs(tenancy.slots)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      {/* REQUIRED, not decoration. theme.css defines its colours only inside
          .xeplr-theme-* classes — there is no :root default — so without a
          theme wrapper every var(--xeplr-*) is undefined and the whole UI
          renders unstyled. */}
      {/* LIGHT by default (the person's call, 2026-12-16) for anyone who has
          not picked one; a theme picked in the settings menu is remembered
          on that browser and wins. */}
      <ThemeProvider theme="light">
        <AccessProvider>
          <App />
        </AccessProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>
)
