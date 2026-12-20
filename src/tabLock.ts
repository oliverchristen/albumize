/**
 * One tab at a time works on a folder: two tabs on the same photos would analyse everything twice. Tabs with
 * different folders work side by side. The tab that starts on a folder holds a Web Lock named after it; another tab
 * on the same folder can take over.
 */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('albumize-tabs') : null
type Opts = { ifAvailable?: boolean; steal?: boolean }
type Locks = { request(name: string, opts: Opts, cb: (lock: unknown) => Promise<void>): Promise<void> }
const locks = (): Locks | undefined => (typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: Locks }).locks : undefined)

let held: { key: string; release: () => void } | null = null
let lostHandler: (() => void) | null = null

channel?.addEventListener('message', (e: MessageEvent<{ take?: string }>) => {
  if (!held || e.data?.take !== held.key) return
  held.release(); held = null
  lostHandler?.()
})

/** Called when another tab takes over the work from this one. */
export function onTabLost(fn: () => void) { lostHandler = fn }

const hold = (key: string, opts: Opts) => new Promise<boolean>((resolve) => {
  const l = locks()
  if (!l) { resolve(true); return }
  let mine: typeof held = null
  l.request('albumize-work:' + key, opts, (lock) => {
    if (!lock) { resolve(false); return Promise.resolve() }
    resolve(true)
    return new Promise<void>((done) => { mine = held = { key, release: done } })
  }).catch(() => {
    // Another tab took the lock (steal), e.g. while this one was frozen and missed the message.
    if (held && held === mine) { held = null; lostHandler?.() }
  })
})

/** Claims the folder `key` for this tab; false if another tab already works on it. */
export function claimTab(key: string): Promise<boolean> {
  if (held?.key === key) return Promise.resolve(true)
  releaseTab()
  return hold(key, { ifAvailable: true })
}

/**
 * Asks the other tab to stop and takes the folder at once: a tab that is busy or frozen would answer late, so the
 * lock is taken from it (it learns so when it runs again).
 */
export function takeOverTab(key: string): Promise<boolean> {
  if (held?.key === key) return Promise.resolve(true)
  channel?.postMessage({ take: key })
  releaseTab()
  return hold(key, { steal: true })
}

export function releaseTab() { held?.release(); held = null }
