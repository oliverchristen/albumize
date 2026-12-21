// Some phone GPUs hang on CLIP or DINOv2 in WebGPU, crash the tab, or return wrong values. Before a model uses the
// GPU, a test batch checks that the answers are plausible. The result is kept per device: a model that failed, or
// whose tab closed during the test, uses WebAssembly without trying again, for RETEST_DAYS. Then it gets a new try,
// as a browser update can fix the GPU path. (Keyed to the browser version before: on Oli's phone the verdicts were
// lost again and again, and the 4-bit model broke the GPU on each of those visits.)

const KEY = 'albumize/gpu'
/** Raised when the test changes: each device tests again. */
const VERSION = 4
const RETEST_DAYS = 30

/** The "-fp16" entries are the second try with models in plain 16 bit, after the 4-bit models failed. */
export type GpuModel = 'clip' | 'dino' | 'clip-fp16' | 'dino-fp16'
type Verdict = 'ok' | 'bad' | 'testing'
interface Stored {
  v: number
  models: Partial<Record<GpuModel, Verdict>>
  why?: Partial<Record<GpuModel, string>>
  /** When each verdict was given (ms since 1970). */
  at?: Partial<Record<GpuModel, number>>
  /** When this record began: shows in the error report whether the browser keeps it between visits. */
  since?: number
}

type Store = Pick<Storage, 'getItem' | 'setItem'>

function read(store: Store): Stored {
  try {
    const s = JSON.parse(store.getItem(KEY) ?? 'null') as Stored | null
    if (!s || !s.models || typeof s.models !== 'object') return { v: VERSION, models: {} }
    if (s.v === VERSION) return s
    // Version 3 kept the verdicts per browser version, without a date: they count from now.
    if (s.v === 3) {
      const now = Date.now()
      return { v: VERSION, models: s.models, why: s.why, at: Object.fromEntries(Object.keys(s.models).map((k) => [k, now])) }
    }
  } catch {
    // damaged value: test again
  }
  return { v: VERSION, models: {} }
}

/** The verdict on the model, until it is RETEST_DAYS old. */
function verdict(s: Stored, model: GpuModel, now: number): Verdict | undefined {
  const at = s.at?.[model] ?? 0
  return now - at < RETEST_DAYS * 864e5 ? s.models[model] : undefined
}

/** False once the model failed on the GPU of this device, or the page closed while its test ran (a crash). */
export function gpuAllowed(model: GpuModel, store: Store = localStorage, now = Date.now()): boolean {
  try {
    const v = verdict(read(store), model, now)
    return v !== 'bad' && v !== 'testing'
  } catch {
    return true
  }
}

/** Which model to try on the GPU: the 4-bit one, or the 16-bit one where the 4-bit one failed (or `only16`). */
export function gpuChoice(name: 'clip' | 'dino', only16 = false, store: Store = localStorage, now = Date.now()): GpuModel {
  return !only16 && gpuAllowed(name, store, now) ? name : `${name}-fp16`
}

/** Why the model failed on the GPU of this device, if it did. "testing" left over means the tab closed in the test. */
export function gpuProblem(model: GpuModel, store: Store = localStorage, now = Date.now()): string | undefined {
  try {
    const s = read(store)
    const v = verdict(s, model, now)
    if (v === 'testing') return 'page closed during the test'
    return v === 'bad' ? s.why?.[model] ?? 'unknown' : undefined
  } catch {
    return undefined
  }
}

let gpuName = ''
/** The GPU's maker and family (e.g. "qualcomm adreno-7xx"), for the error report. */
export function setGpuName(name: string) { gpuName = name }

/** For an error report: the app version, the stored verdicts, since when they are kept, the GPU and the browser. */
export function gpuReport(store: Store = localStorage, ua = navigator.userAgent): string {
  try {
    const s = read(store)
    const since = s.since ? new Date(s.since).toISOString().slice(0, 16) : '?'
    return `Albumize ${__BUILD__.slice(0, 7)} · GPU ${JSON.stringify(s.models)} since ${since} · ${gpuName || '?'} · ${ua}`
  } catch {
    return `Albumize ${__BUILD__.slice(0, 7)}`
  }
}

