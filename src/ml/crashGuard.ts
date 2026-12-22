// A tab that runs out of memory crashes, and the page cannot catch that. So the large models (CLIP, DINOv2) are left out
// - on devices with little memory, and
// - after a crash while they loaded or did their first batches: a mark is set before and taken back afterwards. A mark
//   still there on the next visit means that the tab crashed. Only on phones and tablets: computers have enough memory,
//   and two windows side by side would take each other's mark for a crash.
// A crash in the GPU test is not counted here: gpuCheck.ts keeps the GPU off then, and the processor gets its turn.

const KEY = 'albumize/models-loading'
/** After this time the models get a new try, like the GPU. */
const RETRY_DAYS = 30
/** `navigator.deviceMemory` (GB, rounded to a power of two) up to which the large models are left out. */
const LITTLE_MEMORY = 2
/** Batches of a visit that count: by then the models have all the memory they need. */
export const GUARDED_RUNS = 5

/** Why the large models are left out. */
export type Block = 'memory' | 'crash'
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const memoryOf = () => (navigator as Navigator & { deviceMemory?: number }).deviceMemory
const isPhone = () => matchMedia('(pointer: coarse)').matches

/** Marks set in this page; the stored mark counts as a crash only before the first one. */
let open = 0
/** Why the models are left out; asked before they load. */
export function modelBlock(memory = memoryOf(), store: () => Store = () => localStorage, now = Date.now()): Block | undefined {
  if (memory !== undefined && memory <= LITTLE_MEMORY) return 'memory'
  if (open) return undefined
  try {
    const at = Number(store().getItem(KEY))
    return at && now - at < RETRY_DAYS * 864e5 ? 'crash' : undefined
  } catch {
    return undefined
  }
}

/** Gives the models a new try after a crash. */
export function retryModels(store: () => Store = () => localStorage) {
  try { store().removeItem(KEY) } catch { /* storage blocked: no mark either */ }
}

let paused = false
/** Takes the mark back during the GPU test, which has its own (see gpuCheck.ts), and sets it again afterwards. */
export function pauseGuard(on: boolean) {
  paused = on
  if (open) onVisibility()
}

const write = (on: boolean) => {
  try {
    if (on) localStorage.setItem(KEY, String(Date.now()))
    else localStorage.removeItem(KEY)
  } catch { /* storage blocked: no protection */ }
}
// Closing or leaving the page, or the system ending it in the background, is no crash.
const onVisibility = () => write(open > 0 && !paused && document.visibilityState === 'visible')
const onLeave = () => write(false)

/** Sets the mark until the returned function is called. */
export function guard(): () => void {
  if (!isPhone()) return () => {}
  if (!open++) {
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onLeave)
    onVisibility()
  }
  let done = false
  return () => {
    if (done) return
    done = true
    if (--open) return
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', onLeave)
    write(false)
  }
}
