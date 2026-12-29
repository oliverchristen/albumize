import { nameTime } from '../nameTime'
import { inPeriod, type Period } from '../period'
import { held, viewing, whenIdle } from '../priority'

/** Lists the files of a dropped folder and its subfolders; opening them comes later, as it takes longer. */
async function listEntry(entry: FileSystemEntry, out: FileSystemFileEntry[]): Promise<void> {
  if (entry.isFile) { out.push(entry as FileSystemFileEntry); return }
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  let batch: FileSystemEntry[]
  do {
    batch = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])))
    for (const e of batch) await listEntry(e, out)
  } while (batch.length)
}

type HandleItem = DataTransferItem & { getAsFileSystemHandle?(): Promise<DirEntry | null> }

export interface Dropped {
  folder: Promise<DirEntry | null>
  /** `onCount` gets the number of files opened so far. */
  files(onCount?: (n: number) => void): Promise<File[]>
}

/**
 * What was dropped, taken from the event at once (the browser empties it after the event). `folder`: one dropped
 * folder as a handle (Chrome and Edge), which can be opened again on a later visit like a picked folder; null
 * otherwise. `files` reads all dropped files and folders. The event already holds the files dropped one by one, so only
 * folders are read: opening thousands of files again takes seconds.
 */
export function readDrop(data: DataTransfer): Dropped {
  const items = [...data.items].filter((i) => i.kind === 'file') as HandleItem[]
  const folder = items.length === 1 && items[0].getAsFileSystemHandle
    ? items[0].getAsFileSystemHandle().then((h) => (h?.kind === 'directory' ? h : null), () => null)
    : Promise.resolve(null)
  const entries = items.map((i) => i.webkitGetAsEntry?.() ?? null)
  const plain = [...data.files]
  const files = async (onCount?: (n: number) => void) => {
    // Without entries, or when the two lists do not match: what the browser gives.
    if (plain.length !== items.length || !entries.some((e) => e?.isDirectory)) { onCount?.(plain.length); return plain }
    const out = plain.filter((_, i) => !entries[i]?.isDirectory)
    onCount?.(out.length)
    const found: FileSystemFileEntry[] = []
    for (const e of entries) if (e?.isDirectory) await listEntry(e, found)
    let next = 0
    const opened: (File | undefined)[] = []
    const work = async () => {
      while (next < found.length) {
        const i = next++
        opened[i] = await new Promise<File | undefined>((resolve) => found[i].file(resolve, () => resolve(undefined)))
        if (next % 50 === 0) onCount?.(out.length + next)
      }
    }
    await Promise.all(Array.from({ length: PARALLEL }, work))
    for (const f of opened) if (f) out.push(f)
    onCount?.(out.length)
    return out
  }
  return { folder, files }
}

export interface DirEntry {
  kind: 'file' | 'directory'
  name: string
  getFile?(): Promise<File>
  values?(): AsyncIterable<DirEntry>
  queryPermission?(o: { mode: 'read' }): Promise<PermissionState>
  requestPermission?(o: { mode: 'read' }): Promise<PermissionState>
}
type DirPickerWindow = Window & { showDirectoryPicker?: (opts?: { mode?: 'read'; id?: string }) => Promise<DirEntry> }

/** Folder picker of the File System Access API (Chrome and Edge, also on Android). */
export const canPickFolder = () => typeof (window as DirPickerWindow).showDirectoryPicker === 'function'

const IMAGE_NAME = /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i

/** Files opened at the same time; opening one is slow on Android, so several run in parallel. */
const PARALLEL = 16
/** Photos handed on together, so the analysis starts while the folder is still being read. */
const BATCH = 24
/** The first batch is small, so the page can switch to the photos as soon as a few are found. */
const FIRST_BATCH = 4

/** Lets the user pick a folder; null if cancelled. */
export async function pickFolder(): Promise<DirEntry | null> {
  try {
    return await (window as DirPickerWindow).showDirectoryPicker!({ mode: 'read', id: 'albumize-import' })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return null
    throw e
  }
}

/**
 * Opens a folder picked on an earlier visit again. The browser asks once more for permission to read it.
 * Returns the number of photos, or null if the user refused.
 */
export async function reopenFolder(dir: DirEntry, onBatch: OnBatch): Promise<number | null> {
  return (await mayRead(dir)) ? readFolder(dir, onBatch) : null
}

/**
 * Asks for permission to read a folder picked on an earlier visit, if the browser needs it; false if the user refused.
 * Must be called in the click that opens the folder.
 */
export async function mayRead(dir: DirEntry): Promise<boolean> {
  // Handles without permission methods (e.g. browser-private storage) are always readable.
  if (!dir.queryPermission || !dir.requestPermission) return true
  let state = await dir.queryPermission({ mode: 'read' })
  if (state !== 'granted') state = await dir.requestPermission({ mode: 'read' })
  return state === 'granted'
}

