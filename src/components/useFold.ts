import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { shiftPage } from '../stickyHeader'

const DURATION = 250

/**
 * Whether a box shows its short form. It follows `short` before the next frame is drawn, and the change of height does
 * not make the page jump: a box in view closes or opens smoothly; when the user has scrolled past it, the page is moved
 * by the same amount, so the photos on screen stay where they are. `below` finds the part of the page below the box.
 */
export function useFold(box: RefObject<HTMLElement | null>, short: boolean, below: () => Element | null): boolean {
  const [folded, setFolded] = useState(short)
  const before = useRef<{ height: number; top?: number } | null>(null)

  // The box still has its old form here: measure it, then change the form.
  useLayoutEffect(() => {
    if (short === folded || !box.current) return
    before.current = { height: box.current.getBoundingClientRect().height, top: below()?.getBoundingClientRect().top }
    // oxlint-disable-next-line react/set-state-in-effect -- the old form has to be measured first
    setFolded(short)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the form has to change
  }, [short])

  useLayoutEffect(() => {
    const was = before.current
    const el = box.current
    before.current = null
    if (!was || !el) return
    const { height, bottom } = el.getBoundingClientRect()
    // Its lower edge before the change: above the window, nothing of the box was in view.
    if (bottom - height + was.height <= 0) {
      const top = below()?.getBoundingClientRect().top
      if (top !== undefined && was.top !== undefined) shiftPage(top - was.top)
    } else if (height !== was.height && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate(
        [{ height: `${was.height}px`, overflow: 'hidden' }, { height: `${height}px`, overflow: 'hidden' }],
        { duration: DURATION, easing: 'ease' },
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only after the form changed
  }, [folded])

  return folded
}
