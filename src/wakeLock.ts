/**
 * Keeps the screen on while photos are analysed. Browsers pause a page whose screen is off, and no web API can
 * prevent that; the Screen Wake Lock API (Chrome, Edge, Safari 16.4+, Firefox 126+) at least keeps the screen on.
 */
interface Sentinel { release(): Promise<void>; released: boolean }
type WakeNavigator = Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } }

let sentinel: Sentinel | null = null
let wanted = false

async function acquire() {
  const wl = (navigator as WakeNavigator).wakeLock
  if (!wl || !wanted || document.visibilityState !== 'visible' || (sentinel && !sentinel.released)) return
  try {
    const s = await wl.request('screen')
    // Turned off, or hidden, while the browser was still deciding.
    if (!wanted || document.visibilityState !== 'visible') { void s.release(); return }
    if (sentinel && !sentinel.released) { void s.release(); return } // a second request was faster
    sentinel = s
  } catch {
    // denied (battery saver) or unsupported: the analysis just pauses with the screen
  }
}

// The lock is dropped whenever the page is hidden; take it again when the page comes back.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { void acquire() })

export function keepScreenOn(on: boolean) {
  wanted = on
  if (on) void acquire()
  else if (sentinel) { void sentinel.release(); sentinel = null }
}

export const wakeLockSupported = () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
