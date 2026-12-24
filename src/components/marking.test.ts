import { describe, expect, it } from 'vitest'
import { markRange, toggleMark } from './marking'

const ids = [5, 3, 9, 1, 7]

describe('marking', () => {
  it('marks and unmarks a photo, and leaves the old marks as they are', () => {
    const marks = new Set([3])
    expect([...toggleMark(marks, 9)]).toEqual([3, 9])
    expect([...toggleMark(marks, 3)]).toEqual([])
    expect([...marks]).toEqual([3])
  })
  it('marks a range in the order shown, forwards and backwards', () => {
    expect([...markRange(new Set([3]), ids, 3, 1)].sort()).toEqual([1, 3, 9])
    expect([...markRange(new Set([1]), ids, 1, 3)].sort()).toEqual([1, 3, 9])
  })
  it('marks only the photo when there is no start, or it no longer shows', () => {
    expect([...markRange(new Set(), ids, null, 9)]).toEqual([9])
    expect([...markRange(new Set([42]), ids, 42, 9)]).toEqual([42, 9])
  })
})
