// Memory for ONNX Runtime. The engine asks for shared memory with a maximum of 4 GB, and the browser reserves the maximum
// as address space at once. Two kinds of devices have no free block of that size:
// - Safari on iPhone and iPad refuses it: "RangeError: Out of memory".
// - 32-bit browsers (older Android tablets) say nothing: V8 then reserves less, at worst only the 16 MB to start with.
//   That memory cannot grow, and the first model fails: "failed to allocate a buffer of size …".
// So Albumize makes the memory itself, before the models are downloaded and take up space, and checks that it can grow.
// WebAssembly accepts a maximum below the one the engine declares.

const MB = 16 // pages of 64 KB
/** Maximum sizes to try, in pages. */
export const MAX_PAGES = [4096 * MB, 2048 * MB, 1024 * MB, 512 * MB, 384 * MB, 320 * MB, 256 * MB]
/** Size the memory must reach. Measured: loading a model of 85 MB for the processor takes 190 MB; DINOv2 comes on top. */
export const WANT_PAGES = 256 * MB
/** Less than this is too little for CLIP. */
const LEAST_PAGES = 160 * MB
/**
 * Once a memory got less than it asked for (V8), only sizes up to this one: larger ones would get as little, and each
 * memory given up keeps its space for a while.
 */
const SHORT_PAGES = 384 * MB
const START = 256
const STEP = 64 * MB

type Create = (maximum: number) => WebAssembly.Memory
const shared: Create = (maximum) => new WebAssembly.Memory({ initial: START, maximum, shared: true })

/** Grows the memory up to `WANT_PAGES`; returns the pages reached. Pages not written to take no real memory. */
function grow(memory: WebAssembly.Memory, maximum: number): number {
  const want = Math.min(WANT_PAGES, maximum)
  let pages = START
  try {
    while (pages < want) {
      const step = Math.min(STEP, want - pages)
      memory.grow(step)
      pages += step
    }
  } catch { /* no more space */ }
  return pages
}

/**
 * The first memory that reaches `WANT_PAGES`. When none does, the one that got largest: the model may still just fit.
 * It is kept, not made again: the browser frees the others late, so a second try could get less.
 * Throws when the browser allows none at all or far too little.
 */
export function engineMemory(create: Create = shared): WebAssembly.Memory {
  let best: { memory: WebAssembly.Memory; pages: number } | undefined
  let error: unknown
  let short = false
  for (const maximum of MAX_PAGES) {
    if (short && maximum > SHORT_PAGES) continue
    try {
      const memory = create(maximum)
      const pages = grow(memory, maximum)
      if (pages >= WANT_PAGES) return memory
      short = true
      if (pages > (best?.pages ?? 0)) best = { memory, pages }
    } catch (e) {
      if (!(e instanceof RangeError)) throw e
      error = e
    }
  }
  if (!best) throw error
  // Known before the download: the first model would fail.
  if (best.pages < LEAST_PAGES) throw new RangeError(`Out of memory: ${best.pages / MB} MB for the engine`)
  return best.memory
}
