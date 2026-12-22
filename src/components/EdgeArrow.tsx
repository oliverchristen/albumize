import { useRef } from 'react'
import { IconArrowLeft, IconArrowRight } from './Icons'
import { useOwnTouch } from './swipe'
import { swipeDir } from './zoom'

interface Props {
  dir: -1 | 1
  label: string
  disabled: boolean
  onPage(dir: -1 | 1): void
}

/** Small arrow on the edge of the photo, for touch screens. A swipe that starts on it pages like one on the photo. */
export function EdgeArrow({ dir, label, disabled, onPage }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  useOwnTouch(button)
  return (
    <button
      ref={button} type="button" className={dir < 0 ? 'edge prev' : 'edge next'} aria-label={label} disabled={disabled}
      onClick={() => onPage(dir)}
      onPointerDown={(e) => { start.current = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY } }}
      onPointerUp={(e) => {
        const from = start.current
        start.current = null
        // The browser sends no click after a move this long, so the photo changes only once.
        const swiped = from && swipeDir(e.clientX - from.x, e.clientY - from.y)
        if (swiped) onPage(swiped)
      }}
      onPointerCancel={() => { start.current = null }}
    ><span>{dir < 0 ? <IconArrowLeft /> : <IconArrowRight />}</span></button>
  )
}
