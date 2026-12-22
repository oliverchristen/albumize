import type { Photo } from '../analysis/types'
import type { Result } from '../selection/select'
import type { SortOrder } from '../App'
import { nameTime } from '../nameTime'

const names = new Intl.Collator('de', { numeric: true })
/** Without any date a photo comes last: the file's own time often tells only when it was copied. */
const orderTime = (p: Photo) => (p.hasExifTime ? p.time : nameTime(p.name, p.time) ?? Infinity)
const compare = (a: Photo, at: number, b: Photo, bt: number) => (at === bt ? names.compare(a.name, b.name) : at < bt ? -1 : 1)

/** By capture time, else by the date in the file name; photos with neither come last, by name. */
export const byTime = (a: Photo, b: Photo) => compare(a, orderTime(a), b, orderTime(b))

export function sortPhotos(list: Photo[], order: SortOrder, result: Result): Photo[] {
  if (order === 'score') {
    const total = (p: Photo) => result.ratings.get(p.id)?.total ?? 0
    return [...list].sort((a, b) => total(b) - total(a))
  }
  // The times first: reading them from the names in every comparison is slow with thousands of photos.
  return list.map((p) => ({ p, t: orderTime(p) })).sort((a, b) => compare(a.p, a.t, b.p, b.t)).map((x) => x.p)
}
