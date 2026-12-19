import { METRICS_VERSION, type Metrics } from './types'

/** Measures an RGBA image (as from getImageData). Pure, so it runs in the worker and in tests. */
export function analyze(d: Uint8ClampedArray, w: number, h: number): Metrics {
  const n = w * h
  const L = new Float32Array(n)
  let sum = 0, sum2 = 0, hi = 0, lo = 0, sat = 0
  let mrg = 0, myb = 0, mrg2 = 0, myb2 = 0
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2]
    const y = 0.299 * r + 0.587 * g + 0.114 * b
    L[i] = y; sum += y; sum2 += y * y
    if (y >= 250) hi++
    if (y <= 6) lo++
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b)
    sat += mx ? (mx - mn) / mx : 0
    const rg = r - g, yb = 0.5 * (r + g) - b
    mrg += rg; myb += yb; mrg2 += rg * rg; myb2 += yb * yb
  }
  const mean = sum / n
  const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean))
  mrg /= n; myb /= n
  const srg = Math.sqrt(Math.max(0, mrg2 / n - mrg * mrg)), syb = Math.sqrt(Math.max(0, myb2 / n - myb * myb))
  const colorful = Math.sqrt(srg * srg + syb * syb) + 0.3 * Math.sqrt(mrg * mrg + myb * myb)

  // Centre of detail, for the composition below.
  let gx = 0, gy = 0, ge = 0
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x
    const a = Math.abs(4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w])
    gx += a * x; gy += a * y; ge += a
  }
  const sharp = sharpValue(L, w, h)

  // Composition: centre of detail near a rule-of-thirds point (or the centre).
  const cx = ge ? gx / ge / w : 0.5, cy = ge ? gy / ge / h : 0.5
  let best = 9
  for (const px of [1 / 3, 0.5, 2 / 3]) for (const py of [1 / 3, 0.5, 2 / 3]) best = Math.min(best, Math.hypot(cx - px, cy - py))
  const comp = Math.max(0, 1 - best / 0.25)

  return { v: METRICS_VERSION, mean: mean / 255, std: std / 255, hi: hi / n, lo: lo / n, sat: sat / n, colorful, sharp, comp, hash: dHash(L, w, h), col: colorGrid(d, w, h) }
}

/**
 * Sharpness from the width of edges, at about 512 px so film grain and sensor noise average out.
 * Per tile of a 12 x 12 grid: contrast range / steepest gradient = edge width in pixels. A sharp edge is about one
 * pixel wide, blur and camera shake make it wider. The two sharpest tiles count, so a small sharp subject (the eyes of
 * a portrait) in front of a blurred background is sharp. Pixels at bright light spots do not count: their glow is not
 * an edge. Returned on the scale of the earlier Laplacian measure: 400 for 1.1 px, 25 for 2.2 px.
 */
export function sharpValue(L0: Float32Array, w0: number, h0: number): number {
  const bin = Math.max(1, Math.round(Math.max(w0, h0) / 512))
  const W = Math.floor(w0 / bin), H = Math.floor(h0 / bin)
  const L = new Float32Array(W * H), clip = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, mx = 0
    for (let j = 0; j < bin; j++) for (let i = 0; i < bin; i++) { const v = L0[(y * bin + j) * w0 + x * bin + i]; s += v; if (v > mx) mx = v }
    L[y * W + x] = s / (bin * bin); clip[y * W + x] = mx >= 235 ? 1 : 0
  }
  // A light spot glows into its surroundings, and its clipped edge looks sharp even when the photo is shaken:
  // leave out 2 pixels around it as well.
  const near = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (clip[y * W + x]) {
    for (let j = Math.max(0, y - 2); j <= Math.min(H - 1, y + 2); j++) for (let i = Math.max(0, x - 2); i <= Math.min(W - 1, x + 2); i++) near[j * W + i] = 1
  }
  const G = 12
  const widths = (minRange: number) => {
    const res: number[] = []
    for (let ty = 0; ty < G; ty++) for (let tx = 0; tx < G; tx++) {
      const x0 = Math.max(1, Math.floor((tx * W) / G)), x1 = Math.min(W - 1, Math.floor(((tx + 1) * W) / G))
      const y0 = Math.max(1, Math.floor((ty * H) / G)), y1 = Math.min(H - 1, Math.floor(((ty + 1) * H) / G))
      const vals: number[] = [], grads: number[] = []
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const i = y * W + x
        if (near[i]) continue
        vals.push(L[i])
        grads.push(Math.max(Math.abs(L[i + 1] - L[i - 1]), Math.abs(L[i + W] - L[i - W])) / 2)
      }
      if (vals.length < 30) continue
      vals.sort((a, b) => a - b); grads.sort((a, b) => a - b)
      const range = vals[Math.floor(vals.length * 0.98)] - vals[Math.floor(vals.length * 0.02)]
      if (range < minRange) continue
      res.push(range / Math.max(grads[Math.floor(grads.length * 0.99)], 0.5))
    }
    return res.sort((a, b) => a - b)
  }
  let res = widths(40)
  if (res.length < 2) res = widths(15) // dark or misty photos have little contrast
  if (res.length < 2) return 1
  const width = (res[0] + res[1]) / 2
  return 25 * 16 ** ((2.2 - width) / 1.1)
}

/** 64-bit difference hash of a luminance image. */
export function dHash(L: Float32Array, w: number, h: number): number[] {
  const sm = new Float32Array(72)
  for (let j = 0; j < 8; j++) for (let i = 0; i < 9; i++) {
    let s = 0, c = 0
    const x0 = Math.floor((i * w) / 9), x1 = Math.max(x0 + 1, Math.floor(((i + 1) * w) / 9))
    const y0 = Math.floor((j * h) / 8), y1 = Math.max(y0 + 1, Math.floor(((j + 1) * h) / 8))
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { s += L[y * w + x]; c++ }
    sm[j * 9 + i] = c ? s / c : 0
  }
  const hash: number[] = []
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) hash.push(sm[j * 9 + i] > sm[j * 9 + i + 1] ? 1 : 0)
  return hash
}

function colorGrid(d: Uint8ClampedArray, w: number, h: number): number[] {
  const col: number[] = []
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    let r = 0, g = 0, b = 0, c = 0
    const x0 = Math.floor((i * w) / 4), x1 = Math.max(x0 + 1, Math.floor(((i + 1) * w) / 4))
    const y0 = Math.floor((j * h) / 4), y1 = Math.max(y0 + 1, Math.floor(((j + 1) * h) / 4))
    for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
      const p = (y * w + x) * 4
      r += d[p]; g += d[p + 1]; b += d[p + 2]; c++
    }
    col.push(r / c, g / c, b / c)
  }
  return col
}

export function hamming(a: number[], b: number[]): number {
  let d = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++
  return d
}

/** Mean absolute difference of two colour grids, 0..255. */
export function colorDistance(a: number[], b: number[]): number {
  let d = 0
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i])
  return d / a.length
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}
