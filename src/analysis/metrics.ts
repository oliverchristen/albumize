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
 * Sharpness from the width of edges. At each edge (a local maximum of the gradient along one direction), width =
 * contrast within 4 pixels on both sides / gradient: about 2 for a sharp edge, more for blur. This is measured in 4
 * directions, because camera shake blurs only the edges across its direction. Per direction, the sharpest 10 % of the
 * edges count, so a small sharp subject in front of a blurred background or a plain sky is sharp; the worst direction
 * decides. Weak edges (film grain, noise) and edges near bright light spots (their glow) do not count.
 * Returned on a log scale: 400 for width 2.1 or less, 100 for 2.6, 25 for 3.1.
 */
export function sharpValue(L: Float32Array, W: number, H: number): number {
  // Pixels within 5 of a clipped (>= 235) pixel.
  const R = 5
  const clipRow = new Uint8Array(W * H), near = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    let last = -1e9
    for (let x = 0; x < W; x++) { if (L[y * W + x] >= 235) last = x; if (x - last <= R) clipRow[y * W + x] = 1 }
    last = 1e9
    for (let x = W - 1; x >= 0; x--) { if (L[y * W + x] >= 235) last = x; if (last - x <= R) clipRow[y * W + x] = 1 }
  }
  for (let x = 0; x < W; x++) {
    let last = -1e9
    for (let y = 0; y < H; y++) { if (clipRow[y * W + x]) last = y; if (y - last <= R) near[y * W + x] = 1 }
    last = 1e9
    for (let y = H - 1; y >= 0; y--) { if (clipRow[y * W + x]) last = y; if (last - y <= R) near[y * W + x] = 1 }
  }
  const measure = (minRange: number) => {
    let worst = 0
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const step = Math.hypot(dx, dy), d = dy * W + dx, r = 4
      // Histogram of widths in steps of 0.01 (a sort of all edges would be slow).
      const hist = new Uint32Array(1001)
      let count = 0
      for (let y = r + 1; y < H - r - 1; y++) for (let x = r + 1; x < W - r - 1; x++) {
        const i = y * W + x
        if (near[i]) continue
        const g = Math.abs(L[i + d] - L[i - d])
        if (g * r < minRange) continue // too weak to reach the contrast
        if (g < Math.abs(L[i + 2 * d] - L[i]) || g < Math.abs(L[i] - L[i - 2 * d])) continue // not the steepest point
        let mx = L[i], mn = L[i]
        for (let k = 1; k <= r; k++) {
          const a = L[i + k * d], b = L[i - k * d]
          if (a > mx) mx = a; if (a < mn) mn = a; if (b > mx) mx = b; if (b < mn) mn = b
        }
        if (mx - mn < minRange) continue
        hist[Math.min(1000, Math.round(((mx - mn) / Math.max(g / 2, 0.5) / step) * 100))]++
        count++
      }
      if (count < 50) continue
      let k = 0, seen = hist[0]
      while (k < 1000 && seen <= count * 0.1) seen += hist[++k]
      worst = Math.max(worst, k / 100)
    }
    return worst
  }
  let width = measure(60)
  if (!width) width = measure(20) // dark or misty photos have little contrast
  if (!width) return 1
  return 400 * 16 ** ((2.1 - Math.max(width, 2.1)) / 1)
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

/** Dot product: of two normalised lists, their cosine similarity. Four sums side by side run about twice as fast as one. */
export function cosine(a: Float32Array, b: Float32Array): number {
  let s = 0, t = 0, u = 0, v = 0
  const whole = a.length - (a.length % 4)
  for (let i = 0; i < whole; i += 4) {
    s += a[i] * b[i]
    t += a[i + 1] * b[i + 1]
    u += a[i + 2] * b[i + 2]
    v += a[i + 3] * b[i + 3]
  }
  for (let i = whole; i < a.length; i++) s += a[i] * b[i]
  return s + t + u + v
}
