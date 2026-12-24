import { canOpen, type Photo, type Problem } from './analysis/types'
import { sourceOf, type Source } from './components/drop'
import { openPhoto } from './photoFile'
import type { Steps, WorkerRequest, WorkerResponse } from './analysis/worker'
import type { Clip, Device } from './ml/clip'
import type { Faces } from './ml/faces'
import { held, onRelease, viewing, whenFree } from './priority'
import { releaseThumb } from './thumbs'
import { keyName, keyParts, loadPhotos, needsAnalysis, photoKey, savePhotos, toSaved, type FolderFile, type Saved } from './store'
import { modelBlock, type Block } from './ml/crashGuard'
import { outOfMemory } from './outOfMemory'
import { nextTask } from './nextTask'
import { workerCount } from './workerCount'
import { loadPacks, savePacks, type Packed } from './pack'
import { DEFAULT_SETTINGS, rateAndGroup, rateInSteps, type Rated, type RateSettings } from './selection/select'

export type ModelState = 'off' | 'loading' | 'ready' | 'failed'
export interface MlState { clip: ModelState; faces: ModelState; loaded: number; total: number; cpu?: boolean; error?: string; device?: Device; gpuProblem?: string; block?: Block }

const IMAGE_NAME = /\.(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i
/** Decoded images waiting for the AI models; decoding pauses above this so memory stays bounded. */
const MAX_PENDING = 24
/** Photos the AI models take in one pass; batches run faster than single photos. */
const ML_BATCH = 8
/** While the viewer is open: one photo per pass, so a pass that cannot be stopped is short (phones run it on the main thread). */
const ML_BATCH_VIEWING = 1

/**
 * Longest time a worker may take for one photo while the page is visible. A worker that crashes (e.g. out of memory)
 * often says nothing; without a limit the analysis would wait for ever.
 */
const WORKER_TIMEOUT = 90000

/** started: photo taken on; posted: its file sent to the worker (after opening it). */
interface Slot { w: Worker; busy: boolean; photo?: Photo; started?: number; posted?: number; timer?: number }

/** Longest time one batch may take in the AI models before the analysis carries on without them. */
const MODEL_TIMEOUT = 120000

class Timeout extends Error {}
const stopAfter = <T,>(ms: number, work: Promise<T>) => Promise.race([
  work,
  new Promise<never>((_, reject) => setTimeout(() => reject(new Timeout(`no answer after ${ms / 1000} s`)), ms)),
])

/** The pace shown while working counts the last 10 seconds. */
const PACE_WINDOW = 10_000
/** Files read before their pace counts for the time left: the first come in a burst. */
const OPEN_MIN = 48

/**
 * Seconds left while the folder is read. The analysis then often waits for files, so the pace of the last photos
 * (`perPhoto`) is too slow. The time left is the longer of: reading the files still to come (`toOpen` at `openRate`
 * per second, the mean since reading began), and analysing the photos left at the pace the analysis manages with
 * files enough (`capacity` per second). Without these, `perPhoto`.
 */
export function secondsLeft(o: { left: number; perPhoto: number; capacity: number; toOpen: number; openRate: number }) {
  const work = o.capacity > 0 ? o.left / o.capacity : o.left * o.perPhoto
  const read = o.openRate > 0 ? o.toOpen / o.openRate : 0
  return Math.round(Math.max(work, read))
}

/** Up to this many photos, rating them all again takes no noticeable time; more are rated in small steps. */
const RATE_AT_ONCE = 1000
const sameRating = (a: RateSettings, b: RateSettings) =>
  a.weight === b.weight && a.similarity === b.similarity && a.blur === b.blur && a.eyes === b.eyes && a.docs === b.docs

/** Photos taken from storage in the first pass of `restoreSaved`, and in each pass after it. */
const RESTORE_FIRST = 100
const RESTORE_BATCH = 1000

/** So many photos read one by one, or analysed anew, make it worth writing the results of a folder together again. */
const PACK_MIN = 500

/** The fields of a photo that come from storage. */
const fromSaved = (s: Packed & { thumb?: Blob }) => ({
  width: s.width, height: s.height, time: s.time, hasExifTime: s.hasExifTime, metrics: s.metrics, emb: s.emb, dino: s.dino,
  aes: s.aes, faces: s.faces, shot: s.shot, thumb: s.thumb, status: 'ok' as const,
})

export function isImage(f: File): boolean {
  return !f.name.startsWith('.') && (f.type.startsWith('image/') || IMAGE_NAME.test(f.name))
}

/**
 * Runs the analysis outside React: decoding and measuring in Web Workers, then the AI models on the main thread.
 * React reads it through `subscribe` and `version`.
 */
export class Pipeline {
  photos: Photo[] = []
  /** The same photos by key and by id: looking through tens of thousands for each new one kept the page busy. */
  private byKey = new Map<string, Photo>()
  private byId = new Map<number, Photo>()
  private take(photo: Photo) {
    this.photos.push(photo)
    this.byKey.set(photo.key, photo)
    this.byId.set(photo.id, photo)
  }
  ml: MlState = { clip: 'off', faces: 'off', loaded: 0, total: 0 }
  private timeouts = 0
  /** Paused by the user, or because another tab took over: no new photos start; running ones finish. */
  paused = false
  /** The folder is still being read, so more photos will come. */
  reading = false
  /** While reading: the number of photos in the folder by name, once it is listed; 0 until then. */
  expected = 0
  version = 0
  private listeners = new Set<() => void>()
  private workers: Slot[] = []
  /** Last time the page became visible: a hidden or frozen page says nothing about a worker that hangs. */
  private shownAt = 0
  private disposed = false
  /** The pipeline that took over the photos ("Precise" chosen later); a folder still being read goes on there. */
  private successor?: Pipeline
  /** Closed by `dispose`: back to the start page or taken over by `successor`. */
  get closed() { return this.disposed }
  /** This pipeline, or the one that took over from it. */
  current(): Pipeline {
    return this.successor ? this.successor.current() : this
  }

  /** Hands the photos to `next` and closes this pipeline; photos of a folder still being read go on there. */
  handOver(next: Pipeline) {
    next.setReading(this.reading)
    next.expected = this.expected
    this.successor = next
    this.dispose()
  }
  /** The analysis goes on once the viewer has loaded its photos (see priority.ts). */
  private offRelease = onRelease(() => { this.pump(); void this.runModels(); if (this.late) { this.late = false; this.notify() } })
  /** An update that waited for the viewer: drawing thousands of photos would slow its photos down. */
  private late = false
  private onVisible = () => { if (document.visibilityState === 'visible') this.shownAt = performance.now() }
  private queue: Photo[] = []
  private pending: { photo: Photo; bitmap: ImageBitmap }[] = []
  private mlRunning = false
  private clip?: Clip
  private faces?: Faces
  private nextId = 0
  private doneTimes: number[] = []
  /** When files were opened and photos analysed, for the pace shown while working (see `pace`). */
  private openedAt: number[] = []
  private analysedAt: number[] = []
  /** Batches through the AI models: when done, how long they took (ms) and how many photos. */
  private modelRuns: { at: number; ms: number; n: number }[] = []
  /** Photos through the workers (opening the file, decoding, measuring): when done and how long it took (ms). */
  private workerRuns: { at: number; ms: number; steps?: Steps & { open: number } }[] = []
  /** While the folder is read: when the first file came and how many came since, for the pace of reading it. */
  private readStart = 0
  private readCount = 0
  /** Photos per second the analysis manages when it has files enough (see `pace`); 0 until measured. */
  private capacity = 0
  private toSave: [string, Saved][] = []
  private saveTimer = 0
  /** Photos restored from an earlier visit, without analysing them again. */
  restored = 0
  private notifyTimer = 0

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  getVersion = () => this.version

  private notify(now = false) {
    const fire = () => {
      this.notifyTimer = 0
      if (!now && held()) { this.late = true; return }
      if (this.photos.length <= RATE_AT_ONCE) { this.rated = undefined; this.changed(); return }
      // The ratings follow once they are ready; what else changed shows now if it must.
      if (now) this.changed()
      this.rateAgain()
    }
    // Large collections update less often: rating and drawing thousands of photos takes time on a phone.
    const delay = this.photos.length > 1000 ? 2000 : this.photos.length > 300 ? 1000 : 400
    if (now) { clearTimeout(this.notifyTimer); fire() } else if (!this.notifyTimer) this.notifyTimer = window.setTimeout(fire, delay)
  }

  private changed() {
    this.version++
    for (const fn of this.listeners) fn()
  }

  /** The last ratings and the settings they were made with. With many photos they can be a moment behind the photos. */
  private rated?: { settings: RateSettings; value: Rated }
  /** The settings in use, for the ratings made in the background. */
  private rateSettings: RateSettings = DEFAULT_SETTINGS
  /** Runs while the photos are rated in the background. */
  private rating?: Promise<void>
  private rateMore = false

  /**
   * The ratings and groups of the photos; the same object until they change. With many photos and other settings, these
   * are the last ones until `rateWith` has made the new ones (see `outdated`).
   */
  ratings(settings: RateSettings): Rated {
    this.rateSettings = settings
    if (!this.rated || (this.photos.length <= RATE_AT_ONCE && this.outdated(settings))) this.rated = { settings, value: rateAndGroup(this.photos, settings) }
    return this.rated.value
  }

  /** The ratings were made with other settings than these. */
  outdated(settings: RateSettings): boolean {
    return !!this.rated && !sameRating(this.rated.settings, settings)
  }

  /** Rates the photos in the background if the ratings were made with other settings. */
  rateWith(settings: RateSettings) {
    this.rateSettings = settings
    if (this.outdated(settings)) this.rateAgain()
  }

  /** Rates the photos anew in small steps, so the page stays usable with tens of thousands of them. */
  private rateAgain() {
    this.rateMore = true
    this.rating ??= this.rateAll()
  }

  private async rateAll() {
    try {
      while (this.rateMore && !this.disposed) {
        this.rateMore = false
        const settings = this.rateSettings
        const wanted = () => sameRating(settings, this.rateSettings)
        const value = await rateInSteps(this.photos, settings, () => !this.disposed && wanted())
        if (this.disposed) return
        // The user changed a setting meanwhile: start again with the new one.
        if (!value || !wanted()) { this.rateMore = true; continue }
        this.rated = { settings, value }
        this.changed()
      }
    } finally {
      // Here and not once the promise has settled: a call of `rateAgain` between the two would be lost.
      this.rating = undefined
    }
  }

  /**
   * Loads CLIP (with the LAION head) and, if `faces` is set, the face model. Failures leave the simple measures in place.
   */
  enableModels(faces: boolean) {
    if (this.ml.clip !== 'off') return
    this.ml = { ...this.ml, clip: 'loading', faces: faces ? 'loading' : 'off' }
    // The large models would crash the tab: only the small face model, which these devices manage.
    const block = modelBlock()
    if (block) this.ml = { ...this.ml, clip: 'failed', block }
    this.notify(true)
    const load = () => import('./ml/clip').then((m) => m.loadClip((loaded, total, cpu) => { this.ml = { ...this.ml, loaded, total, cpu }; this.notify() }, { dino: faces }))
    // One retry: a dropped connection or a busy start must not cost the whole run its AI.
    if (!block) load().catch((e) => { console.warn('CLIP failed to load, trying again', e); return new Promise((r) => setTimeout(r, 3000)).then(load) })
      .then((c) => { this.clip = c; this.ml = { ...this.ml, clip: 'ready', device: c.device(), gpuProblem: c.problem() } })
      .catch((e) => { console.warn('CLIP failed to load', e); this.ml = { ...this.ml, clip: 'failed', error: String(e) } })
      .finally(() => this.modelSettled())
    if (!faces) return
    import('./ml/faces').then((m) => m.loadFaces())
      .then((f) => { this.faces = f; this.ml = { ...this.ml, faces: 'ready' } })
      .catch((e) => { console.warn('Face model failed to load', e); this.ml = { ...this.ml, faces: 'failed' } })
      .finally(() => this.modelSettled())
  }

  modelsLoading() { return this.ml.clip === 'loading' || this.ml.faces === 'loading' }

  /**
   * CLIP failed for a reason that will likely hold on the next visit too. Too little memory passes, e.g. once other tabs
   * are closed: the next visit tries again at once.
   */
  private get modelsTried() { return this.ml.clip === 'failed' && !this.ml.block && !outOfMemory(this.ml.error) }

  private modelSettled() {
    this.notify(true)
    void this.runModels()
    this.pump()
  }

  /**
   * Takes new photos; returns how many were taken. A photo shown from storage (see `restoreSaved`) gets its file here.
   */
  add(files: Iterable<File>): number {
    const fresh: Photo[] = []
    let found = 0
    for (const file of files) {
      const key = photoKey(file)
      if (!isImage(file)) continue
      const have = this.byKey.get(key)
      if (have) {
        if (!have.file) {
          have.file = file; have.source ??= sourceOf.get(file); found++; this.opened()
          if (this.unopened.delete(have)) this.queue.push(have)
        }
        continue
      }
      const photo: Photo = {
        id: this.nextId++, file, source: sourceOf.get(file), key, name: file.webkitRelativePath || file.name, status: 'wait',
        width: 0, height: 0, time: file.lastModified, hasExifTime: false,
      }
      this.opened()
      this.take(photo)
      fresh.push(photo)
    }
    // Only the first photos show at once (the page switches to them). A folder comes in batches of 24: drawing all
    // photos again for each one kept the main thread busy, and on phones the AI models run there.
    if (fresh.length) { void this.restore(fresh); this.notify(this.photos.length === fresh.length) }
    else if (found) { this.notify(); if (this.queue.length) this.pump() }
    return fresh.length + found
  }

  private opened() {
    const now = performance.now()
    this.openedAt.push(now)
    if (!this.reading) return
    if (!this.readStart) this.readStart = now
    this.readCount++
  }

  /** The AI results the chosen accuracy needs. */
  private get wanted() {
    // Left out: photos without CLIP are not analysed again on each visit, only once the models may load.
    return { clip: this.ml.clip !== 'off' && !this.ml.block, faces: this.ml.faces === 'loading' || this.ml.faces === 'ready' }
  }

  /** Takes results saved on an earlier visit; only the other photos go to the analysis. */
  private async restore(fresh: Photo[]) {
    const saved = await loadPhotos(fresh.map((p) => p.key))
    // Closed meanwhile (start page): nothing more to show, and no thumbnail URL that no one frees.
    if (this.disposed) return
    const want = this.wanted
    fresh.forEach((photo, i) => {
      const s = saved[i]
      if (this.byId.get(photo.id) !== photo) return
      if (!s || needsAnalysis(s, want)) {
        // Results of an earlier visit show while the photo is analysed again.
        if (s) Object.assign(photo, fromSaved(s), { status: 'wait', stale: true })
        this.queue.push(photo)
        return
      }
      Object.assign(photo, fromSaved(s))
      this.keepTries(photo.key, s)
      this.restored++
    })
    this.pump()
    this.notify()
  }

  /**
   * "Pick up where you left off": shows the photos of a folder from storage at once, as opening thousands of files
   * takes minutes on Android. A photo with a source opens its file only when needed (see photoFile.ts); one without
   * gets its file when the folder is read, through `add`, and goes if it has none when reading ends (see `setReading`).
   * Photos that must be analysed again are analysed once their file is there. Photos taken before without a source get
   * it here. `folder`: its id in the folder list, to read the results kept together for it (see pack.ts). Returns the
   * number of photos taken.
   */
  async restoreSaved(all: FolderFile[], onFirst?: () => void, folder?: string): Promise<number> {
    let placed = false
    for (const { key, source } of all) {
      const p = this.byKey.get(key)
      if (!p || !source) continue
      placed ||= !p.source
      p.source ??= source
      if (this.unopened.delete(p)) this.queue.push(p)
    }
    // An open viewer waits for the place of its photo.
    if (placed) this.notify()
    if (this.queue.length) this.pump()
    let count = 0
    const show = (taken: number) => {
      if (!taken) return
      const first = !count
      count += taken
      this.notify(first)
      if (first) onFirst?.()
      if (this.queue.length) this.pump()
    }
    if (folder) {
      const sources = new Map(all.map((f) => [f.key, f.source]))
      for await (const part of loadPacks(folder)) {
        if (this.disposed) return count
        const want = this.wanted
        let taken = 0
        for (const [key, s] of part) {
          // Photos to analyse again: their own record may have newer results, from another folder. They come below.
          if (!sources.has(key) || this.byKey.has(key) || needsAnalysis(s, want)) continue
          this.takeSaved(key, sources.get(key), s, true)
          this.packed.add(key)
          taken++
        }
        show(taken)
      }
    }
    const files = all.filter((f) => !this.byKey.has(f.key))
    // The first photos come alone, so the overview shows at once; reading thousands from storage takes seconds on a phone.
    for (let from = 0, size = count ? RESTORE_BATCH : RESTORE_FIRST; from < files.length; from += size, size = RESTORE_BATCH) {
      const part = files.slice(from, from + size)
      const saved = await loadPhotos(part.map((f) => f.key))
      if (this.disposed) return count
      const want = this.wanted
      let taken = 0
      part.forEach(({ key, source }, i) => {
        const s = saved[i]
        if (this.byKey.has(key) || (!s && !source)) return
        this.takeSaved(key, source, s, !!s && !needsAnalysis(s, want))
        taken++
      })
      show(taken)
    }
    // All are there: without the delay of the last `notify`.
    if (count > RESTORE_FIRST) this.notify(true)
    if (folder) void this.savePacks(folder)
    return count
  }

  /** A photo of a folder with its results from storage, if it has any. */
  private takeSaved(key: string, source: Source | undefined, s: (Packed & { thumb?: Blob }) | undefined, ready: boolean) {
    // Results of an earlier visit show at once, also while the photo is analysed again.
    const photo: Photo = s
      ? { id: this.nextId++, key, name: keyName(key), source, ...fromSaved(s), status: ready ? 'ok' : 'wait', stale: !ready || undefined }
      : { id: this.nextId++, key, name: keyName(key), source, status: 'wait', width: 0, height: 0, time: keyParts(key).lastModified, hasExifTime: false }
    if (s) this.keepTries(key, s)
    if (ready) this.restored++
    // Without a source, the analysis waits for the file from the folder (see `add`).
    else if (source) this.queue.push(photo)
    else this.unopened.add(photo)
    this.take(photo)
  }

  /** What storage knows about the AI models' tries on each photo; it is not part of the photo. */
  private tries = new Map<string, Pick<Saved, 'ml' | 'mlTried' | 'preciseTried'>>()
  private keepTries(key: string, { ml, mlTried, preciseTried }: Pick<Saved, 'ml' | 'mlTried' | 'preciseTried'>) {
    this.tries.set(key, { ml, ...(mlTried ? { mlTried } : {}), ...(preciseTried ? { preciseTried } : {}) })
  }
  /** Keys of the photos whose results are in the records of the folder (see pack.ts). */
  private packed = new Set<string>()
  private packing = false

  /** Writes the results of the folder together, so it opens fast the next time. Only when enough of them are new. */
  async savePacks(folder: string) {
    if (this.packing || this.disposed) return
    const list = this.photos.filter((p) => p.status === 'ok' && !p.stale && p.metrics && this.tries.has(p.key))
    if (list.reduce((n, p) => n + (this.packed.has(p.key) ? 0 : 1), 0) < PACK_MIN) return
    this.packing = true
    try {
      const items = list.map((p): [string, Packed] => [p.key, {
        width: p.width, height: p.height, time: p.time, hasExifTime: p.hasExifTime, metrics: p.metrics!, emb: p.emb, dino: p.dino,
        aes: p.aes, faces: p.faces, shot: p.shot, ...this.tries.get(p.key)!,
      }])
      // Also when the user goes back to the start page meanwhile: the next visit gains from it.
      await savePacks(folder, items, async () => { await whenFree(); await nextTask(); return true })
      this.packed = new Set(list.map((p) => p.key))
    } finally {
      this.packing = false
    }
  }

  /** Shows all changes now, without the delay of `notify`. */
  async show() {
    this.notify(true)
    // Of a large folder, the photos are in the views only once they are rated.
    await this.rating
  }

  /** Photos to analyse again once their file comes from the folder. */
  private unopened = new Set<Photo>()

  /** Photos whose file is there or can be opened; the others show from storage while the folder is being read. */
  get ready() { return this.photos.filter(canOpen).length }

  /** Takes out photos no longer in their folder. */
  drop(keys: string[]) {
    const gone = new Set(keys)
    const out = this.photos.filter((p) => gone.has(p.key))
    if (!out.length) return
    for (const p of out) releaseThumb(p)
    this.photos = this.photos.filter((p) => !gone.has(p.key))
    this.queue = this.queue.filter((p) => !gone.has(p.key))
    for (const p of out) { this.unopened.delete(p); this.byKey.delete(p.key); this.byId.delete(p.id) }
    this.notify(true)
  }

  /** Saves a finished photo for later visits; writes are grouped, once a second. */
  private finish(photo: Photo, ml: boolean) {
    photo.status = 'ok'
    photo.stale = undefined
    this.doneTimes.push(performance.now())
    this.analysedAt.push(performance.now())
    const thumb = photo.thumb
    if (!thumb) return
    const saved = toSaved(photo, thumb, ml, this.ml.faces !== 'off')
    this.toSave.push([photo.key, saved])
    this.keepTries(photo.key, saved)
    this.packed.delete(photo.key)
    if (!this.saveTimer) {
      this.saveTimer = window.setTimeout(() => {
        this.saveTimer = 0
        void savePhotos(this.toSave.splice(0))
      }, 1000)
    }
  }

  setReading(reading: boolean) {
    if (this.reading === reading) return
    this.reading = reading
    this.readStart = 0
    this.readCount = 0
    // While reading, the analysis waits for files: that pace says nothing about the time left once all are there.
    if (!reading) { this.expected = 0; this.doneTimes = []; this.dropMissing() }
    this.notify(true)
  }

  /** Takes out photos shown from storage that got no file and cannot open one: they are no longer in the folder. */
  private dropMissing() {
    this.drop(this.photos.filter((p) => !canOpen(p)).map((p) => p.key))
  }

  setExpected(n: number) {
    if (this.expected === n) return
    this.expected = n
    this.notify()
  }

  /** All photos, including those of the folder not read yet, once their number is known. */
  get total() { return this.reading ? Math.max(this.expected, this.photos.length) : this.photos.length }

  /** False while photos still come and their number is not known yet. */
  get totalKnown() { return !this.reading || this.expected > 0 }

  /** Pauses or resumes the analysis. */
  setPaused(paused: boolean) {
    if (this.paused === paused) return
    this.paused = paused
    // The pace before a pause says nothing about the time left after it.
    if (!paused) { this.doneTimes = []; this.pump(); void this.runModels() }
    this.notify(true)
  }

  private spawn(): Slot {
    const slot: Slot = { w: new Worker(new URL('./analysis/worker.ts', import.meta.url), { type: 'module' }), busy: false }
    if (!this.workers.length) document.addEventListener('visibilitychange', this.onVisible)
    slot.w.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const now = performance.now()
      const r = e.data
      if (slot.started !== undefined) {
        this.workerRuns.push({ at: now, ms: now - slot.started, steps: r.ok && slot.posted !== undefined ? { ...r.steps, open: slot.posted - slot.started } : undefined })
      }
      this.release(slot); this.done(e.data); this.pump()
    }
    slot.w.onerror = (e) => { e.preventDefault(); this.fail(slot, e.message || 'the worker crashed') }
    return slot
  }

  /** A photo the analysis could not finish; one analysed again keeps its earlier results. */
  private failed(photo: Photo, problem: Problem, error: string) {
    console.warn('Could not analyse', photo.name, error)
    if (photo.stale) { photo.status = 'ok'; photo.stale = undefined; return }
    photo.status = 'err'
    photo.problem = problem
  }

  private release(slot: Slot) {
    clearTimeout(slot.timer)
    slot.busy = false
    slot.photo = undefined
  }

  /** Ends a worker that crashed or hangs; its photo counts as failed and a new worker takes the next ones. */
  private fail(slot: Slot, error: string) {
    const photo = slot.photo
    this.release(slot)
    slot.w.terminate()
    this.workers = this.workers.filter((x) => x !== slot)
    if (photo?.status === 'run') { this.failed(photo, 'stopped', error); this.notify() }
    this.pump()
  }

  private watch(slot: Slot, wait = WORKER_TIMEOUT) {
    slot.timer = window.setTimeout(() => {
      const since = Math.max(slot.started!, this.shownAt)
      const left = WORKER_TIMEOUT - (performance.now() - since)
      if (document.visibilityState === 'hidden' || left > 0) this.watch(slot, Math.max(left, 1000))
      else this.fail(slot, `no answer after ${WORKER_TIMEOUT / 1000} s`)
    }, wait)
  }

  private pump() {
    if (this.paused || this.disposed || held()) return
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    const n = workerCount(navigator.hardwareConcurrency || 4, memory, matchMedia('(pointer: coarse)').matches)
    while (this.workers.length < n) this.workers.push(this.spawn())
    // While the viewer is open, one worker only: the cores go to the photo the user looks at.
    let free = viewing() ? 1 - this.workers.filter((s) => s.busy).length : n
    for (const slot of this.workers) {
      if (slot.busy || !this.queue.length) continue
      if (free-- <= 0) break
      if (this.pending.length >= MAX_PENDING) break
      const photo = this.queue.shift()!
      // The pace starts with the first photo started; with AI models still loading, with their first batch instead.
      if (!this.doneTimes.length && !this.modelsLoading()) this.doneTimes.push(performance.now())
      photo.status = 'run'
      slot.busy = true
      slot.photo = photo
      slot.started = performance.now()
      slot.posted = undefined
      this.watch(slot)
      // A photo shown from storage opens its file only now.
      const had = !!photo.file
      void openPhoto(photo).then((file) => {
        if (file && !had) this.openedAt.push(performance.now())
        if (slot.photo !== photo) return
        if (!file) { this.release(slot); this.failed(photo, 'access', 'the file cannot be opened'); this.notify(); this.pump(); return }
        const msg: WorkerRequest = { id: photo.id, file }
        slot.posted = performance.now()
        slot.w.postMessage(msg)
      })
    }
  }

  private done(r: WorkerResponse) {
    const photo = this.byId.get(r.id)
    if (!photo) { if (r.ok) r.bitmap.close(); return }
    if (!r.ok) { this.failed(photo, r.problem, r.error); this.notify(); return }
    photo.width = r.width; photo.height = r.height; photo.metrics = r.metrics
    if (r.time) { photo.time = r.time; photo.hasExifTime = true }
    photo.shot = r.shot
    if (photo.thumb !== r.thumb) releaseThumb(photo)
    photo.thumb = r.thumb
    if (this.ml.clip === 'off' || (!this.modelsLoading() && !this.clip && !this.faces)) {
      r.bitmap.close()
      // Models that failed to load count as tried; a later visit tries again after a day (see needsAnalysis).
      this.finish(photo, this.modelsTried)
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
      while (this.pending.length && !this.paused && !this.disposed && !held()) {
        const batch = this.pending.splice(0, viewing() ? ML_BATCH_VIEWING : ML_BATCH)
        if (!this.doneTimes.length) this.doneTimes.push(performance.now())
        this.pump()
        let hidden = document.visibilityState === 'hidden'
        const onHide = () => { hidden = true }
        document.addEventListener('visibilitychange', onHide)
        const started = performance.now()
        try {
          // The face model runs on the main thread: a click waits for one photo at most, not for the whole batch.
          if (this.faces) for (const { photo, bitmap } of batch) { photo.faces = this.faces.run(bitmap); await nextTask() }
          if (this.clip) {
            const out = await stopAfter(MODEL_TIMEOUT, this.clip.run(batch.map((x) => x.bitmap)))
            batch.forEach(({ photo }, i) => Object.assign(photo, out[i]))
            // DINOv2 may join later, and a GPU that fails moves the models to the CPU.
            const device = this.clip.device()
            if (device !== this.ml.device) this.ml = { ...this.ml, device, gpuProblem: this.clip.problem() }
            this.timeouts = 0
          }
        } catch (e) {
          console.warn('Model failed', e)
          // A model that stops answering must not hold up the analysis. A hidden page may be slowed down by the
          // browser, so only timeouts while visible count; after three in a row, carry on with the simple measures.
          if (e instanceof Timeout && !hidden && ++this.timeouts >= 3) {
            this.clip = undefined; this.ml = { ...this.ml, clip: 'failed', error: String(e) }
          }
        } finally {
          document.removeEventListener('visibilitychange', onHide)
        }
        const end = performance.now()
        if (this.clip || this.faces) this.modelRuns.push({ at: end, ms: end - started, n: batch.length })
        for (const { photo, bitmap } of batch) {
          bitmap.close()
          // Saved as done with the models unless CLIP missed it for a passing reason; then a later visit tries again.
          // After a failure of the model itself, a visit a day later tries again (see needsAnalysis).
          this.finish(photo, photo.emb !== undefined || this.modelsTried)
        }
        this.notify()
        this.pump()
        // let the page breathe between batches
        await new Promise((r) => setTimeout(r, 0))
      }
    } finally {
      this.mlRunning = false
    }
  }

  /**
   * Remaining time in seconds, from the pace of the last photos; null until it can be estimated. `doneTimes` starts
   * with the moment the first photo started, so a first batch of the AI models is enough.
   */
  get secondsLeft(): number | null {
    const left = this.photos.filter((p) => p.status === 'wait' || p.status === 'run').length + this.total - this.photos.length
    // The AI models finish photos in batches of up to 8 at the same moment: the pace counts the photos finished after
    // the first moment, so a batch does not count as 8 photos done in no time.
    const recent = this.doneTimes.slice(-60)
    const after = recent.filter((x) => x > recent[0]).length
    if (!left || after < 8) return null
    const perPhoto = (recent[recent.length - 1] - recent[0]) / after / 1000
    if (!this.reading || !this.totalKnown) return Math.round(left * perPhoto)
    const now = performance.now()
    const openRate = this.readCount >= OPEN_MIN && now > this.readStart ? this.readCount / ((now - this.readStart) / 1000) : 0
    return secondsLeft({ left, perPhoto, capacity: this.capacity, toOpen: this.total - this.ready, openRate })
  }

  /**
   * Files opened and photos analysed per second, over the last `PACE_WINDOW` ms. `models` and `workers`: photos per
   * second the AI models and the decoding workers would each manage alone (photos over the time they were busy). The
   * slower of the two sets the pace. Undefined without runs in the window.
   */
  pace(now = performance.now()): { opened: number; analysed: number; models?: number; workers?: number; steps?: Steps & { open: number } } {
    const recent = (list: number[]) => {
      while (list.length && list[0] < now - PACE_WINDOW) list.shift()
      return list.length / (PACE_WINDOW / 1000)
    }
    while (this.modelRuns.length && this.modelRuns[0].at < now - PACE_WINDOW) this.modelRuns.shift()
    let ms = 0, n = 0
    for (const r of this.modelRuns) { ms += r.ms; n += r.n }
    // The workers run side by side: photos per second of one worker, times the number of workers.
    while (this.workerRuns.length && this.workerRuns[0].at < now - PACE_WINDOW) this.workerRuns.shift()
    const wms = this.workerRuns.reduce((a, r) => a + r.ms, 0)
    const workers = wms > 0 ? this.workerRuns.length / (wms / 1000) * Math.max(1, this.workers.length) : undefined
    // Average time per step of one photo in a worker (opening the file, decoding, measuring, thumbnail).
    const withSteps = this.workerRuns.flatMap((r) => (r.steps ? [r.steps] : []))
    const avg = (k: keyof (Steps & { open: number })) => withSteps.reduce((a, x) => a + x[k], 0) / withSteps.length
    const steps = withSteps.length ? { open: avg('open'), read: avg('read'), decode: avg('decode'), measure: avg('measure'), thumb: avg('thumb') } : undefined
    const models = ms > 0 ? n / (ms / 1000) : undefined
    const ml = this.wanted.clip || this.wanted.faces
    if (workers !== undefined && (!ml || models !== undefined)) this.capacity = ml ? Math.min(workers, models!) : workers
    return { opened: recent(this.openedAt), analysed: recent(this.analysedAt), models, workers, steps }
  }

  get finished() { return !this.reading && this.photos.every((p) => p.status === 'ok' || p.status === 'err') }

  dispose() {
    this.disposed = true
    this.offRelease()
    document.removeEventListener('visibilitychange', this.onVisible)
    clearTimeout(this.saveTimer)
    void savePhotos(this.toSave.splice(0))
    for (const s of this.workers) { clearTimeout(s.timer); s.w.terminate() }
    for (const p of this.photos) releaseThumb(p)
    for (const x of this.pending.splice(0)) x.bitmap.close()
  }
}
