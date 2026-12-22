import { describe, expect, it } from 'vitest'
import { LANG_CODES } from '../languages'

const files = import.meta.glob<Record<string, unknown>>('./*.json', { eager: true, import: 'default' })

/** The start page and the controls name the benefit, not the technology. Only the FAQ (and the privacy policy) says "AI". */
describe('wording', () => {
  it.each(LANG_CODES)('%s: "AI" stands only in the FAQ', (lang) => {
    const { faq, ...ui } = files[`./${lang}.json`]
    expect(JSON.stringify(ui)).not.toMatch(/\b(KI|AI|IA)\b/)
    expect(JSON.stringify(faq)).toMatch(/\b(KI|AI|IA)\b/)
  })
})
