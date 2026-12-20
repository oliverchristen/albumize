import { afterEach, describe, expect, it, vi } from 'vitest'
import { first, held, HOLD_MAX_MS, onRelease } from './priority'

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('priority', () => {
  afterEach(() => vi.useRealTimers())

  it('holds the analysis while a load runs and releases it once', async () => {
    const fn = vi.fn()
    const off = onRelease(fn)
    let done!: () => void
    const p = first(new Promise<void>((r) => { done = r }))
    expect(held()).toBe(true)
    done()
    await p
    await tick()
    expect(held()).toBe(false)
    expect(fn).toHaveBeenCalledTimes(1)
    off()
  })

  it('releases only after the last of overlapping loads', async () => {
    const fn = vi.fn()
    const off = onRelease(fn)
    let a!: () => void, b!: () => void
    const pa = first(new Promise<void>((r) => { a = r }))
    const pb = first(new Promise<void>((r) => { b = r }))
    a(); await pa; await tick()
    expect(held()).toBe(true)
    expect(fn).not.toHaveBeenCalled()
    b(); await pb; await tick()
    expect(held()).toBe(false)
    expect(fn).toHaveBeenCalledTimes(1)
    off()
  })

  it('releases also when the load fails', async () => {
    await first(Promise.reject(new Error('x'))).catch(() => {})
    await tick()
    expect(held()).toBe(false)
  })

  it('releases after the longest hold time if the load never ends', async () => {
    vi.useFakeTimers()
    const p = first(new Promise(() => {}))
    expect(held()).toBe(true)
    await vi.advanceTimersByTimeAsync(HOLD_MAX_MS)
    await p
    expect(held()).toBe(false)
  })
})

describe('viewing', () => {
  it('is on while a viewer is open and releases the analysis when the last closes', async () => {
    const { startViewing, viewing } = await import('./priority')
    const fn = vi.fn()
    const off = onRelease(fn)
    const a = startViewing(), b = startViewing()
    expect(viewing()).toBe(true)
    a(); a()
    expect(viewing()).toBe(true)
    expect(fn).not.toHaveBeenCalled()
    b()
    expect(viewing()).toBe(false)
    expect(fn).toHaveBeenCalledTimes(1)
    off()
  })

  it('whenFree waits for the end of a load', async () => {
    const { whenFree } = await import('./priority')
    let done!: () => void
    const p = first(new Promise<void>((r) => { done = r }))
    let free = false
    void whenFree().then(() => { free = true })
    await tick()
    expect(free).toBe(false)
    done(); await p; await tick()
    expect(free).toBe(true)
  })
})
