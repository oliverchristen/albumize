import { describe, expect, it } from 'vitest'
import { secondsLeft } from './pipeline'

describe('time left while the folder is read', () => {
  it('takes the pace with files enough, not the slow pace of waiting for files', () => {
    // 1100 photos left, 16 s per photo while waiting, 4 photos per second with files enough, all files read.
    expect(secondsLeft({ left: 1100, perPhoto: 16, capacity: 4, toOpen: 0, openRate: 10 })).toBe(275)
  })

  it('waits for the files still to read when reading is slower', () => {
    // 1100 files left at 2 per second: 550 s, more than 275 s of analysis.
    expect(secondsLeft({ left: 1100, perPhoto: 16, capacity: 4, toOpen: 1100, openRate: 2 })).toBe(550)
  })

  it('uses the pace of the last photos until the analysis pace is measured', () => {
    expect(secondsLeft({ left: 100, perPhoto: 0.5, capacity: 0, toOpen: 0, openRate: 0 })).toBe(50)
  })
})
