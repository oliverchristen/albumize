import type { Photo } from '../analysis/types'
import { openPhoto, openPhotos } from '../photoFile'
import { keyName, keyParts } from '../store'

/** Opens the files of photos shown from storage; throws when one cannot be read. */
async function openAll(photos: Photo[]) {
  const { missing } = await openPhotos(photos)
  if (missing.length) throw new Error(`Cannot read ${missing.map((p) => p.name).join(', ')}`)
}

/** File names for the album, optionally prefixed with their order (001_…) so photo book software keeps the sequence. */
export function exportNames(photos: Photo[], ordered: boolean): string[] {
  const pad = Math.max(3, String(photos.length).length)
  const seen = new Set<string>()
  return photos.map((p, i) => {
    const file = p.file?.name ?? keyName(p.key)
    let name = ordered ? `${String(i + 1).padStart(pad, '0')}_${file}` : file
    if (seen.has(name.toLowerCase())) {
      const dot = name.lastIndexOf('.')
      const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : ''
      let k = 2
      while (seen.has(`${stem}_${k}${ext}`.toLowerCase())) k++
      name = `${stem}_${k}${ext}`
    }
    seen.add(name.toLowerCase())
    return name
  })
}

interface DirHandle {
  name: string
  keys(): AsyncIterable<string>
  removeEntry(name: string): Promise<void>
  getDirectoryHandle(name: string, opts: { create: boolean }): Promise<DirHandle>
  getFileHandle(name: string, opts: { create: boolean }): Promise<{ createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }> }>
}
type PickerWindow = Window & { showDirectoryPicker?: (opts?: { mode?: 'readwrite'; id?: string; startIn?: string }) => Promise<DirHandle> }

export const canWriteFolder = () => typeof (window as PickerWindow).showDirectoryPicker === 'function'

/** A name that every file system takes as a folder or file name. */
export function safeName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 80) || 'Album'
}

interface Parent<D> { getDirectoryHandle(name: string, opts: { create: boolean }): Promise<D> }

/**
 * A new or empty folder `name` in `parent`; if that name holds files (or is a file), `name (2)`, `name (3)` … so
 * photos of an earlier export or copy never mix with new ones.
 */
export async function newFolder<D extends { keys(): AsyncIterable<string> }>(parent: Parent<D>, name: string): Promise<D> {
  for (let k = 1; ; k++) {
    const n = k === 1 ? name : `${name} (${k})`
    let dir: D
    try {
      dir = await parent.getDirectoryHandle(n, { create: false })
    } catch (e) {
      if (e instanceof DOMException && e.name === 'NotFoundError') return parent.getDirectoryHandle(n, { create: true })
      if (e instanceof DOMException && e.name === 'TypeMismatchError') continue // a file of that name
      throw e
    }
    let empty = true
    for await (const _ of dir.keys()) { empty = false; break }
    if (empty) return dir
  }
}

/**
 * "Pictures > Album": the folder the user picked and the new one in it. A browser gives a page no more of the path. The
 * root of a drive has no name of its own (empty or only slashes): then the new folder alone.
 */
export const shownPath = (parent: string, name: string) => /[^\\/]/.test(parent) ? `${parent} > ${name}` : name

/**
 * Copies the photos, unchanged, into a new folder `album` inside a folder the user picks (File System Access API,
 * Chrome and Edge). Galleries on phones show such a folder as an album.
 * A folder of that name with files in it stays as it is; the photos go to `album (2)` (see `newFolder`).
 * A photo that cannot be read (deleted, only in the cloud, no access) is left out and the others are copied; it is
 * named in `missing`. If not one photo could be written, the first error is thrown.
 * Returns where the photos are (see `shownPath`) and the names of the photos left out, or null when the user cancelled.
 */
