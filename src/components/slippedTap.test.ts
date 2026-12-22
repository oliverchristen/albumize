import { describe, expect, it } from 'vitest'
import { isTap } from './slippedTap'

describe('isTap', () => {
  it('takes a short touch that slipped a little', () => {
    expect(isTap(0, 0, 80)).toBe(true)
    expect(isTap(-12, 17, 150)).toBe(true)
  })

  it('leaves a scroll and a long touch alone', () => {
    expect(isTap(60, 0, 100)).toBe(false)
    expect(isTap(0, 10, 600)).toBe(false)
  })
})
