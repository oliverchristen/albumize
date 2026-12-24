/**
 * The header stays at the top of the window. On phones it goes away when the user scrolls down, so the photos get the
 * room, and comes back at once when the user scrolls up. On larger screens it always stays.
 */

/** Phones and narrow windows: the same width as in the style sheet. */
export const NARROW = '(max-width: 900px)'

/** Small moves (a shaky thumb, the bounce at the ends of the page) do not change anything. */
const MIN_MOVE = 6

/** Whether the header is hidden after the page moved from `from` to `to`. */
export function hideHeader(hidden: boolean, from: number, to: number, height: number, narrow: boolean): boolean {
  if (!narrow || to <= height) return false
  if (to - from > MIN_MOVE) return true
  if (from - to > MIN_MOVE) return false
  return hidden
}

/** Set while the header is on the page: hides or shows it. */
let setHidden: ((hidden: boolean) => void) | undefined

/** Set while the header is on the page: takes a move of the page that the user did not make. */
let setLast: ((y: number) => void) | undefined

/**
 * Moves the page after its height changed above the window. The user did not scroll, so the header stays as it is. Also
 * call it with 0: most browsers have moved the page themselves by then (scroll anchoring), and that is no scrolling either.
 */
export function shiftPage(by: number) {
  if (by) scrollBy({ top: by, behavior: 'instant' })
  setLast?.(scrollY)
}

/**
 * Scrolls to a part of the page. On phones the header goes away first when the part is further down, so the part
 * ends up at the top of the window and not one header lower. When the part is further up, the header comes back
 * first, so the part ends up below it and not under it.
 */
export function scrollToId(id: string, behavior: ScrollBehavior = 'smooth') {
  const target = document.getElementById(id)
  if (!target) return
  // Where the page will stop: the end of the page can keep the part lower in the window.
  const end = Math.min(scrollY + target.getBoundingClientRect().top, document.documentElement.scrollHeight - innerHeight)
  if (matchMedia(NARROW).matches && end !== scrollY) setHidden?.(end > scrollY)
  target.scrollIntoView({ behavior, block: 'start' })
}

/**
 * For a page that was just opened: parts above the target can still arrive and move it, so this keeps the target in
 * place for a moment, until the user does something.
 */
export function openAtId(id: string) {
  const align = () => scrollToId(id, 'instant')
  const size = new ResizeObserver(align)
  size.observe(document.body)
  const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const
  const stop = () => {
    clearTimeout(timer)
    size.disconnect()
    for (const e of events) removeEventListener(e, stop)
  }
  const timer = setTimeout(stop, 2000)
  for (const e of events) addEventListener(e, stop, { passive: true })
  align()
}

/**
 * Keeps the header in place and tells the style sheet how much room it takes at the top (`--head`): its height, or
 * 0 while it is hidden. Sticky parts below it, scroll targets and focused fields use that value, so nothing goes under
 * the header. Returns a function that stops all of it.
 */
export function stickyHeader(header: HTMLElement): () => void {
  const root = document.documentElement
  const narrow = matchMedia(NARROW)
  let height = header.offsetHeight
  let hidden = false
  let last = scrollY
  const show = () => {
    header.classList.toggle('hidden', hidden)
    root.style.setProperty('--head', hidden ? '0px' : height + 'px')
  }
  const update = (next: boolean) => { if (next !== hidden) { hidden = next; show() } }
  const onScroll = () => {
    const y = scrollY
    // The open menu and keyboard focus in the header keep it on screen. A tap on a step does not: it scrolls down.
    const busy = header.querySelector('details[open], :focus-visible') !== null
    update(!busy && hideHeader(hidden, last, y, height, narrow.matches))
    last = y
  }
  const onFocus = () => { if (header.querySelector(':focus-visible')) update(false) }
  const onWidth = () => update(hideHeader(hidden, last, last, height, narrow.matches))
  const size = new ResizeObserver(() => { height = header.offsetHeight; show() })
  size.observe(header)
  addEventListener('scroll', onScroll, { passive: true })
  header.addEventListener('focusin', onFocus)
  narrow.addEventListener('change', onWidth)
  show()
  setHidden = update
  setLast = (y) => { last = y }
  return () => {
    setHidden = undefined
    setLast = undefined
    size.disconnect()
    removeEventListener('scroll', onScroll)
    header.removeEventListener('focusin', onFocus)
    narrow.removeEventListener('change', onWidth)
    root.style.removeProperty('--head')
  }
}
