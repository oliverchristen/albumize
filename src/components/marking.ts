// Marking several photos of the overview, to add them to the album or take them out together.

/** A finger that rests this long on a photo (ms) starts marking; one that moves farther (px) scrolls. */
export const HOLD_MS = 450
export const HOLD_PX = 10

/** The marks after a click on `id`: it changes between marked and not marked. */
export function toggleMark(marks: ReadonlySet<number>, id: number): Set<number> {
  const next = new Set(marks)
  if (!next.delete(id)) next.add(id)
  return next
}

/** The marks after Shift+click: all photos from the one clicked last (`from`) to `id` are marked, in the order shown. */
export function markRange(marks: ReadonlySet<number>, ids: number[], from: number | null, id: number): Set<number> {
  const next = new Set(marks).add(id)
  const a = from === null ? -1 : ids.indexOf(from), b = ids.indexOf(id)
  if (a >= 0 && b >= 0) for (let i = Math.min(a, b); i <= Math.max(a, b); i++) next.add(ids[i])
  return next
}
