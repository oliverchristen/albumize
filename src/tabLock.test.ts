import { afterEach, describe, expect, it, vi } from 'vitest'

/** Web Locks for one tab, with a second tab that holds the folder: enough to see `ifAvailable` and `steal`. */
function fakeLocks() {
  const holders = new Map<string, { abort: (e: Error) => void }>()
  return {
    holders,
    /** The other tab holds `name` and never lets go by itself (frozen). */
    otherHolds(name: string) { holders.set(name, { abort: () => {} }) },
    request(name: string, opts: { ifAvailable?: boolean; steal?: boolean }, cb: (lock: unknown) => Promise<void>) {
      if (holders.has(name) && !opts.steal) {
        if (opts.ifAvailable) return cb(null)
        return new Promise<void>(() => {}) // waits for ever
      }
      if (opts.steal) holders.get(name)?.abort(new DOMException('stolen', 'AbortError'))
      return new Promise<void>((resolve, reject) => {
        holders.set(name, { abort: reject })
        void cb({}).then(() => { holders.delete(name); resolve() })
      })
    },
  }
}

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules() })

describe('tabLock', () => {
  it('takes the folder from a tab that does not answer', async () => {
    const locks = fakeLocks()
    vi.stubGlobal('navigator', { locks })
    const { claimTab, takeOverTab } = await import('./tabLock')
    locks.otherHolds('albumize-work:folder:Ferien')
    expect(await claimTab('folder:Ferien')).toBe(false)
    expect(await takeOverTab('folder:Ferien')).toBe(true)
  })

  it('tells this tab when another tab takes its folder', async () => {
    const locks = fakeLocks()
    vi.stubGlobal('navigator', { locks })
    const { claimTab, onTabLost } = await import('./tabLock')
    const lost = vi.fn()
    onTabLost(lost)
    expect(await claimTab('folder:Ferien')).toBe(true)
    // Another tab steals the lock.
    locks.holders.get('albumize-work:folder:Ferien')!.abort(new DOMException('stolen', 'AbortError'))
    await new Promise((r) => setTimeout(r, 0))
    expect(lost).toHaveBeenCalledOnce()
  })
})
