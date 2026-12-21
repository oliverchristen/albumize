import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from './selection/select'
import { parseSettings } from './settings'

describe('parseSettings', () => {
  it('keeps valid values', () => {
    const s = { target: 80, weight: 30, similarity: 5, blur: 0, eyes: false, docs: false, spread: false }
    expect(parseSettings(s)).toEqual(s)
  })
  it('gives damaged, missing or out-of-range values their default or limit', () => {
    expect(parseSettings({ target: '80', weight: 250, similarity: -3, blur: null, eyes: 'yes' })).toEqual({
      ...DEFAULT_SETTINGS, weight: 100, similarity: 1,
    })
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings([1, 2])).toEqual(DEFAULT_SETTINGS)
  })
})
