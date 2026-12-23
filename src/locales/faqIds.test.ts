import { describe, expect, it } from 'vitest'
import { parseQuestion, questionHash, type Group } from '../components/faqFilter'
import { LANG_CODES } from '../languages'

const files = import.meta.glob<{ faq: { groups: Group[] } }>('./*.json', { eager: true, import: 'default' })
const ids = (lang: string) => files[`./${lang}.json`].faq.groups.map((g) => g.items.map((i) => i.id))

/** A link to a question opens the same question in every language. */
describe('links to questions', () => {
  it.each(LANG_CODES)('%s: the same ids in the same order as German', (lang) => expect(ids(lang)).toEqual(ids('de')))
  it('has one id per question', () => {
    const all = ids('de').flat()
    expect(new Set(all).size).toBe(all.length)
    for (const id of all) expect(parseQuestion(questionHash(id))).toBe(id)
  })
  it('knows no question in other addresses', () => {
    for (const h of ['', '#', '#faq', '#faq-', '#album/x', '#faq-a"]']) expect(parseQuestion(h)).toBeUndefined()
  })
})
