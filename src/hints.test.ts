import { describe, expect, it } from 'vitest'
import { deviceHintFits, parseSeen } from './hints'

describe('parseSeen', () => {
  it('reads the saved ids', () => expect([...parseSeen('["grid","viewer"]')]).toEqual(['grid', 'viewer']))
  it('takes nothing saved as nothing seen', () => expect(parseSeen(null).size).toBe(0))
  it('ignores damaged values', () => {
    expect(parseSeen('{').size).toBe(0)
    expect(parseSeen('{"grid":true}').size).toBe(0)
    expect([...parseSeen('["grid",3]')]).toEqual(['grid'])
  })
})

describe('deviceHintFits', () => {
  const phone = { width: 390, height: 844 }
  it('shows on a phone from 300 photos on', () => {
    expect(deviceHintFits(299, true, phone)).toBe(false)
    expect(deviceHintFits(300, true, phone)).toBe(true)
  })
  it('shows on a phone held sideways', () => expect(deviceHintFits(300, true, { width: 844, height: 390 })).toBe(true))
  it('does not show on tablets', () => {
    expect(deviceHintFits(5000, true, { width: 744, height: 1133 })).toBe(false)
    expect(deviceHintFits(5000, true, { width: 1280, height: 800 })).toBe(false)
  })
  it('does not show on a computer, however small its screen', () => expect(deviceHintFits(5000, false, { width: 800, height: 500 })).toBe(false))
})
