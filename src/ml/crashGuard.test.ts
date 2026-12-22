import { beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'albumize/models-loading'
let data: Map<string, string>
let coarse: boolean
let doc: EventTarget & { visibilityState: string }
let win: EventTarget

/** The module as after a page load; what is stored stays. */
const page = async () => { vi.resetModules(); return import('./crashGuard') }

beforeEach(() => {
  data = new Map()
  coarse = true
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  win = new EventTarget()
  vi.stubGlobal('document', doc)
  vi.stubGlobal('window', win)
  vi.stubGlobal('matchMedia', () => ({ matches: coarse }))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k),
  })
})

describe('crashGuard', () => {
  it('leaves the models out on devices with little memory', async () => {
    const { modelBlock } = await page()
    expect(modelBlock(1)).toBe('memory')
    expect(modelBlock(2)).toBe('memory')
    expect(modelBlock(4)).toBeUndefined()
    expect(modelBlock(undefined)).toBeUndefined()
  })
  it('leaves them out after a crash, until a new try', async () => {
    (await page()).guard()
    const { modelBlock, retryModels } = await page()
    expect(modelBlock(8)).toBe('crash')
    expect(modelBlock(8, undefined, Date.now() + 31 * 864e5)).toBeUndefined()
    retryModels()
    expect(modelBlock(8)).toBeUndefined()
  })
  it('does not take its own mark for a crash', async () => {
    const { guard, modelBlock } = await page()
    guard()
    expect(modelBlock(8)).toBeUndefined()
  })
  it('takes the mark back when all are done', async () => {
    const { guard } = await page()
    const a = guard(), b = guard()
    a(); a()
    expect(data.has(KEY)).toBe(true)
    b()
    expect(data.has(KEY)).toBe(false)
  })
  it('counts no page that was closed or in the background', async () => {
    const { guard } = await page()
    guard()
    win.dispatchEvent(new Event('pagehide'))
    expect(data.has(KEY)).toBe(false)
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(data.has(KEY)).toBe(true)
    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(data.has(KEY)).toBe(false)
  })
  it('leaves the GPU test to its own check', async () => {
    const { guard, pauseGuard } = await page()
    guard()
    pauseGuard(true)
    expect(data.has(KEY)).toBe(false)
    pauseGuard(false)
    expect(data.has(KEY)).toBe(true)
  })
  it('sets no mark on computers', async () => {
    coarse = false
    ;(await page()).guard()
    expect(data.size).toBe(0)
  })
})
