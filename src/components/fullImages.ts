// The viewer's photos: a screen-sized copy for viewing, the original for zooming. Loaded ahead of paging and released
// when the viewer closes.
import type { Photo } from '../analysis/types'
import { first } from '../priority'
import { openPhoto } from '../photoFile'
import type { ScreenRequest, ScreenResponse } from './screenCopy.worker'

/** Phones have less memory: they keep fewer decoded photos ready. */
const SMALL = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
/** Photos loaded ahead in the direction of paging; more when paging fast. */
const AHEAD = SMALL ? 3 : 5, AHEAD_FAST = SMALL ? 6 : 12, BEHIND = 2
const KEEP = AHEAD_FAST + BEHIND + 2

/** The screen's sides in device pixels: the screen copy fills it, so full screen is sharp too. */
function screenSides() {
  const r = devicePixelRatio || 1
  return { short: Math.ceil(Math.min(screen.width, screen.height) * r), long: Math.ceil(Math.max(screen.width, screen.height) * r) }
}

let worker: Worker | undefined
let nextId = 0
const waiting = new Map<number, (b: Blob | null) => void>()
/** A screen-sized JPEG of the photo, or null when the photo is small enough or the copy fails. */
function screenBlob(file: File): Promise<Blob | null> {
  if (typeof OffscreenCanvas === 'undefined') return Promise.resolve(null)
  try {
    if (!worker) {
      worker = new Worker(new URL('./screenCopy.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<ScreenResponse>) => { waiting.get(e.data.id)?.(e.data.blob); waiting.delete(e.data.id) }
      worker.onerror = () => { for (const r of waiting.values()) r(null); waiting.clear(); worker?.terminate(); worker = undefined }
    }
    const id = nextId++
    const msg: ScreenRequest = { id, file, ...screenSides() }
    return new Promise((r) => { waiting.set(id, r); worker!.postMessage(msg) })
  } catch {
    return Promise.resolve(null)
  }
}

interface Entry {
  /** Object URL of the original, made when first needed. */
  url?: string
  /** Object URL of the screen copy (or of the original when no copy is needed). */
  screen?: Promise<string>
  small?: string
  /** Decoded copy, so the browser keeps the pixels ready. */
  img: HTMLImageElement
  gone?: boolean
}

/** The last photos; the least recently used are released, so memory stays bounded. */
const entries = new Map<File, Entry>()
function free(e: Entry) {
  e.gone = true
  e.img.src = ''
  if (e.url) URL.revokeObjectURL(e.url)
  if (e.small) URL.revokeObjectURL(e.small)
}
function entry(file: File): Entry {
  let e = entries.get(file)
  if (e) { entries.delete(file); entries.set(file, e); return e } // most recently used last
  const img = new Image()
  img.decoding = 'async'
  e = { img }
  entries.set(file, e)
  while (entries.size > KEEP) {
    const [oldFile, old] = entries.entries().next().value!
    free(old)
    entries.delete(oldFile)
  }
  return e
}

/** URL of the original photo, for zooming. */
export function fullImageUrl(file: File): string {
  const e = entry(file)
  return (e.url ??= URL.createObjectURL(file))
}

/** URL of the screen-sized copy, for viewing. */
export function screenImageUrl(file: File): Promise<string> {
  const e = entry(file)
  e.screen ??= screenBlob(file).then((b) => {
    if (!b) return fullImageUrl(file)
    const url = URL.createObjectURL(b)
    if (e.gone) { URL.revokeObjectURL(url); return '' }
    return (e.small = url)
  })
  return e.screen
}

/** Lets go of the photos once the viewer is closed, so their memory comes free. */
export function releaseFullImages() {
  round++ // stops a preload that still runs
  for (const e of entries.values()) free(e)
  entries.clear()
}

/** Each new preload round cancels the previous one, so only the photos around the shown one load. */
let round = 0
/**
 * Loads and decodes the shown photo, then the photos around it, nearest first and one at a time, so paging shows them
 * at once. `dir` is the paging direction, `fast` whether the user pages quickly. The analysis waits meanwhile.
 */
export function preload(list: Photo[], index: number, dir: 1 | -1, fast: boolean) {
  const me = ++round
  const ahead = fast ? AHEAD_FAST : AHEAD
  const order: number[] = [index]
  for (let d = 1; d <= ahead; d++) { order.push(index + dir * d); if (d <= BEHIND) order.push(index - dir * d) }
  return first((async () => {
    for (const i of order) {
      if (me !== round) return
      const file = list[i] && await openPhoto(list[i])
      if (me !== round || !file) continue
      const url = await screenImageUrl(file)
      const e = entries.get(file)
      if (me !== round || !url || !e || e.gone) continue
      if (!e.img.src) { e.img.src = url; await e.img.decode().catch(() => {}) }
    }
    // The shown photo stays the most recent, so it is never released first.
    const shown = list[index]?.file
    if (shown) entry(shown)
  })())
}
