// The viewer's photos: a screen-sized copy for viewing, the original for zooming. The copies of the photos on the screen
// in the overview are made ahead, so a photo opens sharp. Originals and decoded photos are loaded ahead of paging and
// released when the viewer closes.
import type { Photo } from '../analysis/types'
import { first, viewing } from '../priority'
import { openPhoto } from '../photoFile'
import type { ScreenRequest, ScreenResponse } from './screenCopy.worker'

/** Phones have less memory: they keep fewer decoded photos ready. */
const SMALL = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
/** Photos loaded ahead in the direction of paging; more when paging fast. */
const AHEAD = SMALL ? 3 : 5, AHEAD_FAST = SMALL ? 6 : 12, BEHIND = 2
const KEEP = AHEAD_FAST + BEHIND + 2
/** Screen copies made ahead for the overview, and those kept in all. They are JPEGs of 0.5 to 2 MB, not decoded photos. */
const WARM = SMALL ? 24 : 48
const KEEP_COPIES = WARM + KEEP
/** Similar photos loaded ahead: the whole group; at most this many on phones and tablets, the nearest in the group. */
const SIMILAR = SMALL ? KEEP_COPIES - KEEP : Infinity

/** The screen's sides in device pixels: the screen copy fills it, so full screen is sharp too. */
function screenSides() {
  const r = devicePixelRatio || 1
  return { short: Math.ceil(Math.min(screen.width, screen.height) * r), long: Math.ceil(Math.max(screen.width, screen.height) * r) }
}

