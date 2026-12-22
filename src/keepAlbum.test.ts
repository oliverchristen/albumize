import { describe, expect, it } from 'vitest'
import { toDrop } from './keepAlbum'

describe('toDrop', () => {
  it('drops only as many of the oldest copies as needed', () => {
    expect(toDrop(50, 100, [30, 30])).toBe(0)
    expect(toDrop(120, 100, [30, 30])).toBe(1)
    expect(toDrop(150, 100, [30, 30])).toBe(2)
  })
  it('drops nothing when the photos never fit', () => { expect(toDrop(200, 100, [30, 30])).toBeNull() })
  it('tries without dropping when the free space is unknown', () => { expect(toDrop(200, undefined, [30])).toBe(0) })
})
