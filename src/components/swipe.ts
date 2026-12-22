import { useEffect, type RefObject } from 'react'

/**
 * Keeps touch moves on the element from the browser. Without this, Chrome on Android starts an invisible fling after a
 * swipe, and the next tap, on any button, only stops that fling: it sends no click. `touch-action: none` does not
 * prevent it. React's own listener is passive.
 */
export function useOwnTouch(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const own = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    el.addEventListener('touchmove', own, { passive: false })
    return () => el.removeEventListener('touchmove', own)
  }, [ref])
}
