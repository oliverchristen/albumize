import { describe, expect, it } from 'vitest'
import type { Photo } from '../analysis/types'
import { showSimilar, startAt } from './viewing'

const photo = (id: number) => ({ id }) as Photo
const ids = (list: Photo[]) => list.map((p) => p.id)

describe('showSimilar', () => {
  const base = [1, 4, 7].map(photo)

  it('shows a photo outside the list in place of the open one, between the same neighbours', () => {
    const v = showSimilar(startAt(base, 1), photo(5))
    expect(ids(v.list)).toEqual([1, 5, 7])
    expect(v.index).toBe(1)
  })

  it('replaces the earlier similar photo and leaves the opened list as it was', () => {
    const v = showSimilar(showSimilar(startAt(base, 1), photo(5)), photo(6))
    expect(ids(v.list)).toEqual([1, 6, 7])
    expect(ids(v.base)).toEqual([1, 4, 7])
  })

  it('goes to the place of a photo that is in the list', () => {
    expect(showSimilar(startAt(base, 0), photo(7))).toEqual(startAt(base, 2))
    expect(showSimilar(showSimilar(startAt(base, 1), photo(5)), photo(4))).toEqual(startAt(base, 1))
  })
})

describe('startAt', () => {
  it('shows the album to others only when asked', () => {
    expect(startAt([photo(1)], 0).show).toBe(false)
    expect(startAt([photo(1)], 0, true).show).toBe(true)
  })
})
