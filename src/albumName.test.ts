import { describe, expect, it } from 'vitest'
import { suggestName } from './albumName'

/** Intl puts thin and narrow spaces around the dash; plain spaces read better in a test. */
const name = (times: number[], lang: string) => suggestName(times, lang).replace(/[\u2009\u202f]/g, ' ')
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()

describe('suggestName', () => {
  it('names one day, a few days and a longer time', () => {
    expect(name([at(2026, 7, 12), at(2026, 7, 12)], 'de')).toBe('12. Juli 2026')
    expect(name([at(2026, 7, 19), at(2026, 7, 12)], 'de')).toBe('12.–19. Juli 2026')
    expect(name([at(2026, 6, 28), at(2026, 7, 3)], 'de')).toBe('28. Juni – 3. Juli 2026')
    expect(name([at(2026, 6, 1), at(2026, 8, 3)], 'de')).toBe('Juni–August 2026')
    expect(name([at(2026, 7, 12), at(2026, 7, 19)], 'en')).toBe('July 12 – 19, 2026')
  })
  it('is empty without dates', () => {
    expect(name([], 'de')).toBe('')
  })
  it('leaves out a few photos with a wrong date', () => {
    const times = [at(1970, 1, 1), ...Array.from({ length: 60 }, (_, i) => at(2026, 7, 12 + (i % 8)))]
    expect(name(times, 'de')).toBe('12.–19. Juli 2026')
  })
})
