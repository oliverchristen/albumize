import type { ShotInfo } from './analysis/exif'
// Keeps analysis results and the user's choices in the browser (IndexedDB), so work can go on later:
// choosing the same photos again restores them at once. Nothing leaves the device.
import { METRICS_VERSION, type FaceInfo, type Metrics, type Photo } from './analysis/types'
import type { Override, Settings } from './selection/select'
import type { DirEntry, Source } from './components/drop'
import type { Period } from './period'
import { copiesSupported, copySource, deleteCopies, openCopy, pruneCopies } from './copies'

export interface Saved {
  width: number
  height: number
  time: number
  hasExifTime: boolean
  metrics: Metrics
  thumb: Blob
  emb?: Float32Array
  dino?: Float32Array
  aes?: number
  faces?: FaceInfo
  /** Capture details (EXIF); missing in data saved by older versions. */
  shot?: ShotInfo | null
  /** The AI models ran on this photo (or tried to). */
  ml: boolean
  /** Last time the AI models were tried but gave no embedding (ms), e.g. offline; tried again a day later. */
  mlTried?: number
  /** Last time "Precise" was tried but gave no faces or no DINOv2 features (ms); tried again a day later. */
  preciseTried?: number
  /** Last time this photo was analysed or chosen again (ms); data unused for `KEEP_DAYS` is deleted. */
  used?: number
}

/** Saved photos not chosen again for this many days are deleted, e.g. photos deleted from the folder. */
export const KEEP_DAYS = 365
const DAY = 86_400_000
/** How often a photo opened again gets a new date of use. */
const USED_EVERY = 30 * DAY
/** Until then the models failed on iPads and older tablets for lack of address space (see ml/engineMemory.ts). */
const MEMORY_FIXED = Date.UTC(2026, 11, 22, 10, 45)

export interface Session {
  /** Manual choices by photo key. */
  overrides: [string, Override][]
  count: number
  savedAt: number
}

