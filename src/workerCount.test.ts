import { describe, expect, it } from 'vitest'
import { workerCount } from './workerCount'

describe('workerCount', () => {
  it('gives phones that do not tell their memory (iPhone) three workers', () => {
    expect(workerCount(6, undefined, true)).toBe(3)
  })
  it('keeps six workers for phones with 8 GB and two for smaller ones', () => {
    expect(workerCount(8, 8, true)).toBe(6)
    expect(workerCount(8, 4, true)).toBe(2)
  })
  it('gives computers one worker per two cores, up to 8', () => {
    expect(workerCount(32, undefined, false)).toBe(8)
    expect(workerCount(8, 8, false)).toBe(4)
    expect(workerCount(32, 4, false)).toBe(4)
  })
  it('always gives at least one worker', () => {
    expect(workerCount(1, undefined, true)).toBe(1)
    expect(workerCount(2, 8, false)).toBe(1)
  })
})