/** Gives a verdict on the model; undefined takes it back (a test that did not get to the GPU). */
export function markGpu(model: GpuModel, verdict: Verdict | undefined, why?: string, store: Store = localStorage, now = Date.now()) {
  try {
    const s = read(store)
    if (verdict) s.models[model] = verdict
    else delete s.models[model]
    s.why = { ...s.why, [model]: why }
    s.at = { ...s.at, [model]: now }
    s.since ??= now
    store.setItem(KEY, JSON.stringify(s))
  } catch {
    // no storage (private mode): the test runs on each visit
  }
}

/**
 * True for an error that says nothing about the GPU: the model file did not download. Such a failure gives no
 * verdict, else a lost connection would keep the GPU off for RETEST_DAYS. On Oli's phone "network error" was stored.
 */
export function notGpu(e: unknown): boolean {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e)
  return /network|fetch|download|offline|abort|integrity|HTTP|status code 4|status code 5|quota/i.test(m) && !/OrtRun|WebGPU|pipeline/i.test(m)
}

/** Two test images, each 256 × 256 px: colour blocks and a grey gradient. */
export function probeImages(): ImageBitmap[] {
  const draw = (paint: (g: OffscreenCanvasRenderingContext2D) => void) => {
    const c = new OffscreenCanvas(256, 256)
    paint(c.getContext('2d')!)
    return c.transferToImageBitmap()
  }
  return [
    draw((g) => {
      const colours = ['#d33', '#3a3', '#33d', '#ee3', '#3dd', '#d3d', '#fff', '#000']
      for (let i = 0; i < 16; i++) { g.fillStyle = colours[i % 8]; g.fillRect((i % 4) * 64, Math.floor(i / 4) * 64, 64, 64) }
    }),
    draw((g) => {
      const grad = g.createLinearGradient(0, 0, 256, 256)
      grad.addColorStop(0, '#000'); grad.addColorStop(1, '#fff')
      g.fillStyle = grad; g.fillRect(0, 0, 256, 256)
    }),
  ]
}

/** The test batch: four of each test image, mixed. */
export const PROBE_ORDER = [0, 1, 0, 1, 0, 1, 0, 1]

const cos = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * b[i]
  return s
}

/**
 * Null when the normalised outputs of the test batch look right: finite, of length 1, the same for the same image
 * wherever it is in the batch, and different for the two images. Otherwise what is wrong, with the measured values.
 * A GPU that returns zeros, NaN, the same vector for every image or data of another batch position fails. Plausible
 * but wrong values are not found.
 */
export function implausible(out: ArrayLike<number>[], order = PROBE_ORDER): string | null {
  if (out.length !== order.length) return `${out.length} results for ${order.length} images`
  for (const v of out) {
    if (!v.length) return 'empty result'
    for (let i = 0; i < v.length; i++) if (!Number.isFinite(v[i])) return `value ${v[i]}`
    const n = cos(v, v)
    if (Math.abs(n - 1) > 0.01) return `length ${n.toFixed(3)}`
  }
  const first = [order.indexOf(0), order.indexOf(1)].map((i) => out[i])
  let same = 1
  for (let i = 0; i < out.length; i++) same = Math.min(same, cos(out[i], first[order[i]]))
  const different = cos(first[0], first[1])
  if (same < 0.99 || different >= 0.98) return `same image ${same.toFixed(3)}, different images ${different.toFixed(3)}`
  return null
}

let pipelineError: string | undefined
let watching = false

/**
 * The last error of the GPU in building a shader pipeline. ONNX Runtime 1.31 hides it: a failed build ends in "No
 * cached or pending pipeline for deferred dispatch". The browser's own message names the real cause.
 */
export function lastPipelineError(): string | undefined {
  if (!watching) {
    watching = true
    const proto = (globalThis as unknown as { GPUDevice?: { prototype: Record<string, unknown> } }).GPUDevice?.prototype
    const original = proto?.createComputePipelineAsync as ((...a: unknown[]) => Promise<unknown>) | undefined
    if (proto && original) {
      proto.createComputePipelineAsync = function (this: unknown, ...args: unknown[]) {
        return original.apply(this, args).catch((e: unknown) => {
          pipelineError = e instanceof Error ? e.message : String(e)
          throw e
        })
      }
    }
  }
  return pipelineError
}
