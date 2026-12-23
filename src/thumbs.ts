import { useEffect, useState } from 'react'
import type { Photo } from './analysis/types'
import { loadThumbs } from './store'

/**
 * Object URLs of the thumbnails, made when a thumbnail is first shown. Making one takes time for a thumbnail from
 * storage: for thousands of photos at once, the overview of a folder picked up again showed seconds later.
 */
const urls = new WeakMap<Blob, string>()

export function thumbUrl(p: Photo): string | undefined {
  if (!p.thumb) return undefined
  let url = urls.get(p.thumb)
  if (!url) { url = URL.createObjectURL(p.thumb); urls.set(p.thumb, url) }
  return url
}

/** Frees the thumbnail's URL, if one was made. */
export function releaseThumb(p: Photo) {
  const url = p.thumb && urls.get(p.thumb)
  if (!url) return
  URL.revokeObjectURL(url)
  urls.delete(p.thumb!)
}

/** Photos whose thumbnail is wanted, until the end of this task: one read for all of them. */
let wanted: Map<Photo, Promise<void>> = new Map()
let batch: Promise<void> | undefined

/** Takes the photo's thumbnail from storage: photos of a large folder come without it (see pack.ts). */
function fetchThumb(p: Photo): Promise<void> {
  batch ??= Promise.resolve().then(async () => {
    const list = [...wanted.keys()]
    wanted = new Map()
    batch = undefined
    const found = await loadThumbs(list.map((x) => x.key))
    // A new analysis may have made one meanwhile.
    list.forEach((x, i) => { x.thumb ??= found[i] })
  })
  const mine = wanted.get(p) ?? batch
  wanted.set(p, mine)
  return mine
}

/** URL of the thumbnail, once it is there; undefined until then. */
export function useThumbUrl(p: Photo): string | undefined {
  const [, setLoaded] = useState<Photo>()
  const missing = !p.thumb
  useEffect(() => {
    if (!missing) return
    let live = true
    void fetchThumb(p).then(() => { if (live) setLoaded(p) })
    return () => { live = false }
  }, [p, missing])
  return thumbUrl(p)
}

/** Reads the thumbnails that show next, so paging does not wait for them. */
export function warmThumbs(photos: (Photo | undefined)[]) {
  for (const p of photos) if (p && !p.thumb) void fetchThumb(p)
}
