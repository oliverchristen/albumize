/**
 * One tab at a time works on the photos: two tabs would analyse everything twice, and the last one to save would
 * overwrite the other's manual choices. The tab that starts an analysis holds a Web Lock; another tab can take over.
 */
const LOCK = 'albumize-work'
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('albumize-tabs') : null
type Locks = { request(name: string, opts: { ifAvailable?: boolean }, cb: (lock: unknown) => Promise<void>): Promise<void> }
const locks = (): Locks | undefined => (typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: Locks }).locks : undefined)

let release: (() => void) | null = null
let lostHandler: (() => void) | null = null

channel?.addEventListener('message', (e: MessageEvent<string>) => {
  if (e.data !== 'take' || !release) return
  release(); release = null
  lostHandler?.()
})

/** Called when another tab takes over the work from this one. */
export function onTabLost(fn: () => void) { lostHandler = fn }

const hold = (opts: { ifAvailable?: boolean }) => new Promise<boolean>((resolve) => {
  const l = locks()
  if (!l) { resolve(true); return }
  void l.request(LOCK, opts, (lock) => {
    if (!lock) { resolve(false); return Promise.resolve() }
    resolve(true)
    return new Promise<void>((done) => { release = done })
  })
})

/** Claims the work for this tab; false if another tab already works on the photos. */
export function claimTab(): Promise<boolean> {
  return release ? Promise.resolve(true) : hold({ ifAvailable: true })
}

/** Asks the other tab to stop and waits until this tab holds the work. */
export function takeOverTab(): Promise<boolean> {
  channel?.postMessage('take')
  return hold({})
}

export function releaseTab() { release?.(); release = null }
