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

/** Direction of a finger's way in px: 1 for the next photo, -1 for the previous one, 0 when it is no horizontal swipe. */
export function swipeDir(dx: number, dy: number): -1 | 0 | 1 {
  if (Math.abs(dx) <= 50 || Math.abs(dx) <= Math.abs(dy)) return 0
  return dx > 0 ? -1 : 1
}

/** True when a finger's way in px and ms closes the photo: down, and either far enough or a fast flick. */
export function swipeCloses(dx: number, dy: number, ms: number): boolean {
  return dy > Math.abs(dx) && (dy > 110 || (dy > 40 && dy / ms > 0.35))
}

/** How the photo follows a finger that pulls it down: `k` goes from 0 to 1 while the photo shrinks and the page behind shows. */
export function pullView(dx: number, dy: number): View & { k: number } {
  const k = Math.min(1, Math.max(0, dy) / 300)
  return { s: 1 - k * 0.3, x: dx, y: Math.max(0, dy), k }
}
