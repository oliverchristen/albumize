import type { Photo } from '../analysis/types'
import type { SortOrder } from '../App'
import type { Result } from '../selection/select'
import { reasonKeys } from './reason'
import type { View } from './Results'
import { byTime, sortPhotos } from './sort'

/** The groups of similar photos, in the order of the "similar" view. */
export const similarGroups = (result: Result) => result.groups.filter((g) => g.length > 1).sort((a, b) => byTime(a[0], b[0]))

/** The photos of a view before the reason filter. */
export function viewBase(photos: Photo[], result: Result, view: View): Photo[] {
  // Of a large folder, the photos analysed a moment ago are not rated yet (see `Pipeline.ratings`): they come next time.
  const ok = photos.filter((p) => result.ratings.has(p.id))
  return view === 'selected' ? ok.filter((p) => result.selected.has(p.id)) : view === 'rest' ? ok.filter((p) => !result.selected.has(p.id)) : ok
}

export interface Showing { view: View; sort: SortOrder; cause: string }

/**
 * The photos of a view in the order shown; paging in the photo view follows it. `keep`: a photo that must be in it, at
 * its place in the order, also when the view does not show it (e.g. just taken out of the album).
 */
export function viewList(photos: Photo[], result: Result, { view, sort, cause }: Showing, keep?: Photo): Photo[] {
  if (view === 'groups') {
    const flat = similarGroups(result).flat()
    if (!keep || flat.includes(keep)) return flat
  }
  let list = viewBase(photos, result, view)
  if (view === 'rest' && cause) {
    const some = list.filter((p) => reasonKeys(result.ratings.get(p.id)?.reason).includes(cause))
    // A reason no photo has any more does not filter.
    if (some.length) list = some
  }
  if (keep && !list.includes(keep)) list = [...list, keep]
  return sortPhotos(list, sort, result)
}
