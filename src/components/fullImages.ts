// The viewer's full-size photos: object URLs with decoded copies, loaded ahead of paging and released when it closes.
import type { Photo } from '../analysis/types'
import { first } from '../priority'

/** Phones have less memory: they keep fewer decoded photos ready. */
const SMALL = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
/** Photos loaded ahead in the direction of paging; more when paging fast. */
const AHEAD = SMALL ? 3 : 5, AHEAD_FAST = SMALL ? 6 : 12, BEHIND = 2
const KEEP = AHEAD_FAST + BEHIND + 2

/**
 * Object URLs of the last full-size photos, each with a decoded copy so the browser keeps the pixels ready.
 * The least recently used are released, so memory stays bounded.
 */
const urls = new Map<File, { url: string; img: HTMLImageElement }>()
function entry(file: File) {
  let e = urls.get(file)
  if (e) { urls.delete(file); urls.set(file, e); return e } // most recently used last
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.decoding = 'async'
  e = { url, img }
  urls.set(file, e)
  while (urls.size > KEEP) {
    const [oldFile, old] = urls.entries().next().value!
    old.img.src = ''
    URL.revokeObjectURL(old.url)
    urls.delete(oldFile)
  }
  return e
}
export const fullImageUrl = (file: File) => entry(file).url

/** Lets go of the full-size photos once the viewer is closed, so their memory comes free. */
export function releaseFullImages() {
  round++ // stops a preload that still runs
  for (const e of urls.values()) { e.img.src = ''; URL.revokeObjectURL(e.url) }
  urls.clear()
}

/** Each new preload round cancels the previous one, so only the photos around the shown one load. */
let round = 0
/**
 * Loads and decodes the shown photo, then the photos around it, nearest first and one at a time, so paging shows them
 * at once. `dir` is the paging direction, `fast` whether the user pages quickly. The analysis waits meanwhile.
 */
export function preload(list: Photo[], index: number, dir: 1 | -1, fast: boolean) {
  const me = ++round
  const ahead = fast ? AHEAD_FAST : AHEAD
  const order: number[] = [index]
  for (let d = 1; d <= ahead; d++) { order.push(index + dir * d); if (d <= BEHIND) order.push(index - dir * d) }
  return first((async () => {
    for (const i of order) {
      if (me !== round) return
      const q = list[i]
      if (!q) continue
      const e = entry(q.file)
      if (!e.img.src) { e.img.src = e.url; await e.img.decode().catch(() => {}) }
    }
    // The shown photo stays the most recent, so it is never released first.
    if (list[index]) entry(list[index].file)
  })())
}
