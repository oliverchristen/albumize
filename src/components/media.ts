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

/** A Mac computer (an iPad reports itself as a Mac, but has a touch screen). */
export const isMac = (ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0) => /Macintosh/.test(ua) && touchPoints <= 1

/** Safari, not another browser that names Safari in its user agent. */
export const isSafari = (ua = navigator.userAgent) => /Version\/[\d.]+.*Safari\//.test(ua) && !/Chrom|Edg|Android/.test(ua)

/** How to bring in many photos from the Photos app of a Mac; the text of `drop` to show. */
export const macMany = () => (isSafari() ? 'drop.macMany' : 'drop.macManyOther')

/** The phone or tablet system, for hints that differ by system; `other` on computers and unknown systems. */
export function touchSystem(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0): 'android' | 'ios' | 'other' {
  if (/Android/.test(ua)) return 'android'
  // iPadOS reports itself as a Mac; only the touch screen tells them apart.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios'
  return 'other'
}
