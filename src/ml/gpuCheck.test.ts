import { describe, expect, it } from 'vitest'
import { gpuAllowed, gpuChoice, gpuProblem, implausible, markGpu, notGpu } from './gpuCheck'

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
    expect(gpuAllowed('clip', s)).toBe(true)
    markGpu('clip', 'ok', undefined, s)
    expect(gpuAllowed('clip', s)).toBe(true)
  })
  it('blocks a model that failed, or whose test never ended (a crash), only for that model', () => {
    const s = memory()
    markGpu('clip', 'bad', 'value NaN', s)
    markGpu('dino', 'testing', undefined, s)
    expect(gpuAllowed('clip', s)).toBe(false)
    expect(gpuAllowed('dino', s)).toBe(false)
    expect(gpuProblem('clip', s)).toBe('value NaN')
    expect(gpuProblem('dino', s)).toBe('page closed during the test')
  })
  it('tests again after a new version of the test', () => {
    const s = memory()
    s.setItem('albumize/gpu', JSON.stringify({ ua: 'ua', v: 2, models: { clip: 'bad' } }))
    expect(gpuAllowed('clip', s)).toBe(true)
  })
  it('keeps the verdicts of version 3, which was kept per browser version', () => {
    const s = memory()
    s.setItem('albumize/gpu', JSON.stringify({ ua: 'Chrome/158', v: 3, models: { clip: 'bad', 'clip-fp16': 'ok' }, why: { clip: 'shader' } }))
    expect(gpuAllowed('clip', s)).toBe(false)
    expect(gpuProblem('clip', s)).toBe('shader')
    expect(gpuAllowed('clip-fp16', s)).toBe(true)
  })
  it('tests again after 30 days', () => {
    const s = memory()
    markGpu('clip', 'bad', 'x', s, 0)
    expect(gpuAllowed('clip', s, 29 * 864e5)).toBe(false)
    expect(gpuAllowed('clip', s, 31 * 864e5)).toBe(true)
    expect(gpuProblem('clip', s, 31 * 864e5)).toBeUndefined()
  })
  it('tests again after a damaged value', () => {
    const s = memory()
    s.setItem('albumize/gpu', '{oops')
    expect(gpuAllowed('clip', s)).toBe(true)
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
  it('tries the 16-bit model where the 4-bit one failed, as on Oli\'s phone', () => {
    const s = memory()
    expect(gpuChoice('clip', false, s)).toBe('clip')
    markGpu('clip', 'bad', 'MatMulNBitsWideTile', s)
    expect(gpuChoice('clip', false, s)).toBe('clip-fp16')
    expect(gpuChoice('dino', true, s)).toBe('dino-fp16')
    // Oli's stored state, version 4 after a reload.
    s.setItem('albumize/gpu', JSON.stringify({ v: 3, ua: 'x', models: { clip: 'bad' } }))
    expect(gpuChoice('clip', false, s)).toBe('clip-fp16')
  })
  it('takes a failed download for no GPU failure', () => {
    expect(notGpu(new Error('network error'))).toBe(true)
    expect(notGpu(new TypeError('Failed to fetch'))).toBe(true)
    expect(notGpu(new Error("failed to call OrtRun(). Status Message: No cached or pending pipeline"))).toBe(false)
    expect(notGpu(new Error('no answer after 30 s'))).toBe(false)
  })
})