/** True when the folder can be read without asking. */
export async function readable(dir: DirEntry): Promise<boolean> {
  return !dir.queryPermission || !dir.requestPermission || (await dir.queryPermission({ mode: 'read' })) === 'granted'
}

/**
 * Takes a batch of photos; `false` stops reading them (e.g. the user went back to the start page). The rest of the
 * folder is then only counted by name, which is fast, so the count stays right. `total`: the number of photos in the
 * folder by name, given with every batch once the folder is listed; files that cannot be opened may lower it later.
 */
export type OnBatch = (files: File[], total?: number) => unknown

/** Where a photo was found in a folder: its file handle, which a later visit can open again, and its path there. */
export interface Source { handle: DirEntry; path: string }
/** The source of each file read from a folder. */
export const sourceOf = new WeakMap<File, Source>()

export interface ReadOptions {
  /** Paths of photos known from an earlier visit: listed and counted, but not opened (see `Pipeline.restoreSaved`). */
  known?: ReadonlySet<string>
  /** Gets the paths of all photos in the folder, once it is listed in full. */
  onListed?(paths: string[]): void
  /** The photos of the folder, when it was just listed (see `listFolder`). */
  list?: Source[]
  /** Only photos from this period; the others do not count. */
  period?: Period
}

/**
 * Lists the photos in a folder and its subfolders without opening them; `onFound` gets each one. Only files with an
 * image extension count, and hidden folders (such as Android's .thumbnails) are skipped.
 */
export async function listFolder(dir: DirEntry, onFound: (s: Source) => void, prefix = ''): Promise<void> {
  for await (const e of dir.values!()) {
    if (e.name.startsWith('.')) continue
    if (e.kind === 'directory') {
      // A subfolder that cannot be read must not stop the whole folder; the chosen folder itself must be readable.
      try { await listFolder(e, onFound, prefix + e.name + '/') } catch (err) { console.warn('Could not read', e.name, err) }
    }
    else if (IMAGE_NAME.test(e.name)) onFound({ handle: e, path: prefix + e.name })
  }
}

/**
 * Hands on the photos in a folder and its subfolders in batches, as they are found. Returns the number of photos.
 * Listing the names is fast and opening the files is slow (above all on Android), so the folder is listed first, in
 * parallel with opening: the number of photos is known long before they are all open.
 */
export async function readFolder(dir: DirEntry, onBatch: OnBatch, opts: ReadOptions = {}): Promise<number> {
  let count = 0
  let skipped = 0
  let batch: File[] = []
  const running = new Set<Promise<void>>()
  let sent = false
  let stop = false
  const found: Source[] = []
  let listed = false
  let complete = false
  /** Files that cannot be read, and those outside the period. */
  let failed = 0
  let wake = () => {}
  const flush = () => {
    if (!batch.length || stop) return
    if (onBatch(batch, complete ? found.length - failed : undefined) === false) stop = true
    batch = []; sent = true
  }
  const open = ({ handle: entry, path }: Source) => {
    const job = entry.getFile!().then((f) => {
      // Without a date in the name, only the opened file tells when it is from.
      if (period && nameTime(entry.name, NaN) === null && !inPeriod(f.lastModified, period.from, period.to)) { failed++; return }
      sourceOf.set(f, { handle: entry, path })
      batch.push(f)
      count++
      if (batch.length >= (sent ? BATCH : FIRST_BATCH)) flush()
    }, (e) => {
      // One file that cannot be read (deleted, only in the cloud, no access) must not stop the whole folder.
      failed++
      console.warn('Could not read', entry.name, e)
    }).finally(() => running.delete(job))
    running.add(job)
    return job
  }
  const { period } = opts
  const add = (s: Source) => {
    const time = period && nameTime(s.handle.name, NaN)
    if (period && typeof time === 'number' && !inPeriod(time, period.from, period.to)) return
    found.push(s)
    wake()
  }
  const listing = (opts.list ? Promise.resolve(opts.list.forEach(add)) : listFolder(dir, add)).then(() => { complete = true; opts.onListed?.(found.map((s) => s.path)) })
    .finally(() => { listed = true; wake() })
  // An error of the chosen folder itself is thrown below, once the photos found are open.
  listing.catch(() => {})
  let next = 0
  while (!stop) {
    if (next === found.length) {
      if (listed) break
      await new Promise<void>((r) => { wake = r })
      continue
    }
    if (opts.known?.has(found[next].path)) { next++; skipped++; continue }
    // Opening files is slow on Android and slows down the photos the viewer loads: reading waits while it is open.
    if (viewing() || held()) { await Promise.all(running); flush(); await whenIdle() }
    void open(found[next++])
    if (running.size >= PARALLEL) await Promise.race(running)
  }
  await listing
  await Promise.all(running)
  flush()
  // Stopped: the photos not opened count by name, and so do the known photos.
  return count + skipped + found.length - next
}
