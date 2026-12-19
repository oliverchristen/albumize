// Keeps analysis results and the user's choices in the browser (IndexedDB), so work can go on later:
// choosing the same photos again restores them at once. Nothing leaves the device.
import type { FaceInfo, Metrics, Photo } from './analysis/types'
import type { Override } from './selection/select'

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
}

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
    const store = (await open()).transaction('photos').objectStore('photos')
    return await Promise.all(keys.map((k) => result(store.get(k) as IDBRequest<Saved | undefined>)))
  } catch {
    return keys.map(() => undefined)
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
  return { width: p.width, height: p.height, time: p.time, hasExifTime: p.hasExifTime, metrics: p.metrics!, thumb, emb: p.emb, aes: p.aes, faces: p.faces, ml }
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
