import { describe, expect, it } from 'vitest'
import { LANG_CODES } from '../languages'
import { isCheese, isFood, pastEndText } from './easterEggs'

describe('easter eggs', () => {
  it.each(LANG_CODES)('%s: "cheese" works however it is written', (lang) => {
    for (const x of ['cheese', ' Cheese ', 'CHEESE!']) expect(isCheese(x, lang), x).toBe(true)
    for (const x of ['', 'cheeseburger', 'cheese cake']) expect(isCheese(x, lang), x).toBe(false)
  })
  it('knows the word of a language only in that language', () => {
    expect(isCheese('Spaghetti', 'de')).toBe(true)
    expect(isCheese('Spaghetti', 'it')).toBe(false)
    expect(isCheese('ouistiti', 'fr')).toBe(true)
  })
  it('knows food only as the whole search', () => {
    expect(isFood('Essen', 'de')).toBe(true)
    expect(isFood('comida', 'es')).toBe(true)
    expect(isFood('Kinder beim Essen', 'de')).toBe(false)
  })
  it('ends with the duck', () => {
    expect([1, 2, 3, 4, 5, 99].map(pastEndText)).toEqual(['viewer.last', 'viewer.lastReally', 'viewer.lastNothing', 'viewer.lastDuck', 'viewer.lastDuck', 'viewer.lastDuck'])
  })
})
