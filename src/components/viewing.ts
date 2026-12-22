import type { Photo } from '../analysis/types'

/** What the photo view shows. Paging always follows `base`, the list that the user opened. */
export interface Viewing {
  base: Photo[]
  /** `base`, or `base` with a similar photo in place of the one at `index`. */
  list: Photo[]
  index: number
  /** The album is shown to other people: only its photos, full screen, without ratings or buttons to change it. */
  show?: boolean
}

export const startAt = (base: Photo[], index: number, show = false): Viewing => ({ base, list: base, index, show })

/** Goes to a similar photo: to its place in the list, or, if it is not in the list, in place of the shown photo. */
export function showSimilar({ base, index }: Viewing, photo: Photo): Viewing {
  const at = base.findIndex((p) => p.id === photo.id)
  if (at >= 0) return startAt(base, at)
  return { base, list: base.map((p, i) => (i === index ? photo : p)), index }
}
