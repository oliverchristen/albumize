/**
 * One tab at a time works on a folder: two tabs on the same photos would analyse everything twice. Tabs with
 * different folders work side by side. The tab that starts on a folder holds a Web Lock named after it; another tab
 * on the same folder can take over.
 */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('albumize-tabs') : null
type Locks = { request(name: string, opts: { ifAvailable?: boolean }, cb: (lock: unknown) => Promise<void>): Promise<void> }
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

const hold = (key: string, opts: { ifAvailable?: boolean }) => new Promise<boolean>((resolve) => {
  const l = locks()
  if (!l) { resolve(true); return }
  void l.request('albumize-work:' + key, opts, (lock) => {
    if (!lock) { resolve(false); return Promise.resolve() }
    resolve(true)
    return new Promise<void>((done) => { held = { key, release: done } })
  })
})

/** Claims the folder `key` for this tab; false if another tab already works on it. */
export function claimTab(key: string): Promise<boolean> {
  if (held?.key === key) return Promise.resolve(true)
  releaseTab()
  return hold(key, { ifAvailable: true })
}

/** Asks the other tab to stop and waits until this tab holds the folder. */
export function takeOverTab(key: string): Promise<boolean> {
  channel?.postMessage({ take: key })
  return hold(key, {})
}

export function releaseTab() { held?.release(); held = null }
