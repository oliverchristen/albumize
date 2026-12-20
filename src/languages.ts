/**
 * The UI languages and their addresses. Shared by the app and the build (static pages, sitemap), so both agree.
 * German is the default at the root; every other language has its own folder, so search engines index each.
 */
export const LANGUAGES = [
  { code: 'de', label: 'DE', name: 'Deutsch' },
  { code: 'en', label: 'EN', name: 'English' },
  { code: 'fr', label: 'FR', name: 'Français' },
  { code: 'it', label: 'IT', name: 'Italiano' },
  { code: 'es', label: 'ES', name: 'Español' },
] as const

export type Lang = (typeof LANGUAGES)[number]['code']
export const LANG_CODES: readonly Lang[] = LANGUAGES.map((l) => l.code)
export const isLang = (s: unknown): s is Lang => LANG_CODES.includes(s as Lang)

/** The app's page, relative to the site root. */
export const PAGE_PATH: Record<Lang, string> = { de: '', en: 'en/', fr: 'fr/', it: 'it/', es: 'es/' }
/** The privacy policy, relative to the site root. */
export const POLICY_PATH: Record<Lang, string> = { de: 'datenschutz/', en: 'en/privacy/', fr: 'fr/confidentialite/', it: 'it/privacy/', es: 'es/privacidad/' }
/** The principles page, relative to the site root. */
export const PRINCIPLES_PATH: Record<Lang, string> = { de: 'grundsaetze/', en: 'en/principles/', fr: 'fr/principes/', it: 'it/principi/', es: 'es/principios/' }
/** Locale for dates and numbers. */
export const LOCALE: Record<Lang, string> = { de: 'de-CH', en: 'en-GB', fr: 'fr-CH', it: 'it-CH', es: 'es-ES' }

/** The language of an address: /en/, /fr/ … The root is German, so it gives null (the browser setting decides). */
export function pathLanguage(path: string): Lang | null {
  const m = /^\/([a-z]{2})(\/|$)/.exec(path)
  return m && m[1] !== 'de' && isLang(m[1]) ? m[1] : null
}
