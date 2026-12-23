import type { Photo } from '../analysis/types'

/** What the photo view shows. Paging always follows `base`, the list that the user opened (see `showSimilar`). */
export interface Viewing {
  base: Photo[]
  /** `base`, or `base` with a similar photo in place of the one at `index`. */
  list: Photo[]
  index: number
  /** The album is shown to other people: only its photos, full screen, without ratings or buttons to change it. */
  show?: boolean
}

export const startAt = (base: Photo[], index: number, show = false): Viewing => ({ base, list: base, index, show })

/**
 * Shows a photo of the same group in place of the open one. From then on the group is one stop in the list, so paging
 * goes on past it: its photos often stand side by side, and paging would only go through the group. Paging back shows
 * the photo that was open before; the others are one tap away.
 */
export function showSimilar({ base, index, show }: Viewing, photo: Photo, group: Photo[]): Viewing {
  const stop = base[index]
  const others = new Set(group.map((p) => p.id))
  const rest = base.filter((p) => p === stop || !others.has(p.id))
  const at = rest.indexOf(stop)
  return { base: rest, list: rest.map((p, i) => (i === at ? photo : p)), index: at, show }
}

/** The photo before (-1) or after (1) `photo` in its group; none at the ends. */
export const neighbour = (group: Photo[], photo: Photo, dir: -1 | 1): Photo | undefined => {
  const at = group.findIndex((p) => p.id === photo.id)
  return at < 0 ? undefined : group[at + dir]
}