let worker: Worker | undefined
let nextId = 0
type Made = Omit<ScreenResponse, 'id'>
const NONE: Made = { blob: null, converted: false }
const waiting = new Map<number, (m: Made) => void>()
/** A screen-sized JPEG of the photo, or null when the photo is small enough or the copy fails. */
function screenBlob(file: File): Promise<Made> {
  if (typeof OffscreenCanvas === 'undefined') return Promise.resolve(NONE)
  try {
    if (!worker) {
      worker = new Worker(new URL('./screenCopy.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<ScreenResponse>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id) }
      worker.onerror = () => { for (const r of waiting.values()) r(NONE); waiting.clear(); worker?.terminate(); worker = undefined }
    }
    const id = nextId++
    const msg: ScreenRequest = { id, file, ...screenSides(), whole: !SMALL }
    return new Promise((r) => { waiting.set(id, r); worker!.postMessage(msg) })
  } catch {
    return Promise.resolve(NONE)
  }
}

interface Entry {
  /** Object URL of the original, made when first needed. */
  url?: string
  /** The loaded photo: a new `img` with the same URL shows it in its first frame, without the small copy before. */
  img: HTMLImageElement
  gone?: boolean
}

/** The last photos; the least recently used are released, so memory stays bounded. */
const entries = new Map<File, Entry>()
function free(e: Entry) {
  e.gone = true
  e.img.src = ''
  if (e.url) URL.revokeObjectURL(e.url)
}
function entry(file: File): Entry {
  let e = entries.get(file)
  if (e) { entries.delete(file); entries.set(file, e); return e } // most recently used last
  const img = new Image()
  img.decoding = 'async'
  e = { img }
  entries.set(file, e)
  while (entries.size > KEEP_COPIES) {
    const [oldFile, old] = entries.entries().next().value!
    free(old)
    entries.delete(oldFile)
  }
  return e
}

/** URL of the original photo, for zooming; of its copy when the browser cannot show the original (HEIC). */
export function fullImageUrl(file: File): string {
  const c = copies.get(file)
  if (c?.converted && c.url) return c.url
  const e = entry(file)
  return (e.url ??= URL.createObjectURL(file))
}

interface Copy {
  /** Object URL of the copy; null when the original serves (small enough, or the copy failed); undefined until made. */
  url?: string | null
  made: Promise<void>
  /** The browser cannot show the original (see `ScreenResponse`). */
  converted?: boolean
  gone?: boolean
}
/** Screen copies, the least recently used first. They stay when the viewer closes. */
const copies = new Map<File, Copy>()
/** Copies kept now: more than KEEP_COPIES while the viewer shows a photo of a very large group. */
let keepCopies = KEEP_COPIES
function trimCopies() {
  while (copies.size > keepCopies) { const [f, old] = copies.entries().next().value!; freeCopy(f, old) }
}
function freeCopy(file: File, c: Copy) {
  c.gone = true
  if (c.url) URL.revokeObjectURL(c.url)
  copies.delete(file)
}
function copyOf(file: File): Copy {
  let c = copies.get(file)
  if (c) { copies.delete(file); copies.set(file, c); return c }
  const made = screenBlob(file).then(({ blob, converted }) => {
    if (fresh.gone) return
    fresh.converted = converted
    fresh.url = blob && URL.createObjectURL(blob)
  })
  const fresh: Copy = { made }
  c = fresh
  copies.set(file, c)
  trimCopies()
  return c
}

/** URL of the screen-sized copy, for viewing; '' when it was released meanwhile. */
export async function screenImageUrl(file: File): Promise<string> {
  const c = copyOf(file)
  await c.made
  return c.gone ? '' : c.url ?? fullImageUrl(file)
}

/** The same URL at once, when the copy is made already. */
export function readyImageUrl(file: File): string | undefined {
  const c = copies.get(file)
  return !c || c.url === undefined ? undefined : c.url ?? fullImageUrl(file)
}

/** Lets go of the originals and decoded photos once the viewer is closed, so their memory comes free. */
export function releaseFullImages() {
  round++ // stops a preload that still runs
  for (const e of entries.values()) free(e)
  entries.clear()
  keepCopies = KEEP_COPIES
  trimCopies()
  void warmUp() // copies that paging pushed out
}

let onScreen: Photo[] = []
let analysing = false
let warmRound = 0
/** The screen the copies were made for: a window moved to a finer screen needs new ones. */
let sides = ''

/** Makes the copies of the photos on the screen, one at a time. Stops when others come or the viewer opens. */
async function warmUp() {
  const me = ++warmRound
  // Phones have too little memory to decode photos beside the analysis.
  const go = () => me === warmRound && !viewing() && !(SMALL && analysing)
  if (!onScreen.length || !go()) return
  const { short, long } = screenSides()
  if (sides !== `${short}x${long}`) {
    for (const [f, c] of [...copies]) freeCopy(f, c)
    sides = `${short}x${long}`
  }
  for (const p of onScreen) {
    const file = await openPhoto(p)
    if (!go()) return
    if (file) await copyOf(file).made
    if (!go()) return
  }
}

/** The photos now on the screen in the overview. `left`: the overview is gone, so are the copies. */
export function warm(photos: Photo[], left = false) {
  onScreen = photos.slice(0, WARM)
  if (left && !viewing()) for (const [f, c] of [...copies]) freeCopy(f, c)
  void warmUp()
}

/** While the analysis runs, phones make no copies ahead. */
export function setAnalysing(on: boolean) {
  if (analysing === on) return
  analysing = on
  if (!on) void warmUp()
}

let prepared = 0
/**
 * The user is about to open this photo (finger down, mouse over it, keyboard focus): decodes it, so it shows sharp in
 * the first frame. Only the last one stays decoded.
 */
export async function prepare(p: Photo, wait = 0) {
  const me = ++prepared
  const go = () => me === prepared && !viewing()
  // The mouse only passes over most photos.
  if (wait) await new Promise((r) => setTimeout(r, wait))
  if (!go()) return
  const file = await openPhoto(p)
  if (!file || !go()) return
  const url = await screenImageUrl(file)
  if (!url || !go()) return
  for (const [f, e] of [...entries]) if (f !== file) { free(e); entries.delete(f) }
  const { img } = entry(file)
  if (!img.src) { img.src = url; await img.decode().catch(() => {}) }
}

/** Loads the photo without decoding it; also settles when it fails or is released. */
const load = (img: HTMLImageElement, url: string) => new Promise<void>((r) => { img.onload = img.onerror = () => r(); img.src = url })

/** Each new preload round cancels the previous one, so only the photos around the shown one load. */
let round = 0
/**
 * Loads the shown photo, then the next one, all similar photos (`group`) and the other photos around, one at a time, so paging and a tap on a similar photo show them at once. `dir` is the paging direction, `fast` whether the
 * user pages quickly: then all photos ahead come before the similar ones. The analysis waits meanwhile.
 * Computers also decode the first KEEP of them; phones and tablets only the shown one. The others are loaded but not
 * decoded, which takes little memory and still shows them sharp at once.
 */
export function preload(list: Photo[], index: number, dir: 1 | -1, fast: boolean, group: Photo[] = []) {
  const me = ++round
  const shown = list[index]
  const ahead = fast ? AHEAD_FAST : AHEAD
  const around: Photo[] = []
  for (let d = 1; d <= ahead; d++) around.push(list[index + dir * d], ...(d <= BEHIND ? [list[index - dir * d]] : []))
  const at = group.findIndex((p) => p.id === shown?.id)
  const similar = group.map((p, i) => ({ p, far: Math.abs(i - at) })).sort((a, b) => a.far - b.far).slice(0, SIMILAR).map((x) => x.p)
  const next = fast ? around.length : 1
  const order = [...new Set([shown, ...around.slice(0, next), ...similar, ...around.slice(next)])].filter((p) => p)
  keepCopies = Math.max(KEEP_COPIES, similar.length + KEEP)
  trimCopies()
  return first((async () => {
    for (const [n, p] of order.entries()) {
      if (me !== round) return
      const file = await openPhoto(p)
      if (me !== round || !file) continue
      if (n >= KEEP_COPIES) { await copyOf(file).made; continue }
      const url = await screenImageUrl(file)
      if (me !== round || !url) continue
      const e = entry(file)
      if (e.img.src) continue
      if (n && (SMALL || n >= KEEP)) await load(e.img, url)
      else { e.img.src = url; await e.img.decode().catch(() => {}) }
    }
    // The shown photo stays the most recent, so it is never released first.
    if (me === round && shown?.file) entry(shown.file)
  })())
}