export async function copyToFolder(photos: Photo[], ordered: boolean, album: string, onProgress: (done: number) => void): Promise<{ path: string; missing: string[] } | null> {
  const picker = (window as PickerWindow).showDirectoryPicker
  if (!picker) return null
  let parent: DirHandle, dir: DirHandle
  try {
    parent = await picker({ mode: 'readwrite', id: 'albumize-export', startIn: 'pictures' })
    dir = await newFolder(parent, safeName(album))
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null // the user cancelled
    throw e
  }
  const names = exportNames(photos, ordered)
  const missing: string[] = []
  let first: unknown
  for (let i = 0; i < photos.length; i++) {
    try {
      // A photo shown from storage opens its file only now.
      const file = await openPhoto(photos[i])
      if (!file) throw new Error('The file cannot be read')
      const w = await (await dir.getFileHandle(names[i], { create: true })).createWritable()
      try {
        await w.write(file)
        await w.close()
      } catch (e) {
        await w.abort?.().catch(() => {})
        throw e
      }
    } catch (e) {
      console.warn('Could not copy', photos[i].name, e)
      first ??= e
      missing.push(photos[i].name)
      await dir.removeEntry(names[i]).catch(() => {}) // no empty file in the album
    }
    onProgress(i + 1)
  }
  if (photos.length && missing.length === photos.length) throw first
  return { path: shownPath(parent.name, dir.name), missing }
}

/**
 * Largest ZIP part. JSZip writes no ZIP64, so a ZIP over 4 GB is broken, and the browser holds each ZIP in memory
 * until it is saved: larger albums come as several ZIPs.
 */
export const ZIP_PART = 2 * 1024 ** 3

/** Splits the photos, in their order, into parts of at most `limit` bytes (a larger photo is a part of its own). */
export function zipParts(sizes: number[], limit = ZIP_PART): number[][] {
  const parts: number[][] = []
  let size = Infinity
  sizes.forEach((s, i) => {
    if (size + s > limit) { parts.push([]); size = 0 }
    parts[parts.length - 1].push(i)
    size += s
  })
  return parts
}

/** Packs the photos, unchanged (no compression), into a ZIP and downloads it; large albums as numbered ZIPs. */
export async function downloadZip(photos: Photo[], ordered: boolean, album: string, onProgress: (pct: number) => void): Promise<void> {
  const { default: JSZip } = await import('jszip')
  const names = exportNames(photos, ordered)
  const parts = zipParts(photos.map((p) => p.file?.size ?? keyParts(p.key).size))
  for (const [k, part] of parts.entries()) {
    const zip = new JSZip()
    await openAll(part.map((i) => photos[i]))
    for (const i of part) zip.file(names[i], photos[i].file!, { binary: true })
    const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, (m) => onProgress((k + m.percent / 100) / parts.length * 100))
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = parts.length > 1 ? `${safeName(album)}-${k + 1}.zip` : `${safeName(album)}.zip`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

/** Chromium (Android, Windows, ChromeOS) shares at most 10 files at a time (and 50 MB per file). */
export const SHARE_PACKET = 10

/**
 * Files per share: all at once on Apple devices (Safari, and every browser on iPhone and iPad, which all use
 * WebKit), else `SHARE_PACKET`.
 */
export function sharePacketSize(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints ?? 0): number {
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
  const safari = /AppleWebKit/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/.test(ua)
  return ios || safari ? Infinity : SHARE_PACKET
}

/** Most packets worth the taps: 30 photos in Chromium. */
export const MAX_PACKETS = 3

/**
 * Whether to offer sharing for an album of `count` photos: not when it takes too many packets, as nobody finishes 30
 * rounds. Without a folder to save to (e.g. Samsung Internet), sharing stays: the only other way is the ZIP, which is
 * made in memory and can fail on a phone with a large album.
 */
export const offerShare = (count: number, packet: number, folder: boolean) => !folder || count <= packet * MAX_PACKETS

type ShareNavigator = Navigator & { canShare?: (d: { files: File[] }) => boolean }

/** True where the system share sheet takes photos (Android, iOS, some desktops). */
export function canShareFiles(): boolean {
  const nav = navigator as ShareNavigator
  try {
    return typeof nav.share === 'function' && !!nav.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] })
  } catch {
    return false
  }
}

/**
 * Hands one packet of photos, unchanged, to the system share sheet, e.g. to a photo book app or a Google Photos album.
 * Returns false when the user closed the share sheet.
 */
export async function sharePacket(photos: Photo[], ordered: boolean, from: number, size = SHARE_PACKET): Promise<boolean> {
  const names = exportNames(photos, ordered)
  const packet = photos.slice(from, from + size)
  await openAll(packet)
  const files = packet.map((p, i) => new File([p.file!], names[from + i], { type: p.file!.type || 'image/jpeg', lastModified: p.file!.lastModified }))
  try {
    await navigator.share({ files })
    return true
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false
    throw e
  }
}
