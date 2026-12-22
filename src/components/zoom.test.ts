import { describe, expect, it } from 'vitest'
import { clampView, pullView, swipeCloses, swipeDir, zoomAt } from './zoom'

const img = { w: 400, h: 300 }, box = { w: 400, h: 300 }

describe('zoom', () => {
  it('keeps the point under the fingers in place', () => {
    const v = zoomAt({ s: 1, x: 0, y: 0 }, 2, { x: 100, y: 50 }, img, box)
    expect(v).toEqual({ s: 2, x: -100, y: -50 })
    // the photo point that was at (100, 50) is still there: (100 - x) / s = (100 + 100) / 2 = 100
  })
  it('never zooms out below the fitted photo, and centres it again', () => {
    expect(zoomAt({ s: 2, x: -100, y: -50 }, 0.5, { x: 0, y: 0 }, img, box)).toEqual({ s: 1, x: 0, y: 0 })
  })
  it('does not pan past the edge of the photo', () => {
    expect(clampView({ s: 2, x: 999, y: -999 }, img, box)).toEqual({ s: 2, x: 200, y: -150 })
  })
})

describe('swipeDir', () => {
  it('pages forward to the left and back to the right', () => {
    expect(swipeDir(-80, 10)).toBe(1)
    expect(swipeDir(80, -10)).toBe(-1)
  })
  it('ignores short and mostly vertical moves', () => {
    expect(swipeDir(50, 0)).toBe(0)
    expect(swipeDir(80, 90)).toBe(0)
  })
})

describe('swipeCloses', () => {
  it('closes after a long pull down or a fast flick', () => {
    expect(swipeCloses(20, 150, 2000)).toBe(true)
    expect(swipeCloses(0, 60, 80)).toBe(true)
  })
  it('stays open after a short pull, a sideways swipe or a swipe up', () => {
    expect(swipeCloses(0, 80, 600)).toBe(false)
    expect(swipeCloses(0, 20, 10)).toBe(false)
    expect(swipeCloses(-160, 150, 200)).toBe(false)
    expect(swipeCloses(0, -200, 100)).toBe(false)
  })
})

describe('pullView', () => {
  it('follows the finger and shrinks the photo, down to a limit', () => {
    expect(pullView(30, 150)).toEqual({ s: 0.85, x: 30, y: 150, k: 0.5 })
    expect(pullView(0, 900)).toMatchObject({ s: 0.7, k: 1 })
  })
  it('does not go above its place', () => {
    expect(pullView(0, -50)).toEqual({ s: 1, x: 0, y: 0, k: 0 })
  })
})
