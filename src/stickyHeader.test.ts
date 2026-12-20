import { describe, expect, it } from 'vitest'
import { hideHeader } from './stickyHeader'

describe('hideHeader', () => {
  it('never hides on wide screens', () => {
    expect(hideHeader(false, 500, 900, 120, false)).toBe(false)
    expect(hideHeader(true, 500, 900, 120, false)).toBe(false)
  })
  it('hides when scrolling down on phones', () => {
    expect(hideHeader(false, 500, 520, 120, true)).toBe(true)
  })
  it('shows at once when scrolling up', () => {
    expect(hideHeader(true, 900, 880, 120, true)).toBe(false)
  })
  it('always shows near the top of the page', () => {
    expect(hideHeader(true, 100, 110, 120, true)).toBe(false)
    expect(hideHeader(true, 0, -40, 120, true)).toBe(false)
  })
  it('ignores small moves', () => {
    expect(hideHeader(true, 500, 497, 120, true)).toBe(true)
    expect(hideHeader(false, 500, 503, 120, true)).toBe(false)
  })
})
