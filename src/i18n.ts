import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { isLang, LANG_CODES, LANGUAGES, PAGE_PATH, pathLanguage, POLICY_PATH, PRINCIPLES_PATH, type Lang } from './languages'
import de from './locales/de.json'
import en from './locales/en.json'
import es from './locales/es.json'
import fr from './locales/fr.json'
import it from './locales/it.json'

export const UI_LANGUAGES = LANGUAGES
export { pathLanguage }

const STORAGE_KEY = 'albumize/ui-language'

/**
 * The language's address (/fr/ …), else the language the user picked, else the first supported language in the
 * browser settings, else English.
 */
export function startLanguage(saved: string | null, browser: readonly string[], path = '/'): Lang {
  const fromPath = pathLanguage(path)
  if (fromPath) return fromPath
  if (isLang(saved)) return saved
  for (const l of browser) {
    const base = l.toLowerCase().slice(0, 2)
    if (isLang(base)) return base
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

/** The site root, fixed at start: the address changes with the language, so later document.baseURI may not be it. */
const ROOT = new URL('./', document.baseURI)
/** The current language, as a supported code; English when unknown, as in `startLanguage` and `fallbackLng`. */
const current = (): Lang => (isLang(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'en')
/** The app's address in the current (or given) language. */
export const pageUrl = (lng: Lang = current()) => new URL(PAGE_PATH[lng], ROOT).href
/** The privacy policy's address in the current language. */
export const policyUrl = (lng: Lang = current()) => new URL(POLICY_PATH[lng], ROOT).href
/** The principles page's address in the current language. */
export const principlesUrl = (lng: Lang = current()) => new URL(PRINCIPLES_PATH[lng], ROOT).href

/** Switches the language and remembers the choice; without one, the browser setting decides on each visit. */
export function chooseLanguage(lng: Lang) {
  void i18n.changeLanguage(lng)
  // The address follows, so a shared link opens in the same language.
  const url = new URL(pageUrl(lng))
  if (url.pathname !== location.pathname) history.replaceState(history.state, '', url.pathname + location.search + location.hash)
  try {
    localStorage.setItem(STORAGE_KEY, lng)
  } catch {
    // ignore
  }
}

const texts = { de, en, fr, it, es }
i18n.use(initReactI18next).init({
  resources: Object.fromEntries(LANG_CODES.map((l) => [l, { translation: texts[l] }])),
  lng: startLanguage(savedLanguage(), navigator.languages ?? [navigator.language], location.pathname),
  fallbackLng: 'en',
  supportedLngs: LANG_CODES,
  interpolation: { escapeValue: false },
})
document.documentElement.lang = i18n.language

i18n.on('languageChanged', (lng) => { document.documentElement.lang = lng })

export default i18n
