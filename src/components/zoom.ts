/** Zoom state of the photo viewer: scale and offset (px) of the photo from the centre of its frame. */
export interface View { s: number; x: number; y: number }

export const MAX_ZOOM = 8
export const TAP_ZOOM = 2.5

/**
 * Zooms to scale `s` and keeps the photo point under `q` (px from the frame centre) where it is.
 * `img` is the photo's size at scale 1, `box` the frame's size; the result never shows space beside a zoomed photo.
 */
export function zoomAt(v: View, s: number, q: { x: number; y: number }, img: Size, box: Size): View {
  const ns = Math.min(MAX_ZOOM, Math.max(1, s))
  const k = ns / v.s
  return clampView({ s: ns, x: q.x - (q.x - v.x) * k, y: q.y - (q.y - v.y) * k }, img, box)
}

export interface Size { w: number; h: number }

export function clampView(v: View, img: Size, box: Size): View {
  const mx = Math.max(0, (img.w * v.s - box.w) / 2)
  const my = Math.max(0, (img.h * v.s - box.h) / 2)
  // `+ 0` turns -0 into 0
  return { s: v.s, x: Math.min(mx, Math.max(-mx, v.x)) + 0, y: Math.min(my, Math.max(-my, v.y)) + 0 }
}
