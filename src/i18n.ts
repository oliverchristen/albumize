import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import de from './locales/de.json'
import en from './locales/en.json'

export const UI_LANGUAGES = [
  { code: 'de', label: 'DE', name: 'Deutsch' },
  { code: 'en', label: 'EN', name: 'English' },
] as const

const STORAGE_KEY = 'albumize/ui-language'

/** The page's language from its address: /en/ is English, the root German. */
export const pathLanguage = (path: string): 'de' | 'en' | null => (/^\/en(\/|$)/.test(path) ? 'en' : null)

/**
 * The /en/ address, else the language the user picked, else the first of German or English in the browser settings,
 * else English.
 */
export function startLanguage(saved: string | null, browser: readonly string[], path = '/'): 'de' | 'en' {
  const fromPath = pathLanguage(path)
  if (fromPath) return fromPath
  if (saved === 'de' || saved === 'en') return saved
  for (const l of browser) {
    const base = l.toLowerCase().slice(0, 2)
    if (base === 'de' || base === 'en') return base
  }
  return 'en'
}

function savedLanguage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/** Switches the language and remembers the choice; without one, the browser setting decides on each visit. */
export function chooseLanguage(lng: 'de' | 'en') {
  void i18n.changeLanguage(lng)
  // The address follows, so a shared link opens in the same language.
  const url = new URL(lng === 'en' ? 'en/' : './', document.baseURI)
  if (url.pathname !== location.pathname) history.replaceState(history.state, '', url.pathname + location.search + location.hash)
  try {
    localStorage.setItem(STORAGE_KEY, lng)
  } catch {
    // ignore
  }
}

i18n.use(initReactI18next).init({
  resources: { de: { translation: de }, en: { translation: en } },
  lng: startLanguage(savedLanguage(), navigator.languages ?? [navigator.language], location.pathname),
  fallbackLng: 'de',
  interpolation: { escapeValue: false },
})
document.documentElement.lang = i18n.language

i18n.on('languageChanged', (lng) => { document.documentElement.lang = lng })

export default i18n
