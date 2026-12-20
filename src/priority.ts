// The photos the user looks at come before the analysis. While the viewer loads its photos, the analysis starts no
// new photos and no new AI batch: these use every core and the GPU, which made the viewer's photos load slowly.

/** Longest time one load holds the analysis back, should a photo never finish decoding. */
export const HOLD_MAX_MS = 15000

let holds = 0
const listeners = new Set<() => void>()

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
    queueMicrotask(() => { if (!--holds) for (const fn of [...listeners]) fn() })
  }
}

/** Calls `fn` each time the analysis may go on. Returns the function that stops the calls. */
export function onRelease(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
