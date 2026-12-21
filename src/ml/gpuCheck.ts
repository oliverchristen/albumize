// Some phone GPUs hang on CLIP or DINOv2 in WebGPU, crash the tab, or return wrong values. Before a model uses the
// GPU, a test batch checks that the answers are plausible. The result is kept per device and browser version: a
// device that failed, or whose tab closed during the test, uses WebAssembly from then on without trying again.

const KEY = 'albumize/gpu'

export type GpuModel = 'clip' | 'dino'
type Verdict = 'ok' | 'bad' | 'testing'
interface Stored { ua: string; models: Partial<Record<GpuModel, Verdict>> }

type Store = Pick<Storage, 'getItem' | 'setItem'>

function read(store: Store, ua: string): Stored {
  try {
    const s = JSON.parse(store.getItem(KEY) ?? 'null') as Stored | null
    // A browser update can fix (or break) the GPU path: then each model is tested again.
    if (s && s.ua === ua && s.models && typeof s.models === 'object') return s
  } catch {
    // damaged value: test again
  }
  return { ua, models: {} }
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

export function markGpu(model: GpuModel, verdict: Verdict, store: Store = localStorage, ua = navigator.userAgent) {
  try {
    const s = read(store, ua)
    s.models[model] = verdict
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
 * True when the normalised outputs of the test batch look right: finite, of length 1, the same for the same image
 * wherever it is in the batch, and different for the two images. A GPU that returns zeros, NaN, the same vector for
 * every image or data of another batch position fails. Plausible but wrong values are not found.
 */
export function plausible(out: ArrayLike<number>[], order = PROBE_ORDER): boolean {
  if (out.length !== order.length) return false
  for (const v of out) {
    if (!v.length) return false
    for (let i = 0; i < v.length; i++) if (!Number.isFinite(v[i])) return false
    if (Math.abs(cos(v, v) - 1) > 0.01) return false
  }
  const first = [order.indexOf(0), order.indexOf(1)].map((i) => out[i])
  for (let i = 0; i < out.length; i++) if (cos(out[i], first[order[i]]) < 0.99) return false
  return cos(first[0], first[1]) < 0.98
}
