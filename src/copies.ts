import type { DirEntry } from './components/drop'
import { readFolder } from './components/drop'
import { newFolder } from './export/export'
import { whenFree } from './priority'

/**
 * Copies of photos picked one by one (or from Drive, OneDrive …) in browser-private storage (OPFS). The browser
 * forgets its access to such files, so without a copy "Pick up where you left off" could not open them again.
 */

interface Writable { write(d: Blob | string): Promise<void>; close(): Promise<void> }
interface Dir extends DirEntry {
  getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<Dir>
  getFileHandle(name: string, o?: { create?: boolean }): Promise<{ createWritable(): Promise<Writable>; getFile(): Promise<File> }>
  removeEntry(name: string, o?: { recursive?: boolean }): Promise<void>
  keys(): AsyncIterable<string>
}
type StorageWithDir = StorageManager & { getDirectory?: () => Promise<Dir> }

const MANIFEST = 'albumize.json'
/** Above this size the user is asked first. */
export const WARN_BYTES = 1e9

export const copiesSupported = () => typeof (navigator.storage as StorageWithDir | undefined)?.getDirectory === 'function'

async function root(): Promise<Dir> {
  return (await (navigator.storage as StorageWithDir).getDirectory!()).getDirectoryHandle('copies', { create: true })
}

export interface Space {
  /** Bytes the copy needs. */
  need: number
  /** Bytes the browser may still use (undefined when unknown). */
  free?: number
  /** True when the user should decide first: a large copy, or one that takes much of the free space. */
  warn: boolean
}

export async function spaceFor(files: File[]): Promise<Space> {
  const need = files.reduce((n, f) => n + f.size, 0)
  let free: number | undefined
  try {
    const e = await navigator.storage.estimate()
    if (e.quota !== undefined) free = e.quota - (e.usage ?? 0)
  } catch { /* unknown */ }
  return { need, free, warn: need > WARN_BYTES || (free !== undefined && need > free * 0.5) }
}

/**
 * Writes the files into a new folder `name`; returns its handle (storable in IndexedDB, readable without asking).
 * The list of names is written first and `onStart` gets the folder then, so it can be listed at once: copying
 * thousands of photos takes minutes, and the user may go back to the start page before it ends.
 */
export async function saveCopies(files: File[], name: string, onStart?: (dir: DirEntry) => unknown): Promise<DirEntry> {
  void navigator.storage.persist?.().catch(() => false)
  const r = await root()
  // Two picks with the same name (the same minute) get folders of their own.
  const dir = await newFolder(r, name)
  const manifest: Record<string, { name: string; lastModified: number }> = {}
  const used = new Set<string>()
  const plan = files.map((f) => {
    let copy = f.name, k = 2
    while (used.has(copy.toLowerCase())) { const dot = f.name.lastIndexOf('.'); copy = dot > 0 ? `${f.name.slice(0, dot)}_${k++}${f.name.slice(dot)}` : `${f.name}_${k++}` }
    used.add(copy.toLowerCase())
    manifest[copy] = { name: f.name, lastModified: f.lastModified }
    return [copy, f] as const
  })
  const m = await (await dir.getFileHandle(MANIFEST, { create: true })).createWritable()
  await m.write(JSON.stringify(manifest))
  await m.close()
  await onStart?.(dir)
  for (const [copy, f] of plan) {
    // Reading and writing large files slows down the photos the viewer loads.
    await whenFree()
    const w = await (await dir.getFileHandle(copy, { create: true })).createWritable()
    await w.write(f)
    await w.close()
  }
  return dir
}

/** Reads a folder of copies; the files get back their original names and dates, so saved results match them. */
export async function readCopies(dir: DirEntry, onBatch: (files: File[]) => void): Promise<number> {
  let manifest: Record<string, { name: string; lastModified: number }> = {}
  try {
    manifest = JSON.parse(await (await (await (dir as Dir).getFileHandle(MANIFEST)).getFile()).text())
  } catch { /* no manifest: the copies keep their own names */ }
  return readFolder(dir, (files) => onBatch(files.map((f) => {
    const m = manifest[f.name]
    return m ? new File([f], m.name, { type: f.type, lastModified: m.lastModified }) : f
  })))
}

/**
 * Deletes copies that are in no folder list and were last written over an hour ago: a copy cut off (storage full, tab
 * closed while copying) never gets listed and would stay hidden in browser storage. A copy another tab is writing
 * just now is newer and stays.
 */
export async function pruneOrphanCopies(listed: string[], now = Date.now()): Promise<number> {
  if (!copiesSupported()) return 0
  let deleted = 0
  try {
    const r = await root()
    const names: string[] = []
    for await (const n of r.keys()) if (!listed.includes(n)) names.push(n)
    for (const n of names) {
      try {
        const dir = await r.getDirectoryHandle(n)
        let newest = 0
        for await (const k of dir.keys()) newest = Math.max(newest, (await (await dir.getFileHandle(k)).getFile()).lastModified)
        if (newest < now - 3600_000) { await r.removeEntry(n, { recursive: true }); deleted++ }
      } catch (e) {
        console.warn('Could not check the copy', n, e)
      }
    }
  } catch (e) {
    console.warn('Could not check the copies', e)
  }
  return deleted
}

/** Deletes all copies. */
export async function pruneCopies(): Promise<void> {
  if (!copiesSupported()) return
  try {
    const r = await root()
    const names: string[] = []
    for await (const n of r.keys()) names.push(n)
    for (const n of names) await r.removeEntry(n, { recursive: true })
  } catch (e) {
    console.warn('Could not delete copies', e)
  }
}

/**
 * Deletes the named copies only. A copy that is still being written is not in the folder list yet, so deleting
 * "all that are not listed" here would take it away.
 */
export async function deleteCopies(names: string[]): Promise<void> {
  if (!copiesSupported() || !names.length) return
  try {
    const r = await root()
    for (const n of names) await r.removeEntry(n, { recursive: true }).catch((e: unknown) => console.warn('Could not delete the copy', n, e))
  } catch (e) {
    console.warn('Could not delete copies', e)
  }
}
