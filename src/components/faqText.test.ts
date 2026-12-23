import { describe, expect, it } from 'vitest'
import { blocks, plain } from './faqText'

describe('faq text', () => {
  const a = 'Intro **bold**.\n\n- **One:** first\n- second\n\nEnd.'
  it('splits paragraphs and lists', () => {
    expect(blocks(a)).toEqual([
      { list: false, text: 'Intro **bold**.' },
      { list: true, items: ['**One:** first', 'second'] },
      { list: false, text: 'End.' },
    ])
  })
  it('numbers steps', () => {
    expect(blocks('1. **One:** first\n2. second')).toEqual([{ list: true, ordered: true, items: ['**One:** first', 'second'] }])
    expect(plain('1. **One:** first\n2. second')).toBe('1. One: first\n2. second')
  })
  it('gives plain text without markup', () => expect(plain(a)).toBe('Intro bold.\n• One: first\n• second\nEnd.'))
})
