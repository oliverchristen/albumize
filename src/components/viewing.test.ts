import { describe, expect, it } from 'vitest'
import type { Photo } from '../analysis/types'
import { neighbour, showSimilar, startAt } from './viewing'

const photo = (id: number) => ({ id }) as Photo
const ids = (list: Photo[]) => list.map((p) => p.id)

describe('showSimilar', () => {
  // 4, 5 and 6 are similar.
  const group = [4, 5, 6].map(photo)
  const selected = [1, 4, 7].map(photo)
  const all = [1, 4, 5, 6, 7].map(photo)

  it('shows a photo outside the list in place of the open one, between the same neighbours', () => {
    const v = showSimilar(startAt(selected, 1), photo(5), group)
    expect(ids(v.list)).toEqual([1, 5, 7])
    expect(v.index).toBe(1)
  })

  it('goes on past the group when the list has all its photos', () => {
    const v = showSimilar(startAt(all, 2), photo(6), group)
    expect(ids(v.list)).toEqual([1, 6, 7])
    expect(v.index).toBe(1)
  })

  it('shows the photo opened first again after paging away and back', () => {
    const v = showSimilar(showSimilar(startAt(all, 2), photo(4), group), photo(6), group)
    expect(ids(v.list)).toEqual([1, 6, 7])
    expect(ids(v.base)).toEqual([1, 5, 7])
  })

  it('leaves the opened list as it was', () => {
    showSimilar(startAt(all, 2), photo(6), group)
    expect(ids(all)).toEqual([1, 4, 5, 6, 7])
  })
})

describe('startAt', () => {
  it('shows the album to others only when asked', () => {
    expect(startAt([photo(1)], 0).show).toBe(false)
    expect(startAt([photo(1)], 0, true).show).toBe(true)
  })
})

describe('neighbour', () => {
  const group = [4, 5, 6].map(photo)

  it('goes through the group in both directions and stops at its ends', () => {
    expect(neighbour(group, group[1], -1)?.id).toBe(4)
    expect(neighbour(group, group[1], 1)?.id).toBe(6)
    expect(neighbour(group, group[0], -1)).toBeUndefined()
    expect(neighbour(group, group[2], 1)).toBeUndefined()
  })

  it('has none for a photo that is not in the group', () => {
    expect(neighbour(group, photo(9), 1)).toBeUndefined()
  })
})
