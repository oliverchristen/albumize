import { describe, expect, it } from 'vitest'
import { engineMemory, MAX_PAGES, WANT_PAGES } from './engineMemory'

/** A browser whose memories can grow to `reach(maximum)` pages; undefined: refused. */
function browser(reach: (maximum: number) => number | undefined) {
  const made: { maximum: number; pages: number }[] = []
  const create = (maximum: number) => {
    const limit = reach(maximum)
    if (limit === undefined) throw new RangeError('Out of memory')
    const m = { maximum, pages: 256, grow(n: number) { if (m.pages + n > limit) throw new RangeError('grow'); m.pages += n } }
    made.push(m)
    return m as unknown as WebAssembly.Memory
  }
  return { get: () => engineMemory(create) as unknown as { maximum: number; pages: number }, made }
}

describe('engineMemory', () => {
  it('takes 4 GB where the browser allows it', () => {
    const b = browser((max) => max)
    expect(b.get()).toMatchObject({ maximum: 65536, pages: WANT_PAGES })
    expect(b.made).toHaveLength(1)
  })
  it('takes a smaller maximum when the browser refuses 4 GB (Safari)', () => {
    expect(browser((max) => (max > 20000 ? undefined : max)).get().maximum).toBe(16384)
  })
  it('does not take a memory that cannot grow (32-bit browser)', () => {
    const b = browser((max) => (max > 6144 ? 256 : max))
    expect(b.get().maximum).toBe(6144)
    // Not 2 GB, 1 GB and 512 MB: they would get as little.
    expect(b.made).toHaveLength(2)
  })
  it('takes the largest one when none is large enough', () => {
    expect(browser((max) => (max === 6144 ? 3900 : max === 4096 ? 2900 : 256)).get().maximum).toBe(6144)
  })
  it('fails before the download when all are far too small', () => {
    expect(() => browser(() => 1280).get()).toThrow('Out of memory: 80 MB')
  })
  it('passes the error on when the browser allows none', () => {
    const tried: number[] = []
    expect(() => engineMemory((max) => { tried.push(max); throw new RangeError('Out of memory') })).toThrow('Out of memory')
    expect(tried).toEqual(MAX_PAGES)
  })
})
