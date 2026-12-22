/**
 * The place in the app, kept in the address: `#album/<folder>` for the overview and `#photo/<folder>/<photo>` for the
 * open photo. A reload, a bookmark or a typed address opens the same place again, on this device only: the photos are
 * nowhere else. The address holds no names: `<folder>` is the random id of the folder in the folder list, `<photo>` a
 * short checksum. The browser never sends the part after `#` to the server.
 */
export interface Place { album: string; photo?: string }

/** The place in an address, or undefined when it names no folder. */
export function parsePlace(hash: string): Place | undefined {
  const [kind, album, photo] = hash.split('/')
  if (!album || (kind !== '#album' && kind !== '#photo')) return undefined
  return kind === '#photo' && photo ? { album, photo } : { album }
}

/** Photos that belong to no listed folder cannot be opened again: their address names no folder. */
export const placeHash = (view: 'album' | 'photo', album?: string, photo?: string) =>
  !album ? `#${view}` : view === 'photo' && photo ? `#photo/${album}/${photo}` : `#album/${album}`

/** The photo's part of the address: a 53-bit checksum (cyrb53) of the folder's id and the photo's key. */
export function photoId(album: string, key: string): string {
  const text = album + '\n' + key
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}

/** How many of the app's history entries lie above the start page: the overview is one, the open photo two. */
export const depth = (state: { work?: boolean; viewer?: boolean } | null) => (state?.viewer ? 2 : state?.work ? 1 : 0)

/** The current page with another part after `#`. Not a bare `#…`: <base> would lead that to another language's page. */
export const withHash = (hash: string) => location.pathname + location.search + hash

/** The place this page load starts at. */
export const startPlace = typeof location === 'undefined' ? undefined : parsePlace(location.hash)

/**
 * For the overview's entry, and the viewer's, which takes it over: the browser does not scroll by itself. After a
 * reload it would do so before the photos are there (see `scrollToSpot`), and closing the viewer does not need it.
 */
export const keepScroll = () => { history.scrollRestoration = 'manual' }

/** Puts the history in order before the app starts. */
export function prepareHistory() {
  const above = depth(history.state)
  if (!startPlace) {
    // A reload keeps the entries of the overview and the viewer, but photos without a listed folder are gone and the
    // start page shows. Go back to its own entry, so the back button does not have to pass empty entries.
    if (above) history.go(-above)
    // A damaged address: the start page, under its own address.
    else if (/^#(album|photo)(\/|$)/.test(location.hash)) history.replaceState(null, '', withHash(''))
    return
  }
  keepScroll()
  if (above) return
  // A link opened directly: the start page and the overview go below it, so the back button works as usual.
  history.replaceState(null, '', withHash(''))
  history.pushState({ work: true }, '', withHash(placeHash('album', startPlace.album)))
  keepScroll()
  if (startPlace.photo) history.pushState({ viewer: true }, '', withHash(placeHash('photo', startPlace.album, startPlace.photo)))
}

/** Where the overview was scrolled to and its filter, for a reload of this tab. */
export interface Spot {
  album: string
  cause: string
  y: number
  /** The first photo on screen and its distance from the top: right also when the page above it has another height. */
  photo?: string
  top?: number
}
const SPOT_KEY = 'albumize/spot'

export function loadSpot(album?: string): Spot | undefined {
  try {
    const v = JSON.parse(sessionStorage.getItem(SPOT_KEY) ?? 'null') as Spot | null
    return v && v.album === album && typeof v.y === 'number' && typeof v.cause === 'string' ? v : undefined
  } catch {
    return undefined
  }
}

/** `idOf`: the photo's part of the address, from the id on its card in the grid. */
export function saveSpot(album: string, cause: string, idOf: (id: number) => string | undefined) {
  const spot: Spot = { album, cause, y: scrollY }
  for (const el of document.querySelectorAll<HTMLElement>('.photo[data-photo]')) {
    const r = el.getBoundingClientRect()
    if (r.bottom <= 0) continue
    if (r.top < innerHeight) { spot.photo = idOf(Number(el.dataset.photo)); spot.top = r.top }
    break
  }
  try { sessionStorage.setItem(SPOT_KEY, JSON.stringify(spot)) } catch { /* storage blocked */ }
}

/** Scrolls the overview back to the spot; `id`: the card of the spot's photo, if it is still there. */
export function scrollToSpot(spot: Spot, id?: number) {
  const card = id === undefined ? null : document.querySelector(`.photo[data-photo="${id}"]`)
  if (!card || spot.top === undefined) { scrollTo({ top: spot.y }); return }
  // Photos off screen have an estimated height until they come near: correct the place once they are drawn.
  let left = 4
  const step = () => {
    scrollBy({ top: card.getBoundingClientRect().top - spot.top! })
    if (--left) requestAnimationFrame(step)
  }
  step()
}
