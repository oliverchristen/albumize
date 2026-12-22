import { useRef, type TouchEvent } from 'react'

/** Farther or longer than this, the finger scrolls. */
const MAX_PX = 24, MAX_MS = 300

/** True for a short touch that moved only a little. */
export const isTap = (dx: number, dy: number, ms: number) => Math.hypot(dx, dy) <= MAX_PX && ms <= MAX_MS

/**
 * For buttons in a list that scrolls: a finger that slips a few pixels starts a scroll, and the browser then sends no
 * click, so the tap was lost. A short touch that the browser took for a scroll (`pointercancel`) still counts as a tap.
 */
export function useSlippedTap() {
  const touch = useRef<{ x: number; y: number; at: number; scrolled: boolean } | null>(null)
  return (onTap: () => void) => ({
    onTouchStart: (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0]
      touch.current = e.touches.length === 1 ? { x, y, at: e.timeStamp, scrolled: false } : null
    },
    onPointerCancel: () => { if (touch.current) touch.current.scrolled = true },
    onTouchEnd: (e: TouchEvent) => {
      const s = touch.current, { clientX, clientY } = e.changedTouches[0]
      touch.current = null
      if (s?.scrolled && isTap(clientX - s.x, clientY - s.y, e.timeStamp - s.at)) onTap()
    },
    onTouchCancel: () => { touch.current = null },
  })
}
