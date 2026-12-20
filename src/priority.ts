// The photos the user looks at come before the analysis. While the viewer loads its photos, the analysis starts no
// new photos and no new AI batch: these use every core and the GPU, which made the viewer's photos load slowly.
// While the viewer is open, the analysis also goes slower (see `viewing`): on phones the AI models run as
// WebAssembly on the main thread, and a batch that has started cannot be stopped.

/** Longest time one load holds the analysis back, should a photo never finish decoding. */
export const HOLD_MAX_MS = 15000

let holds = 0
let open = 0
const listeners = new Set<() => void>()
const release = () => { for (const fn of [...listeners]) fn() }

/** True while the viewer is open: the analysis uses one worker and AI batches of one photo. */
export const viewing = () => open > 0

/** Marks the viewer as open; returns the function that marks it closed again. */
export function startViewing(): () => void {
  open++
  let done = false
  return () => { if (done) return; done = true; if (!--open) release() }
}

/** Resolves once the analysis may go on (at once when nothing holds it). */
/** Resolves once the viewer is closed and loads nothing (at once when it is). */
export const whenIdle = () => held() || viewing() ? new Promise<void>((r) => { const off = onRelease(() => { if (!held() && !viewing()) { off(); r() } }) }) : Promise.resolve()

export const whenFree = () => held() ? new Promise<void>((r) => { const off = onRelease(() => { if (!held()) { off(); r() } }) }) : Promise.resolve()

/** True while the viewer loads photos: the analysis waits. */
export const held = () => holds > 0

/** Holds the analysis back until `work` settles (at most HOLD_MAX_MS). */
export async function first<T>(work: Promise<T>): Promise<T | undefined> {
  holds++
  let timer: Parameters<typeof clearTimeout>[0]
  try {
    return await Promise.race([work, new Promise<undefined>((r) => { timer = setTimeout(r, HOLD_MAX_MS) })])
  } finally {
    clearTimeout(timer)
    // A new load that starts in the same moment takes over without a gap, so the analysis does not start in between.
    queueMicrotask(() => { if (!--holds) release() })
  }
}

/** Calls `fn` each time the analysis may go on. Returns the function that stops the calls. */
export function onRelease(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
