import { describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({ initReactI18next: { type: '3rdParty', init: () => {} } }))

describe('startLanguage', async () => {
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { languages: ['en-US'], language: 'en-US' } })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: {} } })
  const { startLanguage } = await import('./i18n')
  it('keeps a language the user picked', () => expect(startLanguage('en', ['de-CH'])).toBe('en'))
  it('follows the browser: the first of German or English', () => expect(startLanguage(null, ['fr-CH', 'de-CH', 'en'])).toBe('de'))
  it('falls back to English', () => expect(startLanguage(null, ['fr-FR', 'it'])).toBe('en'))
})
