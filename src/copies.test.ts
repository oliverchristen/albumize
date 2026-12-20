import { describe, expect, it } from 'vitest'
import { planCopies } from './copies'

const file = (name: string, lastModified = 1) => new File(['x'], name, { type: 'image/jpeg', lastModified })

describe('planCopies', () => {
  it('gives names already in the copy a number, also for photos added later', () => {
    const manifest = {}
    expect(planCopies([file('a.jpg'), file('A.jpg', 2)], manifest).map(([n]) => n)).toEqual(['a.jpg', 'A_2.jpg'])
    // "a_2.jpg" is taken by "A_2.jpg": names in a copy do not depend on case.
    expect(planCopies([file('a.jpg', 3)], manifest).map(([n]) => n)).toEqual(['a_3.jpg'])
    expect(manifest).toMatchObject({ 'a.jpg': { name: 'a.jpg', lastModified: 1 }, 'A_2.jpg': { name: 'A.jpg', lastModified: 2 } })
  })
})
