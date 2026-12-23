// Where the photos of the overview lie, worked out instead of left to the browser: so only those near the screen need
// to be on the page (see Cards.tsx). With 25,000 photos on the page, every change and every frame took far too long.

export interface Box { left: number; top: number; width: number; height: number }
export interface Layout {
  height: number
  box(i: number): Box
  /** The items from `from` up to, not including, `to` that touch the stretch between `top` and `bottom`. */
  range(top: number, bottom: number): [from: number, to: number]
}

/** Narrow windows show three photos side by side; wide ones as many as fit at `min` px or more. */
const COLUMNS = { narrow: { count: 3, gap: 6 }, wide: { min: 170, minSmall: 140, gap: 14 } }

/** As `grid-template-columns: repeat(auto-fill, minmax(min, 1fr))` does it. */
function columns(width: number, narrow: boolean, small = false) {
  const { gap } = narrow ? COLUMNS.narrow : COLUMNS.wide
  const min = small ? COLUMNS.wide.minSmall : COLUMNS.wide.min
  const n = narrow ? COLUMNS.narrow.count : Math.max(1, Math.floor((width + gap) / (min + gap)))
  return { n, gap, size: Math.max(0, (width - gap * (n - 1)) / n) }
}

/** Square photos in rows. */
export function gridLayout(count: number, width: number, narrow: boolean): Layout {
  const { n, gap, size } = columns(width, narrow)
  const step = size + gap
  const rows = Math.ceil(count / n)
  return {
    height: rows ? rows * step - gap : 0,
    box: (i) => ({ left: (i % n) * step, top: Math.floor(i / n) * step, width: size, height: size }),
    range(top, bottom) {
      const from = Math.min(rows, Math.max(0, Math.floor((top + gap) / step)))
      const to = Math.min(rows, Math.max(from, Math.ceil(bottom / step)))
      return [Math.min(count, from * n), Math.min(count, to * n)]
    },
  }
}

/** A group's heading with the space below it; the style sheet gives `.group h3` the same height. */
const HEAD = 33
const GROUP_GAP = { x: 28, y: 24 }
/** Width of one photo in a group that fits on one line. */
const GROUP_PHOTO = 160

/** Groups of similar photos: small ones side by side, each as wide as its photos; on narrow windows one below the other. */
export function groupLayout(sizes: number[], width: number, narrow: boolean): Layout {
  const boxes: Box[] = []
  let left = 0, top = 0, line = 0
  for (const size of sizes) {
    const w = narrow ? width : Math.min(width, size * GROUP_PHOTO + (size - 1) * COLUMNS.wide.gap)
    const c = columns(w, narrow, true)
    const rows = Math.ceil(size / c.n)
    const height = HEAD + rows * (c.size + c.gap) - c.gap
    if (left && left + w > width) { top += line + GROUP_GAP.y; left = 0; line = 0 }
    boxes.push({ left, top, width: w, height })
    left += w + GROUP_GAP.x
    line = Math.max(line, height)
  }
  /** Number of leading groups for which `before` holds; it holds up to one point in the list and not after it. */
  const count = (before: (i: number) => boolean) => {
    let lo = 0, hi = boxes.length
    while (lo < hi) { const mid = (lo + hi) >> 1; if (before(mid)) lo = mid + 1; else hi = mid }
    return lo
  }
  // A line is as tall as its tallest group: the lowest end of the groups so far only grows.
  let end = 0
  const ends = boxes.map((b) => (end = Math.max(end, b.top + b.height)))
  return {
    height: end,
    box: (i) => boxes[i],
    range(from, to) {
      const first = count((i) => ends[i] <= from)
      return [first, Math.max(first, count((i) => boxes[i].top < to))]
    },
  }
}
