import { useSyncExternalStore } from 'react'

const WIDE = '(min-width: 901px)'

/** True on screens wider than a phone or small tablet. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (fn) => { const m = matchMedia(WIDE); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn) },
    () => matchMedia(WIDE).matches,
  )
}

/** Phones and tablets: no folder picker, no drag and drop. */
export const isTouch = () => matchMedia('(pointer: coarse)').matches
