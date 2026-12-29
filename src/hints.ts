import { useSyncExternalStore } from 'react'

/**
 * Short hints at first use, each shown once where it is needed: `grid` on the overview of the photos, `viewer` in
 * the photo view, `show` when the album is shown to others, `device` on a phone with many photos (see `deviceHintFits`). Once closed, or once the user has done what the hint tells, it does not come back.
 */
export type HintId = 'grid' | 'viewer' | 'show' | 'device'

const KEY = 'albumize/hints-seen'

/** From this many photos on, checking them on a phone is tedious enough to name the computer and the tablet. */
const MANY_PHOTOS = 300
/** The shorter side of the screen in CSS pixels: tablets have at least 600, phones less, however they are held. */
const TABLET_SIDE = 600

/** True on a phone with many photos: there a larger screen helps. */
export const deviceHintFits = (photos: number, touch: boolean, screen: { width: number; height: number }) =>
  photos >= MANY_PHOTOS && touch && Math.min(screen.width, screen.height) < TABLET_SIDE

/** The ids saved in the browser; anything damaged counts as nothing seen. */
export function parseSeen(raw: string | null): Set<string> {
  try {
    const v: unknown = JSON.parse(raw ?? '[]')
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

let seen = (() => { try { return parseSeen(localStorage.getItem(KEY)) } catch { return new Set<string>() } })()
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

/** Marks a hint as seen for good. */
export function hintSeen(id: HintId) {
  if (seen.has(id)) return
  seen = new Set(seen).add(id)
  try { localStorage.setItem(KEY, JSON.stringify([...seen])) } catch { /* storage blocked: shown again on the next visit */ }
  listeners.forEach((fn) => fn())
}

const shown = new Set<HintId>()
/** Notes that a hint is on screen; `settleHints` then marks it as seen. */
export function hintShown(id: HintId) { shown.add(id) }
/** Marks every hint noted as shown as seen, such as when the photo view closes. */
export function settleHints() {
  for (const id of shown) hintSeen(id)
  shown.clear()
}

/** True while the hint has not been seen. */
export function useHint(id: HintId): boolean {
  return useSyncExternalStore(subscribe, () => !seen.has(id), () => false)
}
