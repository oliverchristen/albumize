import type { Photo } from '../analysis/types'

/** File names for the album, optionally prefixed with their order (001_…) so photo book software keeps the sequence. */
export function exportNames(photos: Photo[], ordered: boolean): string[] {
  const pad = Math.max(3, String(photos.length).length)
  const seen = new Set<string>()
  return photos.map((p, i) => {
    let name = ordered ? `${String(i + 1).padStart(pad, '0')}_${p.file.name}` : p.file.name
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
  getDirectoryHandle(name: string, opts: { create: boolean }): Promise<DirHandle>
  getFileHandle(name: string, opts: { create: boolean }): Promise<{ createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> }>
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
 * Copies the photos, unchanged, into a new folder `album` inside a folder the user picks (File System Access API,
 * Chrome and Edge). Galleries on phones show such a folder as an album.
 * A folder of that name with files in it stays as it is; the photos go to `album (2)` (see `newFolder`).
 * Returns the name of the folder, or null when the user cancelled.
 */
export async function copyToFolder(photos: Photo[], ordered: boolean, album: string, onProgress: (done: number) => void): Promise<string | null> {
  const picker = (window as PickerWindow).showDirectoryPicker
  if (!picker) return null
  let dir: DirHandle
  try {
    const parent = await picker({ mode: 'readwrite', id: 'albumize-export', startIn: 'pictures' })
    dir = await newFolder(parent, safeName(album))
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null // the user cancelled
    throw e
  }
  const names = exportNames(photos, ordered)
  for (let i = 0; i < photos.length; i++) {
    const fh = await dir.getFileHandle(names[i], { create: true })
    const w = await fh.createWritable()
    await w.write(photos[i].file)
    await w.close()
    onProgress(i + 1)
  }
  return dir.name
}

/** Packs the photos, unchanged (no compression), into a ZIP and downloads it. */
export async function downloadZip(photos: Photo[], ordered: boolean, album: string, onProgress: (pct: number) => void): Promise<void> {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const names = exportNames(photos, ordered)
  photos.forEach((p, i) => zip.file(names[i], p.file, { binary: true }))
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE', streamFiles: true }, (m) => onProgress(m.percent))
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${safeName(album)}.zip`
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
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
  const files = photos.slice(from, from + size)
    .map((p, i) => new File([p.file], names[from + i], { type: p.file.type || 'image/jpeg', lastModified: p.file.lastModified }))
  try {
    await navigator.share({ files })
    return true
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false
    throw e
  }
}
