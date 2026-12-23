import { describe, expect, it } from 'vitest'
import { filterFaq } from './faqFilter'

const groups = [
  { title: 'Datenschutz', items: [{ id: 'upload', q: 'Werden meine Fotos hochgeladen?', a: 'Nein.' }, { id: 'models', q: 'Woher kommen die Modelle?', a: 'Von Hugging Face.' }] },
  { title: 'Export', items: [{ id: 'android', q: 'Wie exportiere ich auf Android?', a: 'Ähnlich wie sonst.' }] },
]

describe('filterFaq', () => {
  it('keeps everything without a query', () => expect(filterFaq(groups, '  ')).toBe(groups))
  it('finds words in questions and answers, ignoring case and accents', () => {
    expect(filterFaq(groups, 'hugging').map((g) => g.items.map((i) => i.q))).toEqual([['Woher kommen die Modelle?']])
    expect(filterFaq(groups, 'ahnlich')[0].title).toBe('Export')
  })
  it('needs every word and drops empty groups', () => {
    expect(filterFaq(groups, 'fotos android')).toEqual([])
    expect(filterFaq(groups, 'datenschutz')[0].items).toHaveLength(2)
  })
})
