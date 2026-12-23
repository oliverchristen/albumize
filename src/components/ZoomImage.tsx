import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useOwnTouch } from './swipe'
import { clampView, pullView, swipeCloses, swipeDir, TAP_ZOOM, zoomAt, type View } from './zoom'

interface Props {
  /** What a screen reader says for the photo. */
  alt: string
  /** The photo at screen size; empty while it is made. */
  src: string
  /** The original photo: shown once the user zooms in, so the zoomed photo is sharp. */
  full?: string
  /** Small copy shown until the full photo has loaded. */
  placeholder?: string
  /** Width / height of the photo, so the photo element has the photo's own shape (for its rounded corners). */
  ratio: number
  /** Swipe at scale 1: -1 for the previous photo, 1 for the next. */
  onSwipe(dir: -1 | 1): void
  /** A finger pulls the photo down at scale 1: 0 to 1 as it moves away, null once it is let go. */
  onPull(k: number | null): void
  /** The photo was pulled down far or fast enough to close it. */
  onPullClose(): void
  /** Single tap, once it is clear that no second tap follows. `onPhoto` is false for a tap beside the unzoomed photo. */
  onTap(onPhoto: boolean): void
}

/** Time for the second tap of a double tap. */
const DOUBLE_TAP = 300

/**
 * The full-size photo with zoom: pinch or mouse wheel, double tap or double click, and drag to move a zoomed photo.
 * At scale 1, a horizontal swipe changes the photo, and on touch screens a swipe down closes it: the photo follows the
 * finger and springs back after a short pull. Mount it with a `key` per photo so each photo starts unzoomed.
 */
