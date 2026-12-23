import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { NARROW } from '../stickyHeader'
import type { Layout } from './cardLayout'
import { setCardTop } from './cardTop'

/** Items this far (px) above and below the window are on the page too, so their pictures are there when they come into view. */
const MARGIN = 1000

/** The size of the list shown last. The next one starts with it, so the page keeps its height and place meanwhile. */
let lastSize: { width: number; narrow: boolean } | null = null

interface Props {
  /** One key per item, in the order shown. */
  keys: number[]
  /** Must stay the same function while the items do. */
  layout(width: number, narrow: boolean): Layout
  item(i: number, style: CSSProperties): ReactNode
  /** The item that holds this photo, or -1. */
  find(photo: number): number
}

/**
 * A long list of photos or groups of which only the part near the window is on the page. While items come or go above
 * the window, those in view stay where they are.
 */
export function Cards({ keys, layout, item, find }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(lastSize)
  const [[from, to], setRange] = useState<[number, number]>([0, 0])
  /** The item with the keyboard focus stays on the page when it is scrolled away: else the focus would be lost. */
  const [focused, setFocused] = useState<number | null>(null)
  /** The first item in view, and where its top edge is in the list. */
  const anchor = useRef<{ key: number; top: number } | null>(null)

  const plan = useMemo(() => (size ? layout(size.width, size.narrow) : null), [layout, size])

  useLayoutEffect(() => {
    const el = ref.current!
    const narrow = matchMedia(NARROW)
    const measure = () => setSize((s) => {
      const width = el.getBoundingClientRect().width
      return s?.width === width && s.narrow === narrow.matches ? s : (lastSize = { width, narrow: narrow.matches })
    })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const look = () => {
    if (!plan) return
    const top = -ref.current!.getBoundingClientRect().top
    const next = plan.range(top - MARGIN, top + innerHeight + MARGIN)
    setRange((r) => (r[0] === next[0] && r[1] === next[1] ? r : next))
    const first = top > 0 ? plan.range(top, top + innerHeight)[0] : keys.length
    anchor.current = first < keys.length ? { key: keys[first], top: plan.box(first).top } : null
  }
  const latest = useRef(look)

  useLayoutEffect(() => {
    latest.current = look
    const was = anchor.current
    if (plan && was) {
      const at = keys.indexOf(was.key)
      const by = at < 0 ? 0 : plan.box(at).top - was.top
      if (by) scrollBy({ top: by, behavior: 'instant' })
    }
    look()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the places change
  }, [plan, keys])

  useEffect(() => {
    return setCardTop((id) => {
      const card = ref.current?.querySelector(`[data-photo="${id}"]`)
      if (card) return card.getBoundingClientRect().top
      const i = plan ? find(id) : -1
      return i < 0 ? undefined : ref.current!.getBoundingClientRect().top + plan!.box(i).top
    })
  }, [plan, find])

  useEffect(() => {
    // At once, before this frame is drawn: else a jump with the scrollbar shows an empty page first.
    const onMove = () => flushSync(() => latest.current())
    addEventListener('scroll', onMove, { passive: true })
    addEventListener('resize', onMove)
    return () => { removeEventListener('scroll', onMove); removeEventListener('resize', onMove) }
  }, [])

  const shown: number[] = []
  if (plan) {
    const end = Math.min(to, keys.length)
    const at = focused === null ? -1 : keys.indexOf(focused)
    // With its neighbours, so the Tab key goes on from it.
    const near = at < 0 ? [] : [at - 1, at, at + 1].filter((i) => i >= 0 && i < keys.length)
    shown.push(...near.filter((i) => i < from))
    for (let i = from; i < end; i++) shown.push(i)
    shown.push(...near.filter((i) => i >= Math.max(from, end)))
  }
  return (
    <div
      ref={ref} className="cards" style={{ height: plan?.height }}
      onFocus={(e) => {
        const i = (e.target as Element).closest<HTMLElement>('.cards > *')?.dataset.key
        setFocused(i === undefined ? null : Number(i))
      }}
      // Not when the focus only moves on inside the list: the card it leaves would go before the next one has it.
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null) }}
    >
      {plan && shown.map((i) => {
        const b = plan.box(i)
        return item(i, { left: b.left, top: b.top, width: b.width, height: b.height })
      })}
    </div>
  )
}
