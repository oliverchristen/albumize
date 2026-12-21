import { describe, expect, it } from 'vitest'
import { gpuAllowed, gpuProblem, implausible, markGpu } from './gpuCheck'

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
    markGpu('clip', 'ok', undefined, s, 'ua')
    expect(gpuAllowed('clip', s, 'ua')).toBe(true)
  })
  it('blocks a model that failed, or whose test never ended (a crash), only for that model', () => {
    const s = memory()
    markGpu('clip', 'bad', 'value NaN', s, 'ua')
    markGpu('dino', 'testing', undefined, s, 'ua')
    expect(gpuAllowed('clip', s, 'ua')).toBe(false)
    expect(gpuAllowed('dino', s, 'ua')).toBe(false)
    expect(gpuProblem('clip', s, 'ua')).toBe('value NaN')
    expect(gpuProblem('dino', s, 'ua')).toBe('page closed during the test')
  })
  it('tests again after a new version of the test', () => {
    const s = memory()
    s.setItem('albumize/gpu', JSON.stringify({ ua: 'ua', v: 2, models: { clip: 'bad' } }))
    expect(gpuAllowed('clip', s, 'ua')).toBe(true)
  })
  it('tests again after a browser update', () => {
    const s = memory()
    markGpu('clip', 'bad', 'x', s, 'Chrome/143')
    expect(gpuAllowed('clip', s, 'Chrome/144')).toBe(true)
  })
  it('tests again after a damaged value', () => {
    const s = memory()
    s.setItem('albumize/gpu', '{oops')
    expect(gpuAllowed('clip', s, 'ua')).toBe(true)
  })
})

describe('implausible', () => {
  const batch = (x: number[], y: number[]) => [x, y, x, y, x, y, x, y]
  it('accepts the same vector per image and different vectors per image', () => {
    expect(implausible(batch(a, b))).toBeNull()
  })
  it('rejects NaN, zeros, one vector for every image and mixed-up batch positions', () => {
    expect(implausible(batch([NaN, 0, 0, 0], b))).not.toBeNull()
    expect(implausible(batch([0, 0, 0, 0], b))).not.toBeNull()
    expect(implausible(batch(a, a))).not.toBeNull()
    expect(implausible([a, b, a, b, b, a, a, b])).not.toBeNull()
  })
  it('rejects a batch of the wrong size', () => {
    expect(implausible([a, b])).not.toBeNull()
  })
  it('keeps a failed 4-bit model over a browser update where the 16-bit one worked', () => {
    const s = memory()
    markGpu('clip', 'bad', 'shader', s, 'chrome 1')
    markGpu('clip-fp16', 'ok', undefined, s, 'chrome 1')
    markGpu('dino', 'bad', 'shader', s, 'chrome 1')
    expect(gpuAllowed('clip', s, 'chrome 2')).toBe(false)
    expect(gpuProblem('clip', s, 'chrome 2')).toBe('shader')
    // Without a working 16-bit model, the update gets a new try.
    expect(gpuAllowed('dino', s, 'chrome 2')).toBe(true)
  })
})
