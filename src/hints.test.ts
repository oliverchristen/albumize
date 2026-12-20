import { describe, expect, it } from 'vitest'
import { parseSeen } from './hints'

describe('parseSeen', () => {
  it('reads the saved ids', () => expect([...parseSeen('["grid","viewer"]')]).toEqual(['grid', 'viewer']))
  it('takes nothing saved as nothing seen', () => expect(parseSeen(null).size).toBe(0))
  it('ignores damaged values', () => {
    expect(parseSeen('{').size).toBe(0)
    expect(parseSeen('{"grid":true}').size).toBe(0)
    expect([...parseSeen('["grid",3]')]).toEqual(['grid'])
  })
})
