import type { Photo } from './analysis/types'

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
