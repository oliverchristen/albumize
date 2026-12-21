// Some phone GPUs hang on CLIP or DINOv2 in WebGPU, crash the tab, or return wrong values. Before a model uses the
// GPU, a test batch checks that the answers are plausible. The result is kept per device and browser version: a
// device that failed, or whose tab closed during the test, uses WebAssembly from then on without trying again.

const KEY = 'albumize/gpu'
/** Raised when the test changes: each device tests again. */
const VERSION = 3

/** The "-fp16" entries are the second try with models in plain 16 bit, after the 4-bit models failed. */
export type GpuModel = 'clip' | 'dino' | 'clip-fp16' | 'dino-fp16'
type Verdict = 'ok' | 'bad' | 'testing'
interface Stored { ua: string; v: number; models: Partial<Record<GpuModel, Verdict>>; why?: Partial<Record<GpuModel, string>> }

type Store = Pick<Storage, 'getItem' | 'setItem'>

function read(store: Store, ua: string): Stored {
  try {
    const s = JSON.parse(store.getItem(KEY) ?? 'null') as Stored | null
    if (!s || s.v !== VERSION || !s.models || typeof s.models !== 'object') return { ua, v: VERSION, models: {} }
    if (s.ua === ua) return s
    // A browser update can fix (or break) the GPU path: then each model is tested again. Except the 4-bit model
    // where the 16-bit one worked: else each update (every few weeks) costs a visit on the processor, as the 16-bit
    // model is tried only on the visit after the 4-bit one failed (see clip.ts).
    const kept: Stored = { ua, v: VERSION, models: {}, why: {} }
    for (const m of ['clip', 'dino'] as const) {
      if (s.models[m] === 'bad' && s.models[`${m}-fp16`] === 'ok') { kept.models[m] = 'bad'; kept.why![m] = s.why?.[m] }
    }
    return kept
  } catch {
    // damaged value: test again
  }
  return { ua, v: VERSION, models: {} }
}

/** False once the model failed on the GPU of this device, or the page closed while its test ran (a crash). */
export function gpuAllowed(model: GpuModel, store: Store = localStorage, ua = navigator.userAgent): boolean {
  try {
    const v = read(store, ua).models[model]
    return v !== 'bad' && v !== 'testing'
  } catch {
    return true
  }
}

/** Why the model failed on the GPU of this device, if it did. "testing" left over means the tab closed in the test. */
export function gpuProblem(model: GpuModel, store: Store = localStorage, ua = navigator.userAgent): string | undefined {
  try {
    const s = read(store, ua)
    if (s.models[model] === 'testing') return 'page closed during the test'
    return s.models[model] === 'bad' ? s.why?.[model] ?? 'unknown' : undefined
  } catch {
    return undefined
  }
}

/** For an error report: the app version, the stored verdicts and the browser. */
export function gpuReport(store: Store = localStorage, ua = navigator.userAgent): string {
  try {
    const s = read(store, ua)
    return `Albumize ${__BUILD__.slice(0, 7)} · GPU ${JSON.stringify(s.models)} · ${ua}`
  } catch {
    return `Albumize ${__BUILD__.slice(0, 7)}`
  }
}

export function markGpu(model: GpuModel, verdict: Verdict, why?: string, store: Store = localStorage, ua = navigator.userAgent) {
  try {
    const s = read(store, ua)
    s.models[model] = verdict
    s.why = { ...s.why, [model]: why }
    store.setItem(KEY, JSON.stringify(s))
  } catch {
    // no storage (private mode): the test runs on each visit
  }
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
