// Keeps analysis results and the user's choices in the browser (IndexedDB), so work can go on later:
// choosing the same photos again restores them at once. Nothing leaves the device.
import type { FaceInfo, Metrics, Photo } from './analysis/types'
import type { Override } from './selection/select'
import type { DirEntry } from './components/drop'

export interface Saved {
  width: number
  height: number
  time: number
  hasExifTime: boolean
  metrics: Metrics
  thumb: Blob
  emb?: Float32Array
  aes?: number
  faces?: FaceInfo
  /** The AI models ran on this photo (or tried to). */
  ml: boolean
  /** Last time this photo was analysed or chosen again (ms); data unused for `KEEP_DAYS` is deleted. */
  used?: number
}

/** Saved photos not chosen again for this many days are deleted, e.g. photos deleted from the folder. */
export const KEEP_DAYS = 365
const DAY = 86_400_000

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
    const store = (await open()).transaction('photos', 'readwrite').objectStore('photos')
    const now = Date.now()
    const found = await Promise.all(keys.map((k) => result(store.get(k) as IDBRequest<Saved | undefined>)))
    // Mark them as used, at most once a day, so the clean-up keeps them.
    found.forEach((v, i) => { if (v && (v.used ?? 0) < now - DAY) store.put({ ...v, used: now }, keys[i]) })
    return found
  } catch {
    return keys.map(() => undefined)
  }
}

/** Deletes saved photos unused for `KEEP_DAYS`. Older data without a date gets today's date and a new term. */
export async function prune(now = Date.now()): Promise<number> {
  try {
    const tx = (await open()).transaction('photos', 'readwrite')
    let deleted = 0
    const req = tx.objectStore('photos').openCursor()
    req.onsuccess = () => {
      const c = req.result
      if (!c) return
      const v = c.value as Saved
      if (v.used === undefined) c.update({ ...v, used: now })
      else if (v.used < now - KEEP_DAYS * DAY) { c.delete(); deleted++ }
      c.continue()
    }
    await done(tx)
    return deleted
  } catch {
    return 0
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

export function toSaved(p: Photo, thumb: Blob, ml: boolean): Saved {
  return { width: p.width, height: p.height, time: p.time, hasExifTime: p.hasExifTime, metrics: p.metrics!, thumb, emb: p.emb, aes: p.aes, faces: p.faces, ml, used: Date.now() }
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

/** Deletes everything saved: analyses, thumbnails and choices. */
export async function clearAll(): Promise<void> {
  try {
    const tx = (await open()).transaction(['photos', 'session'], 'readwrite')
    tx.objectStore('photos').clear(); tx.objectStore('session').clear()
    await done(tx)
  } catch (e) {
    console.warn('Could not delete saved data', e)
  }
}

/** Remembers the picked folder, so "Pick up where you left off" can open it again (Chrome and Edge keep the handle). */
export async function saveFolder(dir: DirEntry): Promise<void> {
  try {
    const tx = (await open()).transaction('session', 'readwrite')
    tx.objectStore('session').put(dir, 'folder')
    await done(tx)
  } catch (e) {
    console.warn('Could not remember the folder', e)
  }
}

export async function loadFolder(): Promise<DirEntry | undefined> {
  try {
    return await result((await open()).transaction('session').objectStore('session').get('folder') as IDBRequest<DirEntry | undefined>)
  } catch {
    return undefined
  }
}

export async function forgetFolder(): Promise<void> {
  try {
    const tx = (await open()).transaction('session', 'readwrite')
    tx.objectStore('session').delete('folder')
    await done(tx)
  } catch { /* nothing to forget */ }
}
