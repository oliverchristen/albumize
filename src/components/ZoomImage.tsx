import { useEffect, useRef, useState } from 'react'
import { clampView, TAP_ZOOM, zoomAt, type View } from './zoom'

interface Props {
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
  /** Single tap, once it is clear that no second tap follows. `onPhoto` is false for a tap beside the unzoomed photo. */
  onTap(onPhoto: boolean): void
}

/** Time for the second tap of a double tap. */
const DOUBLE_TAP = 300

/**
 * The full-size photo with zoom: pinch or mouse wheel, double tap or double click, and drag to move a zoomed photo.
 * At scale 1, a horizontal swipe changes the photo. Mount it with a `key` per photo so each photo starts unzoomed.
 */
export function ZoomImage({ src, full, placeholder, ratio, onSwipe, onTap }: Props) {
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
  const gesture = useRef<{ start: View; dist: number; mid: { x: number; y: number }; x0: number; y0: number; moved: boolean } | null>(null)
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
  // Without this, Chrome on Android starts an invisible fling after a swipe, and the next tap, on any button, only stops
  // that fling: it sends no click. `touch-action: none` does not prevent it. React's own listener is passive.
  useEffect(() => {
    const el = frame.current!
    const own = (e: TouchEvent) => { if (e.cancelable) e.preventDefault() }
    el.addEventListener('touchmove', own, { passive: false })
    return () => el.removeEventListener('touchmove', own)
  }, [])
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

  const begin = (v: View) => {
    const ps = [...pointers.current.values()]
    const mid = ps.length > 1 ? { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 } : ps[0]
    const dist = ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0
    gesture.current = { start: v, dist, mid, x0: ps[0].x, y0: ps[0].y, moved: false }
  }

  return (
    <figure
      ref={frame}
      style={{ '--ar': shape } as React.CSSProperties}
      className={[view.s > 1 && 'zoomed', moving && 'moving'].filter(Boolean).join(' ')}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        // The photo element has the photo's shape: a press beside it is on the empty bars (a tap there closes).
        if (!pointers.current.size) onPhoto.current = e.target instanceof HTMLImageElement
        // A second press is a double tap or a gesture, not a single tap.
        cancelTap()
        frame.current!.setPointerCapture(e.pointerId)
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        setMoving(true)
        begin(view)
      }}
      onPointerMove={(e) => {
        if (!pointers.current.has(e.pointerId) || !gesture.current || !img.current) return
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const g = gesture.current
        const ps = [...pointers.current.values()]
        if (Math.hypot(ps[0].x - g.x0, ps[0].y - g.y0) > 8) g.moved = true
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
        if (pointers.current.size) { begin(view); return }
        gesture.current = null
        setMoving(false)
        if (!g || g.dist) return
        const dx = e.clientX - g.x0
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
        } else if (g.start.s === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - g.y0)) {
          onSwipe(dx > 0 ? -1 : 1)
        }
      }}
      onPointerCancel={(e) => { pointers.current.delete(e.pointerId); gesture.current = null; if (!pointers.current.size) setMoving(false) }}
      onWheel={(e) => zoomTo(view.s * Math.exp(-e.deltaY / 300), e.clientX, e.clientY)}
    >
      {!loaded && placeholder && <img className="placeholder" src={placeholder} alt="" draggable={false} />}
      {shownSrc && <img
        ref={img} src={shownSrc} alt="" draggable={false} onLoad={(e) => {
          const { naturalWidth: w, naturalHeight: h } = e.currentTarget
          if (w && h) setShape(w / h)
          setLoaded(true)
        }}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
      />}
    </figure>
  )
}

