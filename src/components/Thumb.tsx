import { useEffect, useRef, useState } from 'react'
import type { Photo } from '../analysis/types'
import { thumbUrl } from '../thumbs'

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

/** A photo's thumbnail in a grid. */
export function Thumb({ photo }: { photo: Photo }) {
  const ref = useRef<HTMLImageElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => (ref.current && !near ? watch(ref.current, () => setNear(true)) : undefined), [near])
  return <img ref={ref} src={near ? thumbUrl(photo) : undefined} alt="" />
}
