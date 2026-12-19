import { describe, expect, it } from 'vitest'
import { sharpness } from '../selection/select'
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

  describe('grain, camera shake and light spots', () => {
    // A scene of soft-edged blocks at the analysis size, as a camera sees it.
    const W = 1024, H = 683
    let seed = 7
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 32 }
    const scene = new Float32Array(W * H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) scene[y * W + x] = ((x >> 5) + (y >> 5)) % 2 ? 200 : 30
    const blur = (src: Float32Array, r: number) => {
      // box blur in both directions: camera shake and missed focus smear edges over r pixels
      const t = new Float32Array(W * H), o = new Float32Array(W * H)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < W) { s += src[y * W + xx]; c++ } } t[y * W + x] = s / c }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < H) { s += t[yy * W + x]; c++ } } o[y * W + x] = s / c }
      return o
    }
    // Street lights: far brighter than the sensor can hold, smeared by the shake like the rest, clipped at white.
    const lit = scene.map((v, i) => ((i % W % 128) - 64) ** 2 + ((Math.floor(i / W) % 128) - 64) ** 2 < 100 ? 3000 : v)
    const toImage = (src: Float32Array, grain: number) => image(W, H, (x, y) => {
      const v = Math.min(255, src[y * W + x]) + (rnd() - 0.5) * 2 * grain
      return [v, v, v]
    })
    const sharpGrain = analyze(toImage(blur(scene, 1), 15), W, H).sharp
    const shaken = analyze(toImage(blur(scene, 6), 15), W, H).sharp
    const shakenLights = analyze(toImage(blur(lit, 6), 15), W, H).sharp

    it('keeps a sharp photo with film grain about as sharp as without', () => expect(sharpGrain).toBeGreaterThan(4 * analyze(toImage(blur(scene, 1), 0), W, H).sharp / 5))
    it('rates a shaken photo with film grain as blurred', () => expect(shaken).toBeLessThan(sharpGrain / 4))
    it('does not count bright light spots as sharp detail', () => expect(shakenLights).toBeLessThan(sharpGrain / 4))

    it('rates a sharp subject under a large plain sky as sharp', () => {
      // Like a sunset or a lighthouse: 80 % smooth sky, sharp detail only in a band at the bottom.
      const sky = scene.map((v, i) => (Math.floor(i / W) < H * 0.8 ? 60 + (140 * Math.floor(i / W)) / H : v))
      expect(sharpness(analyze(toImage(sky, 4), W, H).sharp)).toBeGreaterThan(0.9)
    })
    it('rates camera shake in one direction as blurred', () => {
      // Edges along the shake stay sharp; the edges across it decide.
      const t = new Float32Array(W * H)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let k = -6; k <= 6; k++) { const xx = x + k; if (xx >= 0 && xx < W) { s += scene[y * W + xx]; c++ } } t[y * W + x] = s / c }
      expect(sharpness(analyze(toImage(t, 4), W, H).sharp)).toBeLessThan(0.3)
    })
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
