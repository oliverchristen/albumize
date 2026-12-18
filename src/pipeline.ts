import type { Photo } from './analysis/types'
import type { WorkerRequest, WorkerResponse } from './analysis/worker'
import type { Clip } from './ml/clip'
import type { Faces } from './ml/faces'

export type ModelState = 'off' | 'loading' | 'ready' | 'failed'
export interface MlState { clip: ModelState; faces: ModelState; loaded: number; total: number }

const IMAGE_NAME = /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i
/** Decoded images waiting for the AI models; decoding pauses above this so memory stays bounded. */
const MAX_PENDING = 12

export function isImage(f: File): boolean {
  return !f.name.startsWith('.') && (f.type.startsWith('image/') || IMAGE_NAME.test(f.name))
}

/**
 * Runs the analysis outside React: decoding and measuring in Web Workers, then the AI models on the main thread.
 * React reads it through `subscribe` and `version`.
 */
export class Pipeline {
  photos: Photo[] = []
  ml: MlState = { clip: 'off', faces: 'off', loaded: 0, total: 0 }
  version = 0
  private listeners = new Set<() => void>()
  private workers: { w: Worker; busy: boolean }[] = []
  private queue: Photo[] = []
  private pending: { photo: Photo; bitmap: ImageBitmap }[] = []
  private mlRunning = false
  private clip?: Clip
  private faces?: Faces
  private nextId = 0
  private notifyTimer = 0

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  getVersion = () => this.version

  private notify(now = false) {
    const fire = () => { this.notifyTimer = 0; this.version++; for (const fn of this.listeners) fn() }
    if (now) { clearTimeout(this.notifyTimer); fire() } else if (!this.notifyTimer) this.notifyTimer = window.setTimeout(fire, 400)
  }

  /** Loads CLIP (with the LAION head) and the face model. Failures leave the simple measures in place. */
  enableModels() {
    if (this.ml.clip !== 'off') return
    this.ml = { ...this.ml, clip: 'loading', faces: 'loading' }
    this.notify(true)
    import('./ml/clip').then((m) => m.loadClip((loaded, total) => { this.ml = { ...this.ml, loaded, total }; this.notify() }))
      .then((c) => { this.clip = c; this.ml = { ...this.ml, clip: 'ready' } })
      .catch((e) => { console.warn('CLIP failed to load', e); this.ml = { ...this.ml, clip: 'failed' } })
      .finally(() => this.modelSettled())
    import('./ml/faces').then((m) => m.loadFaces())
      .then((f) => { this.faces = f; this.ml = { ...this.ml, faces: 'ready' } })
      .catch((e) => { console.warn('Face model failed to load', e); this.ml = { ...this.ml, faces: 'failed' } })
      .finally(() => this.modelSettled())
  }

  private modelsLoading() { return this.ml.clip === 'loading' || this.ml.faces === 'loading' }

  private modelSettled() {
    this.notify(true)
    void this.runModels()
    this.pump()
  }

  add(files: Iterable<File>): number {
    const known = new Set(this.photos.map((p) => p.file.name + '|' + p.file.size))
    let added = 0
    for (const file of files) {
      if (!isImage(file) || known.has(file.name + '|' + file.size)) continue
      known.add(file.name + '|' + file.size)
      const photo: Photo = {
        id: this.nextId++, file, name: file.webkitRelativePath || file.name, status: 'wait',
        width: 0, height: 0, time: file.lastModified, hasExifTime: false,
      }
      this.photos.push(photo)
      this.queue.push(photo)
      added++
    }
    if (added) { this.pump(); this.notify(true) }
    return added
  }

  private pump() {
    // Phones get two workers: decoding several 12-megapixel photos at once can run out of memory there.
    const max = matchMedia('(pointer: coarse)').matches ? 2 : 4
    const n = Math.max(1, Math.min(max, (navigator.hardwareConcurrency || 4) - 1))
    while (this.workers.length < n) {
      const w = new Worker(new URL('./analysis/worker.ts', import.meta.url), { type: 'module' })
      const slot = { w, busy: false }
      w.onmessage = (e: MessageEvent<WorkerResponse>) => { slot.busy = false; this.done(e.data); this.pump() }
      w.onerror = () => { slot.busy = false; this.pump() }
      this.workers.push(slot)
    }
    for (const slot of this.workers) {
      if (slot.busy || !this.queue.length) continue
      if (this.modelsLoading() && this.pending.length >= MAX_PENDING) break
      const photo = this.queue.shift()!
      photo.status = 'run'
      slot.busy = true
      const msg: WorkerRequest = { id: photo.id, file: photo.file }
      slot.w.postMessage(msg)
    }
  }

  private done(r: WorkerResponse) {
    const photo = this.photos.find((p) => p.id === r.id)
    if (!photo) { if (r.ok) r.bitmap.close(); return }
    if (!r.ok) { photo.status = 'err'; photo.error = r.error; this.notify(); return }
    photo.width = r.width; photo.height = r.height; photo.metrics = r.metrics
    if (r.time) { photo.time = r.time; photo.hasExifTime = true }
    photo.thumbUrl = URL.createObjectURL(r.thumb)
    if (this.ml.clip === 'off' || (!this.modelsLoading() && !this.clip && !this.faces)) {
      r.bitmap.close()
      photo.status = 'ok'
    } else {
      this.pending.push({ photo, bitmap: r.bitmap })
      void this.runModels()
    }
    this.notify()
  }

  private async runModels() {
    if (this.mlRunning || this.modelsLoading()) return
    this.mlRunning = true
    try {
      while (this.pending.length) {
        const { photo, bitmap } = this.pending.shift()!
        try {
          if (this.faces) photo.faces = this.faces.run(bitmap)
          if (this.clip) Object.assign(photo, await this.clip.run(bitmap))
        } catch (e) {
          console.warn('Model failed on', photo.name, e)
        }
        bitmap.close()
        photo.status = 'ok'
        this.notify()
        this.pump()
        // let the page breathe between photos
        await new Promise((r) => setTimeout(r, 0))
      }
    } finally {
      this.mlRunning = false
    }
  }

  get finished() { return this.photos.every((p) => p.status === 'ok' || p.status === 'err') }

  dispose() {
    for (const s of this.workers) s.w.terminate()
    for (const p of this.photos) if (p.thumbUrl) URL.revokeObjectURL(p.thumbUrl)
    for (const x of this.pending) x.bitmap.close()
  }
}
