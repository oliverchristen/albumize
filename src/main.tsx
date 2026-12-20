import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts ship with the app, so no request goes to a font CDN.
import '@fontsource/plus-jakarta-sans/latin-400.css'
import '@fontsource/plus-jakarta-sans/latin-600.css'
import '@fontsource/plus-jakarta-sans/latin-800.css'
import './i18n'
// Catches the browser's install event early, before the offer is shown.
import './install'
import './index.css'
import App from './App'

// Offline use after the first visit (see src/build/sw.ts). Not in development, where files change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { scope: new URL('./', document.baseURI).pathname }).catch(() => {})
}

// A reload keeps the history entries of the overview (#album) and the viewer (#photo), but the photos are gone and the
// start page shows. Go back to the start page's own entry, so the back button does not have to pass empty entries.
const above = history.state?.viewer === true ? 2 : history.state?.work === true ? 1 : 0
if (above) history.go(-above)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
