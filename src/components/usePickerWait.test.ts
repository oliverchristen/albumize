import { afterEach, describe, expect, it, vi } from 'vitest'
import { afterCancel, markPicking, pickingLost } from './usePickerWait'

describe('afterCancel', () => {
  it('stays quiet when the user closes the picker', () => expect(afterCancel(3_000)).toBeUndefined())
  it('helps when the photos did not arrive after a long wait', () => expect(afterCancel(120_000)).toBe('help'))
})

describe('pickingLost', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it('tells after a reload that photos were awaited', () => {
    const kept = new Map<string, string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k),
    })
    expect(pickingLost()).toBe(false)
    markPicking(true)
    expect(pickingLost()).toBe(true)
    markPicking(false)
    expect(pickingLost()).toBe(false)
  })
  it('works without storage', () => {
    vi.stubGlobal('sessionStorage', undefined)
    markPicking(true)
    expect(pickingLost()).toBe(false)
  })
})
