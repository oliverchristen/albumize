/** Step size of the album size: 5 up to 100, 10 up to 300, 50 above. `down` uses the step below the value. */
function stepAt(value: number, down: boolean): number {
  const v = down ? value - 1 : value
  return v < 100 ? 5 : v < 300 ? 10 : 50
}

/** Next round album size up (dir 1) or down (dir -1), kept within 1 and `max`. */
export function stepTarget(value: number, dir: 1 | -1, max: number): number {
  const s = stepAt(value, dir < 0)
  const next = dir > 0 ? Math.floor(value / s) * s + s : Math.ceil(value / s) * s - s
  return Math.min(max, Math.max(1, next))
}
