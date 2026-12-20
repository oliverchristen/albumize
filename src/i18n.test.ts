import { describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => {} } }))

describe('startLanguage', async () => {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { languages: ['en-US'], language: 'en-US' } })
  Object.defineProperty(globalThis, 'location', { configurable: true, value: { pathname: '/' } })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: {}, baseURI: 'https://albumize.pages.dev/' } })
  const { startLanguage } = await import('./i18n')
  it('keeps a language the user picked', () => expect(startLanguage('en', ['de-CH'])).toBe('en'))
  it('follows the browser: the first supported language', () => {
    expect(startLanguage(null, ['rm-CH', 'fr-CH', 'de-CH'])).toBe('fr')
    expect(startLanguage(null, ['it-IT', 'en'])).toBe('it')
    expect(startLanguage(null, ['es-419'])).toBe('es')
  })
  it('falls back to English', () => expect(startLanguage(null, ['pt-BR', 'nl'])).toBe('en'))
  it('ignores an unknown saved language', () => expect(startLanguage('xx', ['de-CH'])).toBe('de'))
  it('lets the address win', () => {
    expect(startLanguage('de', ['de-CH'], '/en/')).toBe('en')
    expect(startLanguage('de', ['de-CH'], '/fr/')).toBe('fr')
    expect(startLanguage('de', ['de-CH'], '/it')).toBe('it')
    expect(startLanguage('fr', ['de-CH'], '/es/privacidad/')).toBe('es')
    expect(startLanguage('de', ['de-CH'], '/enter')).toBe('de')
    expect(startLanguage('fr', ['de-CH'], '/de/')).toBe('fr')
  })
})