export function ZoomImage({ alt, src, full, placeholder, ratio, onSwipe, onPull, onPullClose, onTap }: Props) {
  const [loaded, setLoaded] = useState(false)
  // The decoded size wins over the stored one, should they differ.
  const [shape, setShape] = useState(ratio)
  const frame = useRef<HTMLElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const [view, setViewState] = useState<View>({ s: 1, x: 0, y: 0 })
  // Once zoomed in, the original stays: the screen copy shows until it has loaded.
  const [zoomed, setZoomed] = useState(false)
  const setView = (v: View) => { if (v.s > 1) setZoomed(true); setViewState(v) }
  const shownSrc = zoomed && full ? full : src
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ start: View; dist: number; mid: { x: number; y: number }; x0: number; y0: number; at: number; moved: boolean; mayPull: boolean } | null>(null)
  const [pull, setPullState] = useState<{ x: number; y: number; s: number } | null>(null)
  const pulling = useRef(false)
  const endPull = () => {
    if (!pulling.current) return
    pulling.current = false
    setPullState(null)
    onPull(null)
  }
  const lastTap = useRef(0)
  // A separate GPU layer only while fingers move: a layer keeps its first raster and scales it, which on Android
  // blurs the zoomed photo and shows thin lines between its tiles. At rest the browser draws it sharp at its scale.
  const [moving, setMoving] = useState(false)
  // A single tap waits until no second tap can follow, so a double tap only zooms.
  const pendingTap = useRef<ReturnType<typeof setTimeout>>(undefined)
  const tapRef = useRef(onTap)
  useEffect(() => { tapRef.current = onTap })
  const cancelTap = () => { clearTimeout(pendingTap.current); pendingTap.current = undefined }
  useEffect(() => cancelTap, [])
  useOwnTouch(frame)
  const onLoaded = (el: HTMLImageElement) => {
    const { naturalWidth: w, naturalHeight: h } = el
    if (w && h) setShape(w / h)
    setLoaded(true)
  }
  // A photo decoded ahead is there at once: no frame with the small copy.
  useLayoutEffect(() => {
    const el = img.current
    // oxlint-disable-next-line react/set-state-in-effect -- only the browser knows whether the photo is there
    if (el?.complete && el.naturalWidth) onLoaded(el)
  }, [shownSrc])
  // With pointer capture, pointerup always targets the frame; remember where the press began.
  const onPhoto = useRef(false)

  const sizes = () => {
    const f = frame.current!.getBoundingClientRect()
    // The photo is drawn "contained" in the element: its visible size is what may be panned.
    const el = img.current!
    const r = el.naturalWidth ? Math.min(el.offsetWidth / el.naturalWidth, el.offsetHeight / el.naturalHeight) : 1
    const w = el.naturalWidth ? el.naturalWidth * r : el.offsetWidth, h = el.naturalHeight ? el.naturalHeight * r : el.offsetHeight
    return { img: { w, h }, box: { w: f.width, h: f.height }, f }
  }
  /** Point in px from the frame centre. */
  const rel = (x: number, y: number) => {
    const f = frame.current!.getBoundingClientRect()
    return { x: x - f.left - f.width / 2, y: y - f.top - f.height / 2 }
  }
  const zoomTo = (s: number, x: number, y: number, from = view) => {
    if (!img.current) return
    const { img: i, box } = sizes()
    setView(zoomAt(from, s, rel(x, y), i, box))
  }

  /** `mayPull` is false for a finger left over from a pinch: it must not close the photo. */
  const begin = (v: View, at: number, mayPull: boolean) => {
    const ps = [...pointers.current.values()]
    const mid = ps.length > 1 ? { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 } : ps[0]
    const dist = ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0
    gesture.current = { start: v, dist, mid, x0: ps[0].x, y0: ps[0].y, at, moved: false, mayPull: mayPull && ps.length === 1 && v.s === 1 }
  }

  return (
    <figure
      ref={frame}
      style={{ '--ar': shape, transform: pull ? `translate(${pull.x}px, ${pull.y}px) scale(${pull.s})` : undefined } as React.CSSProperties}
      className={[view.s > 1 && 'zoomed', moving && 'moving', pull && 'pulled'].filter(Boolean).join(' ')}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        // The photo element has the photo's shape: a press beside it is on the empty bars (a tap there closes).
        if (!pointers.current.size) onPhoto.current = e.target instanceof HTMLImageElement
        // A second press is a double tap or a gesture, not a single tap.
        cancelTap()
        frame.current!.setPointerCapture(e.pointerId)
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        setMoving(true)
        endPull()
        begin(view, e.timeStamp, e.pointerType === 'touch')
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId) || !gesture.current || !img.current) return
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const g = gesture.current
        const ps = [...pointers.current.values()]
        const dx = ps[0].x - g.x0, dy = ps[0].y - g.y0
        if (!g.moved && Math.hypot(dx, dy) > 8) {
          g.moved = true
          // The first pixels decide: mostly down pulls the photo, anything else does not.
          pulling.current = g.mayPull && dy > Math.abs(dx)
        }
        if (pulling.current) {
          const p = pullView(dx, dy)
          setPullState(p)
          onPull(p.k)
          return
        }
        const { img: i, box } = sizes()
        if (ps.length > 1 && g.dist) {
          // Pinch: scale by the change in finger distance around their first midpoint, and follow the midpoint.
          const mid = { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 }
          const scaled = zoomAt(g.start, g.start.s * Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) / g.dist, rel(g.mid.x, g.mid.y), i, box)
          setView(clampView({ ...scaled, x: scaled.x + mid.x - g.mid.x, y: scaled.y + mid.y - g.mid.y }, i, box))
        } else if (g.start.s > 1) {
          setView(clampView({ ...g.start, x: g.start.x + ps[0].x - g.x0, y: g.start.y + ps[0].y - g.y0 }, i, box))
        }
      }}
      onPointerUp={(e) => {
        const g = gesture.current
        pointers.current.delete(e.pointerId)
        if (pointers.current.size) { begin(view, e.timeStamp, false); return }
        gesture.current = null
        setMoving(false)
        endPull()
        if (!g || g.dist) return
        if (!g.moved) {
          const now = e.timeStamp
          if (now - lastTap.current < DOUBLE_TAP) {
            lastTap.current = 0
            if (view.s > 1) setView({ s: 1, x: 0, y: 0 })
            else zoomTo(TAP_ZOOM, e.clientX, e.clientY)
          } else {
            lastTap.current = now
            const photo = onPhoto.current || view.s > 1
            pendingTap.current = setTimeout(() => { pendingTap.current = undefined; tapRef.current(photo) }, DOUBLE_TAP)
          }
        } else if (g.start.s === 1) {
          const dx = e.clientX - g.x0, dy = e.clientY - g.y0
          const dir = swipeDir(dx, dy)
          if (dir) onSwipe(dir)
          else if (g.mayPull && swipeCloses(dx, dy, e.timeStamp - g.at)) onPullClose()
        }
      }}
      onPointerCancel={(e) => { pointers.current.delete(e.pointerId); gesture.current = null; endPull(); if (!pointers.current.size) setMoving(false) }}
      onWheel={(e) => zoomTo(view.s * Math.exp(-e.deltaY / 300), e.clientX, e.clientY)}
    >
      {!loaded && placeholder && <img className="placeholder" src={placeholder} alt={shownSrc ? '' : alt} draggable={false} />}
      {shownSrc && <img
        ref={img} src={shownSrc} alt={alt} decoding={loaded && shownSrc !== src ? undefined : 'sync'} draggable={false} onLoad={(e) => onLoaded(e.currentTarget)}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
      />}
    </figure>
  )
}

