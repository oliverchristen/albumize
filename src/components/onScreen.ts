// Which photos of the overview are on the screen now, so their screen copies can be made ahead (see fullImages.ts).
import type { Photo } from '../analysis/types'
import { warm } from './fullImages'

/** The overview must rest this long before copies are made: not while the user scrolls. */
const REST_MS = 250

const photos = new Map<Element, Photo>()
const visible = new Set<Element>()
let observer: IntersectionObserver | undefined
let timer: ReturnType<typeof setTimeout> | undefined

function changed() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    // In the order of the page: the photos at the top come first.
    const els = [...visible].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    warm(els.map((el) => photos.get(el)!), !photos.size)
  }, REST_MS)
}

/** Follows a photo of the overview; returns the function that stops it. */
export function trackOnScreen(el: Element, photo: Photo): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {}
  observer ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting && photos.has(e.target)) visible.add(e.target)
      else visible.delete(e.target)
    }
    changed()
  })
  photos.set(el, photo)
  observer.observe(el)
  return () => {
    observer!.unobserve(el)
    photos.delete(el)
    // The last photo gone (start page): the copies go too.
    if (visible.delete(el) || !photos.size) changed()
  }
}
