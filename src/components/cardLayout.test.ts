import { describe, expect, it } from 'vitest'
import { gridLayout, groupLayout } from './cardLayout'

describe('gridLayout', () => {
  it('fits as many columns of at least 170 px as the style sheet did', () => {
    // 5 * 170 + 4 * 14 = 906
    expect(gridLayout(10, 906, false).box(4)).toEqual({ left: 736, top: 0, width: 170, height: 170 })
    expect(gridLayout(10, 905, false).box(4)).toMatchObject({ left: 0 })
    expect(gridLayout(4, 312, true).box(3)).toEqual({ left: 0, top: 106, width: 100, height: 100 })
  })
  it('gives only the rows that touch the window', () => {
    const l = gridLayout(25_000, 906, false)
    expect(l.height).toBe(5000 * 184 - 14)
    expect(l.range(-1000, 100)).toEqual([0, 5])
    expect(l.range(184 * 100, 184 * 102)).toEqual([500, 510])
    expect(l.range(l.height - 10, l.height + 1000)).toEqual([24_995, 25_000])
    expect(l.range(l.height + 500, l.height + 1000)).toEqual([25_000, 25_000])
    expect(gridLayout(7, 906, false).range(180, 400)).toEqual([5, 7])
  })
  it('is empty without photos', () => {
    expect(gridLayout(0, 906, false)).toMatchObject({ height: 0 })
    expect(gridLayout(0, 906, false).range(0, 900)).toEqual([0, 0])
  })
})

describe('groupLayout', () => {
  it('puts small groups side by side and starts a new line when one does not fit', () => {
    // Two photos: 334 px. Three: 508 px.
    const l = groupLayout([2, 3, 2], 900, false)
    expect(l.box(0)).toMatchObject({ left: 0, top: 0, width: 334 })
    expect(l.box(1)).toMatchObject({ left: 362, top: 0, width: 508 })
    expect(l.box(2)).toMatchObject({ left: 0, width: 334 })
    expect(l.box(2).top).toBeGreaterThan(l.box(0).height)
  })
  it('wraps a large group into rows', () => {
    // 5 columns of 170 at 906 px: (906 + 14) / (140 + 14) = 5
    expect(groupLayout([12], 906, false).box(0).height).toBeCloseTo(33 + 3 * 170 + 2 * 14)
    expect(groupLayout([4], 312, true).box(0)).toMatchObject({ width: 312, height: 33 + 206 })
  })
  it('gives the groups that touch the window, also beside a taller one', () => {
    const l = groupLayout([12, ...Array.from({ length: 2000 }, () => 2)], 1600, false)
    const [from, to] = l.range(l.height / 2, l.height / 2 + 900)
    for (let i = 0; i < 2001; i++) {
      const b = l.box(i)
      if (b.top + b.height > l.height / 2 && b.top < l.height / 2 + 900) { expect(i).toBeGreaterThanOrEqual(from); expect(i).toBeLessThan(to) }
    }
    expect(to - from).toBeLessThan(40)
  })
})
