import { describe, expect, it } from 'vitest'
import { lastOpened } from './lastOpened'

describe('lastOpened', () => {
  const now = new Date(2026, 11, 21, 10).getTime()
  it('says nothing for today, and days for the last month', () => {
    expect(lastOpened(new Date(2026, 11, 21, 1).getTime(), 'de', now)).toBe('')
    expect(lastOpened(new Date(2026, 11, 20, 23).getTime(), 'de', now)).toBe('gestern')
    expect(lastOpened(new Date(2026, 11, 18).getTime(), 'de', now)).toBe('vor 3 Tagen')
    expect(lastOpened(new Date(2026, 9, 1).getTime(), 'de', now)).toBe('1.10.2026')
  })
})
