import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchPicker } from './watchPicker'

describe('watchPicker', () => {
  let input: EventTarget, page: EventTarget, loading: boolean
  const fire = (target: EventTarget, type: string) => target.dispatchEvent(new Event(type))
  beforeEach(() => {
    vi.useFakeTimers()
    input = new EventTarget(); page = new EventTarget(); loading = false
    watchPicker(input, page, (x) => { loading = x })
  })
  afterEach(() => { vi.useRealTimers() })

  it('shows loading from focus until cancel', () => {
    vi.advanceTimersByTime(1000)
    fire(page, 'focus')
    expect(loading).toBe(true)
    fire(input, 'cancel')
    expect(loading).toBe(false)
  })
  it('stays quiet when cancel comes before focus', () => {
    vi.advanceTimersByTime(1000)
    fire(input, 'cancel')
    fire(page, 'focus')
    expect(loading).toBe(false)
  })
  it('stays quiet when cancel comes at once', () => {
    fire(input, 'cancel')
    vi.advanceTimersByTime(1000)
    fire(page, 'focus')
    expect(loading).toBe(false)
  })
  it('stays quiet when the photos come before focus', () => {
    vi.advanceTimersByTime(1000)
    fire(input, 'change')
    fire(page, 'focus')
    expect(loading).toBe(false)
  })
  it('gives up after a minute', () => {
    vi.advanceTimersByTime(1000)
    fire(page, 'focus')
    vi.advanceTimersByTime(60_000)
    expect(loading).toBe(false)
  })
})
