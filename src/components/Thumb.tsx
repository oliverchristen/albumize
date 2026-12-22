import { useEffect, useRef, useState } from 'react'
import type { Photo } from '../analysis/types'
import { thumbUrl } from '../thumbs'
import { trackOnScreen } from './onScreen'

/** Thumbnails get their URL once they come near the screen (see thumbs.ts). */
let observer: IntersectionObserver | undefined
const shows = new WeakMap<Element, () => void>()
function watch(el: Element, show: () => void) {
  if (typeof IntersectionObserver === 'undefined') { show(); return () => {} }
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue
      shows.get(e.target)?.()
      shows.delete(e.target)
      observer!.unobserve(e.target)
    }
  }, { rootMargin: '1000px 0px' })
  shows.set(el, show)
  observer.observe(el)
  return () => { shows.delete(el); observer!.unobserve(el) }
}

/** Photos at the start of a view that show at once: more than one screen on a large monitor. */
const EAGER = 40

/**
 * A photo's thumbnail in a grid. `index` is its place in the view: the first ones have their URL from the first render
 * on and are drawn as soon as they are loaded, so they do not pop in after the page.
 */
export function Thumb({ photo, index }: { photo: Photo; index: number }) {
  const ref = useRef<HTMLImageElement>(null)
  // Only the place when the photo first shows counts: a photo that moves down later keeps its picture.
  const [eager] = useState(index < EAGER)
  const [near, setNear] = useState(eager)
  useEffect(() => (ref.current && !near ? watch(ref.current, () => setNear(true)) : undefined), [near])
  // Again once its file can be opened: a photo from storage shows before.
  const opens = !!(photo.file || photo.source)
  useEffect(() => (ref.current && opens ? trackOnScreen(ref.current, photo) : undefined), [photo, opens])
  return <img ref={ref} fetchPriority={eager ? 'high' : undefined} decoding={eager ? 'sync' : undefined} src={near ? thumbUrl(photo) : undefined} alt="" />
}
