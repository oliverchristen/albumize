import { describe, expect, it } from 'vitest'
import { analyze, colorDistance, hamming } from './metrics'

function image(w: number, h: number, px: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = px(x, y)
    const p = (y * w + x) * 4
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255
  }
  return d
}

describe('analyze', () => {
  const sharp = image(120, 90, (x, y) => ((x >> 2) + (y >> 2)) % 2 ? [230, 230, 230] : [20, 20, 20])
  const soft = image(120, 90, (x) => { const v = 128 + 100 * Math.sin(x / 15); return [v, v, v] })

  it('rates a fine pattern sharper than a smooth gradient', () => {
    expect(analyze(sharp, 120, 90).sharp).toBeGreaterThan(analyze(soft, 120, 90).sharp * 10)
  })

  it('finds a small sharp subject in front of a blurred background', () => {
    // A detailed patch of 2/12 x 1/12 of the image, like the eyes of a portrait; the rest is soft.
    const w = 240, h = 180
    const portrait = image(w, h, (x, y) => {
      if (x >= 120 && x < 160 && y >= 60 && y < 75) return ((x >> 1) + (y >> 1)) % 2 ? [230, 230, 230] : [20, 20, 20]
      const v = 128 + 100 * Math.sin(x / 15); return [v, v, v]
    })
    const allSharp = image(w, h, (x, y) => ((x >> 1) + (y >> 1)) % 2 ? [230, 230, 230] : [20, 20, 20])
    expect(analyze(portrait, w, h).sharp).toBeGreaterThan(analyze(allSharp, w, h).sharp * 0.5)
  })

  it('measures brightness and clipping', () => {
    const white = analyze(image(40, 30, () => [255, 255, 255]), 40, 30)
    expect(white.mean).toBeCloseTo(1, 2)
    expect(white.hi).toBe(1)
    const black = analyze(image(40, 30, () => [0, 0, 0]), 40, 30)
    expect(black.mean).toBe(0)
    expect(black.lo).toBe(1)
  })

  it('finds colourful images more colourful than grey ones', () => {
    const grey = analyze(image(40, 30, () => [128, 128, 128]), 40, 30)
    const colour = analyze(image(40, 30, (x) => (x % 2 ? [250, 20, 20] : [20, 20, 250])), 40, 30)
    expect(colour.colorful).toBeGreaterThan(grey.colorful + 50)
  })

  it('gives the same hash to a slightly brighter copy and a different one to another image', () => {
    const a = analyze(soft, 120, 90)
    const b = analyze(image(120, 90, (x) => { const v = 138 + 100 * Math.sin(x / 15); return [v, v, v] }), 120, 90)
    const c = analyze(image(120, 90, (_, y) => { const v = 128 + 100 * Math.cos(y / 9); return [v, v, v] }), 120, 90)
    expect(hamming(a.hash, b.hash)).toBeLessThanOrEqual(2)
    expect(hamming(a.hash, c.hash)).toBeGreaterThan(10)
    expect(colorDistance(a.col, b.col)).toBeLessThan(15)
  })
})
