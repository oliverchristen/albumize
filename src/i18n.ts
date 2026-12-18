import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import de from './locales/de.json'
import en from './locales/en.json'

export const UI_LANGUAGES = [
  { code: 'de', label: 'Deutsch' },
  { code: 'en', label: 'English' },
] as const

const STORAGE_KEY = 'albumize/ui-language'

function savedLanguage(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? 'de'
  } catch {
    return 'de'
  }
}

i18n.use(initReactI18next).init({
  resources: { de: { translation: de }, en: { translation: en } },
  lng: savedLanguage(),
  fallbackLng: 'de',
  interpolation: { escapeValue: false },
})
document.documentElement.lang = i18n.language

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
  try {
    localStorage.setItem(STORAGE_KEY, lng)
  } catch {
    // ignore
  }
})

export default i18n
