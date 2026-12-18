import type { Photo } from '../analysis/types'
import type { Result } from '../selection/select'
import type { SortOrder } from '../App'

const byName = (a: Photo, b: Photo) => a.name.localeCompare(b.name, 'de', { numeric: true })

export function sortPhotos(list: Photo[], order: SortOrder, result: Result): Photo[] {
  const total = (p: Photo) => result.ratings.get(p.id)?.total ?? 0
  return [...list].sort(
    order === 'score' ? (a, b) => total(b) - total(a)
      : order === 'name' ? byName
        : (a, b) => a.time - b.time || byName(a, b),
  )
}
