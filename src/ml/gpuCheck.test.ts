import { describe, expect, it } from 'vitest'
import { gpuAllowed, markGpu, plausible } from './gpuCheck'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}
const unit = (...v: number[]) => { const n = Math.hypot(...v); return v.map((x) => x / n) }
const a = unit(1, 0, 0, 0)
const b = unit(0, 1, 0, 0)

describe('gpuAllowed', () => {
  it('allows an untested model and one that passed', () => {
    const s = memory()
    expect(gpuAllowed('clip', s, 'ua')).toBe(true)
    markGpu('clip', 'ok', s, 'ua')
    expect(gpuAllowed('clip', s, 'ua')).toBe(true)
  })
  it('blocks a model that failed, or whose test never ended (a crash), only for that model', () => {
    const s = memory()
    markGpu('clip', 'bad', s, 'ua')
    markGpu('dino', 'testing', s, 'ua')
    expect(gpuAllowed('clip', s, 'ua')).toBe(false)
    expect(gpuAllowed('dino', s, 'ua')).toBe(false)
  })
  it('tests again after a browser update', () => {
    const s = memory()
    markGpu('clip', 'bad', s, 'Chrome/143')
    expect(gpuAllowed('clip', s, 'Chrome/144')).toBe(true)
  })
  it('tests again after a damaged value', () => {
    const s = memory()
    s.setItem('albumize/gpu', '{oops')
    expect(gpuAllowed('clip', s, 'ua')).toBe(true)
  })
})

describe('plausible', () => {
  const batch = (x: number[], y: number[]) => [x, y, x, y, x, y, x, y]
  it('accepts the same vector per image and different vectors per image', () => {
    expect(plausible(batch(a, b))).toBe(true)
  })
  it('rejects NaN, zeros, one vector for every image and mixed-up batch positions', () => {
    expect(plausible(batch([NaN, 0, 0, 0], b))).toBe(false)
    expect(plausible(batch([0, 0, 0, 0], b))).toBe(false)
    expect(plausible(batch(a, a))).toBe(false)
    expect(plausible([a, b, a, b, b, a, a, b])).toBe(false)
  })
  it('rejects a batch of the wrong size', () => {
    expect(plausible([a, b])).toBe(false)
  })
})
