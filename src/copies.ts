import type { DirEntry } from './components/drop'
import { readFolder, sourceOf, type OnBatch, type ReadOptions, type Source } from './components/drop'
import { newFolder } from './export/export'
import { touchSystem } from './components/media'
import { whenFree, whenIdle } from './priority'

/**
 * Copies of photos picked one by one (or from Drive, OneDrive …) in browser-private storage (OPFS). The browser
 * forgets its access to such files, so without a copy "Pick up where you left off" could not open them again.
 */

interface Writable { write(d: Blob | string): Promise<void>; close(): Promise<void> }
interface Dir extends DirEntry {
  getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<Dir>
  getFileHandle(name: string, o?: { create?: boolean }): Promise<{ createWritable?(): Promise<Writable>; getFile(): Promise<File> }>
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

/** The folder of a copy, by its name: Safari cannot keep folder handles in IndexedDB. Undefined when it is gone. */
export async function openCopy(name: string): Promise<DirEntry | undefined> {
  try {
    return await (await root()).getDirectoryHandle(name)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotFoundError') return undefined
    throw e
  }
}

/** Where a photo is in a copy; its file is looked up only when it is opened. */
export const copySource = (dir: DirEntry, path: string): Source => ({
  path, handle: { kind: 'file', name: path, getFile: async () => (await (dir as Dir).getFileHandle(path)).getFile() },
})

/** The browser has no more space for a copy. */
export class NoSpace extends Error {}

/** A copy being written; `stop` ends it before the next photo. */
interface Job { stop: boolean; done: Promise<unknown> }
const jobs = new Map<string, Job>()
let turn: Promise<unknown> = Promise.resolve()

/** Copies are written one after the other. `work` gives the folder's name once it is known. */
function write<T>(work: (begin: (folder: string) => Job) => Promise<T>): Promise<T> {
  const job: Job = { stop: false, done: Promise.resolve() }
  let folder: string | undefined
  const run = turn.then(() => work((name) => { folder = name; jobs.set(name, job); return job }))
    .finally(() => { if (folder !== undefined) jobs.delete(folder) })
  turn = run.catch(() => undefined)
  job.done = turn
  return run
}

/** Ends the writing of these copies (of all without `names`), so they can be deleted. */
async function stopWriting(names?: string[]) {
  const list = [...jobs].filter(([n]) => !names || names.includes(n)).map(([, job]) => job)
  for (const job of list) job.stop = true
  await Promise.all(list.map((job) => job.done))
}

/** Asked when the space runs out: frees some and returns true, or returns false when there is none to free. */
export type MakeRoom = () => Promise<boolean>

/**
 * Writes the files into a new folder `name`; returns the folder. The list of names is written first and `onStart`
 * gets the folder and the photos' places in it then, so it can be listed at once: copying thousands of photos takes
 * minutes, and the user may go back to the start page before it ends. Throws `NoSpace` when the photos do not fit.
 */
export function saveCopies(files: File[], name: string, onStart?: (dir: DirEntry, plan: Plan) => unknown, makeRoom?: MakeRoom): Promise<DirEntry> {
  void navigator.storage.persist?.().catch(() => false)
  return write(async (begin) => {
    // Two picks with the same name (the same minute) get folders of their own.
    const dir = await newFolder(await root(), name)
    const job = begin(dir.name)
    const manifest: Manifest = {}
    const plan = planCopies(files, manifest)
    await writeManifest(dir, manifest, makeRoom)
    await onStart?.(dir, plan)
    await writeFiles(dir, plan, job, makeRoom)
    return dir
  })
}

/** `size` tells a photo cut off while it was written; missing in older copies. */
type Manifest = Record<string, { name: string; lastModified: number; size?: number }>
/** The photos of a copy with their names in it. */
export type Plan = (readonly [string, File])[]

/** Gives each file a free name in the copy and adds it to the manifest. */
export function planCopies(files: File[], manifest: Manifest): Plan {
  const used = new Set(Object.keys(manifest).map((n) => n.toLowerCase()))
  return files.map((f) => {
    let copy = f.name, k = 2
    while (used.has(copy.toLowerCase())) { const dot = f.name.lastIndexOf('.'); copy = dot > 0 ? `${f.name.slice(0, dot)}_${k++}${f.name.slice(dot)}` : `${f.name}_${k++}` }
    used.add(copy.toLowerCase())
    manifest[copy] = { name: f.name, lastModified: f.lastModified, size: f.size }
    return [copy, f] as const
  })
}

async function readManifest(dir: DirEntry): Promise<Manifest> {
  try {
    return JSON.parse(await (await (await (dir as Dir).getFileHandle(MANIFEST)).getFile()).text())
  } catch {
    return {}
  }
}

const writeManifest = (dir: Dir, manifest: Manifest, makeRoom?: MakeRoom) => store(dir, MANIFEST, new Blob([JSON.stringify(manifest)]), makeRoom)

export interface WriteRequest { folder: string; name: string; blob: Blob }
/** `broken`: writing stopped for an unknown reason; `failed`: the file could not even be created. */
export type WriteResponse = { result: 'ok' | 'unreadable' | 'full' } | { result: 'broken' | 'failed'; error: string }

/** Safari before 26 writes in a worker only (see copies.worker.ts). It ends a while after its last file. */
let writer: { w: Worker; timer?: ReturnType<typeof setTimeout> } | undefined
function writeInWorker(req: WriteRequest): Promise<WriteResponse> {
  const mine = writer ??= { w: new Worker(new URL('./copies.worker.ts', import.meta.url), { type: 'module' }) }
  clearTimeout(mine.timer)
  const end = () => { mine.w.terminate(); if (writer === mine) writer = undefined }
  return new Promise<WriteResponse>((resolve, reject) => {
    mine.w.onmessage = (e: MessageEvent<WriteResponse>) => { mine.timer = setTimeout(end, 5000); resolve(e.data) }
    mine.w.onerror = (e) => { e.preventDefault(); end(); reject(new Error(e.message || 'The copy stopped')) }
    mine.w.postMessage(req)
  })
}

async function writeOnce(dir: Dir, name: string, blob: Blob): Promise<WriteResponse> {
  const file = await dir.getFileHandle(name, { create: true })
  if (!file.createWritable) return writeInWorker({ folder: dir.name, name, blob })
  const w = await file.createWritable()
  try {
    await w.write(blob)
    await w.close()
    return { result: 'ok' }
  } catch (e) {
    await dir.removeEntry(name).catch(() => {})
    const kind = e instanceof DOMException ? e.name : ''
    if (kind === 'QuotaExceededError') return { result: 'full' }
    if (kind === 'NotReadableError' || kind === 'NotFoundError') return { result: 'unreadable' }
    throw e
  }
}

/** Writes one file; false when it cannot be read (e.g. the system took it back). */
async function store(dir: Dir, name: string, blob: Blob, makeRoom?: MakeRoom): Promise<boolean> {
  for (let tries = 1; ; tries++) {
    const r = await writeOnce(dir, name, blob)
    if (r.result === 'ok' || r.result === 'unreadable') return r.result === 'ok'
    // Safari closes files while the page is in the background: only a file that fails again and again tells of a full disk.
    if (r.result !== 'full' && tries < 3) { await new Promise((next) => setTimeout(next, 1000)); continue }
    if (r.result === 'failed') throw new Error(r.error)
    if (!await makeRoom?.()) throw new NoSpace(`No space for ${name}`)
    tries = 0
  }
}

async function writeFiles(dir: Dir, plan: Plan, job: Job, makeRoom?: MakeRoom) {
  // Reading and writing large files slows down the photos the viewer loads: the copy waits while it is open. On iPhone
  // and iPad it only waits while a photo loads: the photos cannot be picked again, so the copy must be done soon.
  const wait = touchSystem() === 'ios' ? whenFree : whenIdle
  for (const [copy, f] of plan) {
    await wait()
    if (job.stop) return
    if (!await store(dir, copy, f, makeRoom)) console.warn('Could not copy', f.name)
  }
}

/**
 * Adds photos to an existing copy ("More photos" in the menu), so "Pick up where you left off" opens them too.
 * Photos already in it are skipped. Returns the number of photos in the copy.
 */
export function addCopies(dir: DirEntry, files: File[], makeRoom?: MakeRoom): Promise<number> {
  return write(async (begin) => {
    const job = begin(dir.name)
    const manifest = await readManifest(dir)
    const there = await namesIn(dir as Dir)
    const have = new Set(Object.entries(manifest).filter(([n]) => there.has(n)).map(([, m]) => `${m.name}|${m.lastModified}`))
    const fresh = files.filter((f) => isImageFile(f) && !have.has(`${f.name}|${f.lastModified}`))
    const plan = planCopies(fresh, manifest)
    if (plan.length) {
      // The manifest first, as in `saveCopies`: a name in it without its file does no harm.
      await writeManifest(dir as Dir, manifest, makeRoom)
      await writeFiles(dir as Dir, plan, job, makeRoom)
    }
    return have.size + plan.length
  })
}

async function namesIn(dir: Dir): Promise<Set<string>> {
  const names = new Set<string>()
  for await (const n of dir.keys()) names.add(n)
  return names
}

/**
 * Deletes photos cut off when the page was closed while they were written. Photos are written in the order of the
 * manifest, so only one followed by a missing photo, or the last one, can be cut off.
 */
async function dropCutOff(dir: Dir, manifest: Manifest) {
  const there = await namesIn(dir)
  const names = Object.keys(manifest)
  for (const [i, n] of names.entries()) {
    const size = manifest[n].size
    if (size === undefined || !there.has(n) || (i + 1 < names.length && there.has(names[i + 1]))) continue
    if ((await (await dir.getFileHandle(n)).getFile()).size !== size) await dir.removeEntry(n)
  }
}

export const isImageFile = (f: File) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i.test(f.name)

/** Reads a folder of copies; the files get back their original names and dates, so saved results match them. */
export async function readCopies(dir: DirEntry, onBatch: OnBatch, opts?: ReadOptions): Promise<number> {
  // A copy still being written must be complete first: photos not in it yet would count as gone.
  await jobs.get(dir.name)?.done
  // No manifest: the copies keep their own names.
  const manifest = await readManifest(dir)
  await dropCutOff(dir as Dir, manifest).catch((e) => console.warn('Could not check the copy', e))
  return readFolder(dir, (files, total) => onBatch(files.map((f) => {
    const m = manifest[f.name]
    if (!m) return f
    const named = new File([f], m.name, { type: f.type, lastModified: m.lastModified })
    const source = sourceOf.get(f)
    if (source) sourceOf.set(named, source)
    return named
  }), total), opts)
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
  await stopWriting()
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
  await stopWriting(names)
  try {
    const r = await root()
    for (const n of names) await r.removeEntry(n, { recursive: true }).catch((e: unknown) => console.warn('Could not delete the copy', n, e))
  } catch (e) {
    console.warn('Could not delete copies', e)
  }
}
