/** Step size of the album size: 5 up to 100, 10 up to 300, 50 above. `down` uses the step below the value. */
function stepAt(value: number, down: boolean): number {
  const v = down ? value - 1 : value
  return v < 100 ? 5 : v < 300 ? 10 : 50
}

/** Next round album size up (dir 1) or down (dir -1), kept within `min` and `max`. */
export function stepTarget(value: number, dir: 1 | -1, max: number, min = 1): number {
  const s = stepAt(value, dir < 0)
  const next = dir > 0 ? Math.floor(value / s) * s + s : Math.ceil(value / s) * s - s
  return Math.min(max, Math.max(min, next))
}

/**
 * All album sizes the slider stops at, from `min` to `max`: the same round numbers as − and +. The stops lie closer
 * together for small albums, so 90 of 5000 photos is still easy to hit.
 */
export function targetStops(max: number, min = 1): number[] {
  const stops = [min]
  for (let v = min; v < max;) stops.push(v = stepTarget(v, 1, max))
  return stops
}

/** Index of the stop closest to `value`. */
export function nearestStop(stops: number[], value: number): number {
  let best = 0
  stops.forEach((s, i) => { if (Math.abs(s - value) < Math.abs(stops[best] - value)) best = i })
  return best
}