/** Identifies a photo across visits: the same file chosen again has the same name, size and date. */
export const photoKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`

let db: Promise<IDBDatabase> | undefined
function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('albumize', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('photos'); r.result.createObjectStore('session') }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  return db
}

const done = (tx: IDBTransaction) => new Promise<void>((resolve, reject) => {
  tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error)
})
const result = <T>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error) })

/** Saved results for these keys; missing ones are undefined. Never throws: without storage, everything is analysed anew. */
export async function loadPhotos(keys: string[]): Promise<(Saved | undefined)[]> {
  try {
    const db = await open()
    const store = db.transaction('photos').objectStore('photos')
    const now = Date.now()
    const found = await Promise.all(keys.map((k) => result(store.get(k) as IDBRequest<Saved | undefined>)))
    // Mark them as used, so the clean-up keeps them: once a month is enough, and not while the photos wait to show.
    const old = found.flatMap((v, i) => (v && (v.used ?? 0) < now - USED_EVERY ? [[keys[i], { ...v, used: now }] as [string, Saved]] : []))
    if (old.length) void savePhotos(old)
    return found
  } catch {
    return keys.map(() => undefined)
  }
}

/** The thumbnails for these keys; missing ones are undefined. Never throws. */
export async function loadThumbs(keys: string[]): Promise<(Blob | undefined)[]> {
  try {
    const store = (await open()).transaction('photos').objectStore('photos')
    return await Promise.all(keys.map(async (k) => (await result(store.get(k) as IDBRequest<Saved | undefined>))?.thumb))
  } catch {
    return keys.map(() => undefined)
  }
}

/** One record of the session store; undefined when it is missing or cannot be read. */
export async function readRecord<T>(name: string): Promise<T | undefined> {
  try {
    return await result((await open()).transaction('session').objectStore('session').get(name) as IDBRequest<T | undefined>)
  } catch {
    return undefined
  }
}

/** False when it could not be stored, e.g. for lack of space. */
export async function writeRecord(name: string, value: unknown): Promise<boolean> {
  try {
    const tx = (await open()).transaction('session', 'readwrite')
    tx.objectStore('session').put(value, name)
    await done(tx)
    return true
  } catch (e) {
    console.warn('Could not save', name, e)
    return false
  }
}

const startingWith = (prefix: string) => IDBKeyRange.bound(prefix, prefix + '\uffff')

/** Deletes all records of the session store whose name starts with `prefix`. */
export async function dropRecords(prefix: string): Promise<void> {
  try {
    const tx = (await open()).transaction('session', 'readwrite')
    tx.objectStore('session').delete(startingWith(prefix))
    await done(tx)
  } catch { /* nothing to delete */ }
}

/** The clean-up reads every saved photo: not while the user opens a folder, and not on every visit. */
const PRUNE_WAIT = 60_000
const PRUNE_EVERY = 7 * DAY
/** Runs `prune` once a week, a minute after the page opened. */
export function pruneLater() {
  setTimeout(async () => {
    if ((await readRecord<number>('pruned') ?? 0) > Date.now() - PRUNE_EVERY) return
    if (await writeRecord('pruned', Date.now())) await prune()
  }, PRUNE_WAIT)
}

/**
 * Deletes saved photos unused for `KEEP_DAYS`, and the choices made for them. Older data without a date gets today's
 * date and a new term.
 */
export async function prune(now = Date.now()): Promise<number> {
  try {
    const tx = (await open()).transaction(['photos', 'session'], 'readwrite')
    const gone = new Set<string>()
    const req = tx.objectStore('photos').openCursor()
    req.onsuccess = () => {
      const c = req.result
      if (!c) { forgetChoices(tx.objectStore('session'), gone); return }
      const v = c.value as Saved
      if (v.used === undefined) c.update({ ...v, used: now })
      else if (v.used < now - KEEP_DAYS * DAY) { c.delete(); gone.add(String(c.key)) }
      c.continue()
    }
    await done(tx)
    return gone.size
  } catch {
    return 0
  }
}

/** Takes the choices for these photo keys out of the saved session, so it does not grow for ever. */
function forgetChoices(store: IDBObjectStore, keys: Set<string>) {
  if (!keys.size) return
  const r = store.get('last') as IDBRequest<Session | undefined>
  r.onsuccess = () => {
    const s = r.result
    if (!s?.overrides.some(([k]) => keys.has(k))) return
    store.put({ ...s, overrides: s.overrides.filter(([k]) => !keys.has(k)) }, 'last')
  }
}

export async function savePhotos(items: [string, Saved][]): Promise<void> {
  if (!items.length) return
  try {
    const tx = (await open()).transaction('photos', 'readwrite')
    for (const [k, v] of items) tx.objectStore('photos').put(v, k)
    await done(tx)
  } catch (e) {
    console.warn('Could not save results', e)
  }
}

/** `precise`: the face model and DINOv2 were wanted for this photo. */
export function toSaved(p: Photo, thumb: Blob, ml: boolean, precise = false): Saved {
  const now = Date.now()
  return {
    width: p.width, height: p.height, time: p.time, hasExifTime: p.hasExifTime, metrics: p.metrics!, thumb, emb: p.emb, dino: p.dino,
    aes: p.aes, faces: p.faces, shot: p.shot, ml, used: now, ...(ml && !p.emb ? { mlTried: now } : {}),
    ...(precise && (!p.faces || (p.emb && !p.dino)) ? { preciseTried: now } : {}),
  }
}

/**
 * True when a saved photo must be analysed again: no result, an older measure, or AI results missing for the chosen
 * accuracy. A photo the AI models missed (e.g. offline, or the models failed to load) is tried again after a day, so a
 * passing failure does not cost it the AI for good, and a device where the models never work does not analyse
 * everything again on each visit. Tries before `MEMORY_FIXED` do not count. The same holds for the face model and DINOv2 of "Precise". Faces saved before
 * expressions were measured count as missing.
 */
export function needsAnalysis(s: Omit<Saved, 'thumb'> | undefined, want: { clip: boolean; faces: boolean }, now = Date.now()): boolean {
  if (!s || s.metrics.v !== METRICS_VERSION) return true
  if (want.clip && (!s.ml || (!s.emb && (s.mlTried ?? 0) < Math.max(now - DAY, MEMORY_FIXED)))) return true
  return want.faces && (!s.faces || s.faces.half === undefined || (!!s.emb && !s.dino)) && (s.preciseTried ?? 0) < now - DAY
}

export async function loadSession(): Promise<Session | undefined> {
  try {
    return await result((await open()).transaction('session').objectStore('session').get('last') as IDBRequest<Session | undefined>)
  } catch {
    return undefined
  }
}

export async function saveSession(s: Session): Promise<void> {
  try {
    const tx = (await open()).transaction('session', 'readwrite')
    tx.objectStore('session').put(s, 'last')
    await done(tx)
  } catch (e) {
    console.warn('Could not save the session', e)
  }
}

/**
 * Saves the choices for this tab's photos (`own`, by photo key) and keeps the saved choices of all other photos, so
 * a tab with another folder does not overwrite them. Read and write happen in one transaction.
 */
export async function saveChoices(own: Set<string>, choices: Map<string, Override>, count: number): Promise<Session> {
  const mine = [...choices].filter(([k]) => own.has(k))
  let saved: Session = { overrides: mine, count, savedAt: Date.now() }
  try {
    const tx = (await open()).transaction('session', 'readwrite')
    const store = tx.objectStore('session')
    const req = store.get('last') as IDBRequest<Session | undefined>
    req.onsuccess = () => {
      const others = (req.result?.overrides ?? []).filter(([k]) => !own.has(k))
      saved = { overrides: [...others, ...mine], count, savedAt: Date.now() }
      store.put(saved, 'last')
    }
    await done(tx)
  } catch (e) {
    console.warn('Could not save the choices', e)
  }
  return saved
}

/** Deletes everything saved: analyses, thumbnails and choices. */
export async function clearAll(): Promise<void> {
  try {
    const tx = (await open()).transaction(['photos', 'session'], 'readwrite')
    tx.objectStore('photos').clear(); tx.objectStore('session').clear()
    await done(tx)
    await pruneCopies()
  } catch (e) {
    console.warn('Could not delete saved data', e)
  }
}

export interface Folder {
  name: string
  handle: DirEntry
  /** Photos found when it was last read. */
  count: number
  /** Last time it was opened (ms). */
  opened: number
  /** A copy in browser storage of photos picked one by one (see copies.ts). */
  copy?: boolean
  /** Stays the same across visits; names the folder's list of photos (see `loadFolderFiles`). Missing in older lists. */
  id?: string
  /** The album name the user gave. */
  title?: string
  /** The album name from the capture dates (see `suggestName`), for copies, whose own name only tells when they were made. */
  suggested?: string
  /** Only the photos of this period belong to the album (see `PeriodPicker`). */
  period?: Period
  /** The album size and the rules of the selection; missing in lists of older versions. */
  settings?: Settings
}

/** The name shown for a folder: the one the user gave, else the one from the capture dates, else the folder's own. */
export const folderTitle = (f: Folder) => f.title || f.suggested || f.name

/** Where the photo keys of a folder are kept: apart from the folder list, which is read often and must stay small. */
const keysOf = (id: string) => 'keys:' + id

/** The file handles of a folder's photos, in the order of its keys: apart, as reading thousands of handles takes a second on a phone. */
const handlesOf = (id: string) => 'handles:' + id

/** A photo of a folder: its key, and where it is in the folder (missing for photos picked one by one). */
export interface FolderFile { key: string; source?: Source }
/** A photo as kept: its path in the folder, without its handle. Older versions kept only the key. */
type StoredKey = string | { key: string; path?: string }
export interface SavedFile { key: string; path?: string }
const toSavedFile = (f: StoredKey): SavedFile => (typeof f === 'string' ? { key: f } : f)
/** The photos with their handles; a photo without a path or handle has no source. */
export const withHandles = (files: SavedFile[], handles: (DirEntry | null)[] | undefined): FolderFile[] =>
  files.map(({ key, path }, i) => {
    const handle = handles?.[i]
    return handle && path !== undefined ? { key, source: { handle, path } } : { key }
  })

/**
 * The photos found when the folder was last read, in the order found, without their handles (see
 * `loadFolderHandles`); empty when unknown. "Pick up where you left off" shows them from storage at once.
 */
export async function loadFolderFiles(folder: Folder): Promise<SavedFile[]> {
  if (!folder.id) return []
  try {
    const list = await result((await open()).transaction('session').objectStore('session').get(keysOf(folder.id)) as IDBRequest<StoredKey[] | undefined>)
    return (list ?? []).map(toSavedFile)
  } catch {
    return []
  }
}

/** The file handles of the folder's photos, in the order of `loadFolderFiles`; a photo opens its file through it. */
export async function loadFolderHandles(folder: Folder, files: SavedFile[]): Promise<(DirEntry | null)[]> {
  if (!folder.id) return []
  // Photos in a copy are found by their name (see `toStore`).
  if (folder.copy) return files.map(({ path }) => (path === undefined ? null : copySource(folder.handle, path).handle))
  try {
    return (await result((await open()).transaction('session').objectStore('session').get(handlesOf(folder.id)) as IDBRequest<(DirEntry | null)[] | undefined>)) ?? []
  } catch {
    return []
  }
}

/** Name, size and date of a photo from its key (see `photoKey`). */
export function keyParts(key: string): { name: string; size: number; lastModified: number } {
  const b = key.lastIndexOf('|'), a = key.lastIndexOf('|', b - 1)
  return { name: key.slice(0, a), size: Number(key.slice(a + 1, b)), lastModified: Number(key.slice(b + 1)) }
}
/** The name of a photo from its key. */
export const keyName = (key: string) => keyParts(key).name

type SameEntry = DirEntry & { isSameEntry?(other: DirEntry): Promise<boolean> }

/** Folders picked before, newest first, so "Pick up where you left off" can open them again (Chrome and Edge keep the handles). */
export async function loadFolders(): Promise<Folder[]> {
  try {
    const list = await result((await open()).transaction('session').objectStore('session').get('folders') as IDBRequest<Folder[] | undefined>)
    const found = await Promise.all((list ?? []).map(withCopy))
    return found.filter((f) => !!f).sort((a, b) => b.opened - a.opened)
  } catch {
    return []
  }
}

/** Looks up the folder of a copy by its name; undefined when the copy is gone. */
async function withCopy(f: Folder): Promise<Folder | undefined> {
  if (!f.copy || !copiesSupported()) return f
  try {
    const handle = await openCopy(f.name)
    return handle && { ...f, handle }
  } catch {
    return { ...f, handle: f.handle ?? { kind: 'directory', name: f.name } }
  }
}

/** The list as kept: copies without their handle, as Safari cannot keep handles in IndexedDB (it throws). */
const toStore = (list: Folder[]) => list.map(({ handle, ...f }) => (f.copy && copiesSupported() ? f : { ...f, handle }))

/** Names of the copies in the folder list; null when the list cannot be read (then nothing may be deleted). */
export async function listedCopies(): Promise<string[] | null> {
  try {
    const list = await result((await open()).transaction('session').objectStore('session').get('folders') as IDBRequest<Folder[] | undefined>)
    return (list ?? []).filter((f) => f.copy).map((f) => f.name)
  } catch {
    return null
  }
}

/** Takes a folder off the list; a copy in browser storage is deleted with it. Analyses stay (they are shared). */
export function forgetFolder(folder: Folder): Promise<Folder[]> {
  return inTurn(() => forget(folder))
}

async function forget(folder: Folder): Promise<Folder[]> {
  const list = (await loadFolders()).filter((f) => (folder.id ? f.id !== folder.id : f.opened !== folder.opened))
  try {
    const tx = (await open()).transaction('session', 'readwrite')
    tx.objectStore('session').put(toStore(list), 'folders')
    if (folder.id) { tx.objectStore('session').delete(keysOf(folder.id)); tx.objectStore('session').delete(handlesOf(folder.id)); tx.objectStore('session').delete(startingWith(`pack:${folder.id}:`)) }
    await done(tx)
    if (folder.copy) await deleteCopies([folder.name])
  } catch (e) {
    console.warn('Could not forget the folder', e)
  }
  return list
}

/**
 * Removes copies that hold the same photos as a newer copy in the list (a bug started shared photos again each time
 * the start page opened, with a new copy each time). Returns the number removed.
 */
export async function dedupeCopies(): Promise<number> {
  const seen = new Set<string>()
  let removed = 0
  // Newest first: the newest of equal copies stays.
  for (const f of (await loadFolders()).filter((x) => x.copy)) {
    const keys = (await loadFolderFiles(f)).map((x) => x.key)
    if (!keys.length) continue
    const sig = [...keys].sort().join('\n')
    if (!seen.has(sig)) { seen.add(sig); continue }
    await forgetFolder(f)
    removed++
  }
  if (removed) folderEvents.dispatchEvent(new Event('change'))
  return removed
}

const folderEvents = new EventTarget()
/** Calls `f` whenever the folder list was saved; returns the function that stops it. */
export function onFoldersChanged(f: () => void): () => void {
  folderEvents.addEventListener('change', f)
  return () => folderEvents.removeEventListener('change', f)
}

/**
 * Adds the folder to the list, or updates it if it is there already. Keeps the 30 newest. With `atLeast`, a count
 * found so far (the folder is still being read, or reading stopped) does not lower the count from an earlier visit.
 * `files`: the photos of the folder; without them, the photos saved before stay. With `atLeast`, they are only the
 * photos read so far and are added to those saved before, so a folder left before it was read in full still shows at
 * once the next time.
 * `period`: the part of the folder just chosen, null for all of it; without it, the saved one stays. Another period is
 * another album: the photos and names saved before go. The settings stay: the open album writes its own.
 */
export function rememberFolder(handle: DirEntry, count: number, copy = false, atLeast = false, files?: FolderFile[], period?: Period | null): Promise<Folder[]> {
  return inTurn(() => remember(handle, count, copy, atLeast, files, period))
}

let turn: Promise<unknown> = Promise.resolve()
/** Runs changes of the folder list one after the other: each reads the list and writes it back. */
function inTurn<T>(f: () => Promise<T>): Promise<T> {
  const next = turn.then(f, f)
  turn = next.catch(() => undefined)
  return next
}

/** The place of the folder in the list; -1 when it is not there. */
async function indexOf(list: Folder[], handle: DirEntry): Promise<number> {
  for (let k = 0; k < list.length; k++) {
    if (await (list[k].handle as SameEntry).isSameEntry?.(handle)) return k
  }
  return -1
}

/** A folder's entry in the list; undefined when it is not in it. */
export async function folderEntry(handle: DirEntry): Promise<Folder | undefined> {
  try {
    const list = await loadFolders()
    return list[await indexOf(list, handle)]
  } catch {
    return undefined
  }
}

/** The id of a listed folder (see `Folder.id`); undefined when it is not in the list. */
export const folderId = async (handle: DirEntry): Promise<string | undefined> => (await folderEntry(handle))?.id

/**
 * Sets the album name of a listed folder: `title`, the user's ('' takes it away), or `suggested`, the one from the
 * capture dates; or the album's `settings`. A folder not (yet) in the list stays as it is.
 */
export function updateFolder(handle: DirEntry, changes: { title?: string; suggested?: string; settings?: Settings }): Promise<void> {
  return inTurn(async () => {
    try {
      const list = await loadFolders()
      const i = await indexOf(list, handle)
      if (i < 0) return
      const f = { ...list[i], ...changes }
      if (!f.title) delete f.title
      if (!f.suggested) delete f.suggested
      list[i] = f
      const tx = (await open()).transaction('session', 'readwrite')
      tx.objectStore('session').put(toStore(list), 'folders')
      await done(tx)
      folderEvents.dispatchEvent(new Event('change'))
    } catch (e) {
      console.warn('Could not update the folder', e)
    }
  })
}

async function remember(handle: DirEntry, count: number, copy: boolean, atLeast: boolean, files?: FolderFile[], chosen?: Period | null): Promise<Folder[]> {
  try {
    const list = await loadFolders()
    const i = await indexOf(list, handle)
    const saved = i >= 0 ? list[i].period : undefined
    const period = chosen === undefined ? saved : chosen ?? undefined
    if (i >= 0 && (saved?.from !== period?.from || saved?.to !== period?.to)) {
      delete list[i].title
      delete list[i].suggested
      atLeast = false
      files ??= []
    }
    if (atLeast && i >= 0) count = Math.max(count, list[i].count)
    const id = (i >= 0 ? list[i].id : undefined) ?? crypto.randomUUID()
    const { title, suggested, settings } = i >= 0 ? list[i] : {}
    const entry: Folder = { name: handle.name, handle, count, opened: Date.now(), id, ...(copy ? { copy } : {}), ...(title ? { title } : {}), ...(suggested ? { suggested } : {}), ...(period ? { period } : {}), ...(settings ? { settings } : {}) }
    if (i >= 0) list.splice(i, 1)
    list.unshift(entry)
    const keep = list.slice(0, 30)
    const tx = (await open()).transaction('session', 'readwrite')
    const store = tx.objectStore('session')
    store.put(toStore(keep), 'folders')
    const write = (all: (SavedFile & { handle: DirEntry | null })[]) => {
      store.put(all.map(({ key, path }) => (path === undefined ? key : { key, path })), keysOf(id))
      if (copy) store.delete(handlesOf(id))
      else store.put(all.map((f) => f.handle), handlesOf(id))
    }
    const now = files?.map(({ key, source }) => ({ key, path: source?.path, handle: source?.handle ?? null }))
    if (now && atLeast) {
      // Requests run in order: the keys are there when the handles are.
      const keys = store.get(keysOf(id)) as IDBRequest<StoredKey[] | undefined>
      const handles = store.get(handlesOf(id)) as IDBRequest<(DirEntry | null)[] | undefined>
      handles.onsuccess = () => {
        const have = new Set(now.map((f) => f.key))
        const before = (keys.result ?? []).map(toSavedFile).map((f, i) => {
          const handle = handles.result?.[i] ?? null
          return { key: f.key, path: copy || handle ? f.path : undefined, handle }
        })
        write([...now, ...before.filter((f) => !have.has(f.key))])
      }
    } else if (now) write(now)
    for (const f of list.slice(keep.length)) if (f.id) { store.delete(keysOf(f.id)); store.delete(handlesOf(f.id)); store.delete(startingWith(`pack:${f.id}:`)) }
    await done(tx)
    folderEvents.dispatchEvent(new Event('change'))
    await deleteCopies(list.slice(keep.length).filter((f) => f.copy).map((f) => f.name))
    return keep
  } catch (e) {
    console.warn('Could not remember the folder', e)
    return []
  }
}
