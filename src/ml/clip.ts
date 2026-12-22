// CLIP ViT-B/32 (OpenAI, MIT) via Transformers.js (Apache-2.0): image embeddings for finding similar photos,
// and the LAION Aesthetics Predictor V1 (LAION-AI, MIT), a linear head on the same embedding, for aesthetics.
// The model (about 90 MB) comes from Hugging Face once, at a fixed commit and checked by SHA-256 (see integrity.ts),
// and stays in the browser's cache. The ONNX Runtime engine comes from this site (see engine.ts).
import { guard, GUARDED_RUNS, pauseGuard } from './crashGuard'
import { setupEngine } from './engine'
import { setGpuName, gpuAllowed, gpuChoice, gpuProblem, implausible, lastPipelineError, markGpu, notGpu, probeImages, PROBE_ORDER, type GpuModel } from './gpuCheck'
import { CLIP_MODEL, CLIP_REVISION, DINO_MODEL, DINO_REVISION, MODEL_SIZES, verifiedFetch } from './integrity'
import laion from './laion_vit_b_32.json'

export { CLIP_MODEL }

/** dino: DINOv2 features (normalised, 384 values), only in the precise mode. */
export interface ClipResult { emb: Float32Array; aes: number; dino?: Float32Array }
/**
 * Where the models run: all on the GPU, CLIP on the GPU and DINOv2 on the CPU, all on the CPU after a failed GPU test,
 * or on the CPU because the browser offers no WebGPU with 16-bit floats.
 */
export type Device = 'gpu' | 'mixed' | 'cpu' | 'nogpu'
/** problem: why CLIP is not on the GPU after a failed test, for the side bar. */
export interface Clip { run(bitmaps: ImageBitmap[]): Promise<ClipResult[]>; device(): Device; problem(): string | undefined }

type GpuNavigator = Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string>; info?: { vendor?: string; architecture?: string } } | null> } }

/**
 * WebGPU with 16-bit floats (most phones and computers since 2024) runs CLIP many times faster than WebAssembly.
 * `only16`: GPUs that break down on the 4-bit models get the 16-bit ones at once.
 */
async function probeGpu(): Promise<{ fast: boolean; only16: boolean }> {
  try {
    const adapter = await (navigator as GpuNavigator).gpu?.requestAdapter()
    setGpuName([adapter?.info?.vendor, adapter?.info?.architecture].filter(Boolean).join(' '))
    // Qualcomm Adreno (Oli's Galaxy S24 Ultra): the 4-bit shader (MatMulNBitsWideTile) loses the GPU. The failure is
    // stored, but where the browser keeps no data between visits (a tab opened from another app), each visit would
    // try again and run on the processor.
    return { fast: !!adapter && adapter.features.has('shader-f16'), only16: /qualcomm/i.test(adapter?.info?.vendor ?? '') }
  } catch {
    return { fast: false, only16: false }
  }
}

/** Bytes loaded and in all; `cpu`: the GPU failed, so the models for the processor come in addition. */
type Progress = (loaded: number, total: number, cpu: boolean) => void

/** CLIP once per page, shared by every accuracy; DINOv2 is added to it when "Precise" needs it. */
interface Models { run(bitmaps: ImageBitmap[], dino: boolean): Promise<ClipResult[]>; addDino(): Promise<void>; device(dino: boolean): Device }
type Disposable = { dispose(): Promise<unknown> }
interface Loading { models: Promise<Models>; listeners: Set<Progress>; last?: [number, number, boolean] }
let loading: Loading | null = null
/** Why the GPU was not used in this visit, with the model that failed: the stored reason may be from an older visit. */
let failedNow: string | undefined
/** DINOv2 asked for by a caller: its file counts in the planned download. */
let dinoWanted = false

/**
 * Loads the models once: a second call, e.g. after the start page preloaded them, gets the same models and the
 * download progress from then on. With `dino`, DINOv2 is loaded as well (also onto models loaded before without it);
 * CLIP is never loaded twice, so switching to "Precise" does not hold two copies in memory.
 */
export function loadClip(onProgress?: Progress, opts: { dino?: boolean } = {}): Promise<Clip> {
  if (!loading) {
    const listeners = new Set<Progress>()
    const e: Loading = { listeners, models: null as never }
    e.models = createModels((l, t, cpu) => { e.last = [l, t, cpu]; for (const f of listeners) f(l, t, cpu) })
    // A failed load may be tried again.
    e.models.catch(() => { if (loading === e) loading = null })
    loading = e
  }
  const { listeners } = loading
  if (onProgress) { listeners.add(onProgress); if (loading.last) onProgress(...loading.last) }
  const dino = !!opts.dino
  if (dino) dinoWanted = true
  const loaded = guard()
  return loading.models
    // Without DINOv2, CLIP still groups similar photos: a failed DINOv2 costs only the finer grouping.
    .then(async (m) => { if (dino) await m.addDino().catch((e) => console.warn('DINOv2 failed to load', e)); return m })
    .then((m) => ({ run: (bitmaps: ImageBitmap[]) => guarded(() => m.run(bitmaps, dino)), device: () => m.device(dino), problem: () => failedNow ?? gpuProblem('clip-fp16') ?? gpuProblem('clip') }))
    // Once loaded, the caller needs no more progress; a kept listener would keep a closed analysis in memory.
    .finally(() => { loaded(); if (onProgress) listeners.delete(onProgress) })
}

let runs = 0
/** The first batches of the visit count for the crash guard. */
async function guarded<T>(run: () => Promise<T>): Promise<T> {
  if (runs++ >= GUARDED_RUNS) return run()
  const done = guard()
  try { return await run() } finally { done() }
}

async function createModels(onProgress: Progress): Promise<Models> {
  const t = await import('@huggingface/transformers')
  t.env.allowLocalModels = false
  t.env.fetch = verifiedFetch()
  await setupEngine(t.env.backends.onnx.wasm as never)
  const files = new Map<string, [number, number]>()
  // The model files planned for this visit, by their size: the total shows them before their download starts, so it
  // does not jump when DINOv2 follows CLIP. It grows only when the GPU fails and the processor's models come too.
  const planned = new Map<string, number>()
  let cpu = false
  let dinoPlanned = false
  const report = () => {
    let l = 0, s = 0
    for (const [a, b] of files.values()) { l += a; s += b }
    for (const [k, b] of planned) if (!files.has(k)) s += b
    onProgress(l, s, cpu)
  }
  const fileOf = (model: 'clip' | 'dino', dtype: Dtype) => {
    const suffix = dtype === 'q8' ? 'quantized' : dtype
    return model === 'clip' ? `${CLIP_MODEL}/onnx/vision_model_${suffix}.onnx` : `${DINO_MODEL}/onnx/model_${suffix}.onnx`
  }
  const plan = (model: 'clip' | 'dino', dtype: Dtype, fallback = false) => {
    if (fallback) cpu = true
    planned.set(fileOf(model, dtype), MODEL_SIZES[model][dtype])
    report()
  }
  const progress = (p: { status: string; name?: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress' && p.file && p.total) {
      files.set(`${p.name}/${p.file}`, [p.loaded ?? 0, p.total])
      report()
    }
  }
  const processor = await t.AutoProcessor.from_pretrained(CLIP_MODEL, { revision: CLIP_REVISION })
  const canvas = new OffscreenCanvas(1, 1)
  const g = canvas.getContext('2d')!
  const image = (bmp: ImageBitmap) => {
    // Shorter side to 256 px; the processor crops the centre to 224 px.
    const s = 256 / Math.min(bmp.width, bmp.height)
    canvas.width = Math.max(1, Math.round(bmp.width * s))
    canvas.height = Math.max(1, Math.round(bmp.height * s))
    g.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    return t.RawImage.fromCanvas(canvas)
  }
  type Dtype = 'q4f16' | 'fp16' | 'q8'
  const load = (device: 'webgpu' | 'wasm', dtype: Dtype = device === 'webgpu' ? 'q4f16' : 'q8') => t.CLIPVisionModelWithProjection.from_pretrained(CLIP_MODEL, {
    revision: CLIP_REVISION, device, dtype, progress_callback: progress as never,
  })
  const embed = async (model: Awaited<ReturnType<typeof load>>, bitmaps: ImageBitmap[]) => {
    const inputs = await processor(bitmaps.map(image))
    const { image_embeds } = await model(inputs)
    const data = image_embeds.data as Float32Array
    const dim = data.length / bitmaps.length
    return bitmaps.map((_, i) => embedAndScore(data.subarray(i * dim, (i + 1) * dim)))
  }

  // DINOv2 tells series and near-duplicates apart far better than CLIP (see docs/models.md); CLIP stays for aesthetics.
  const loadDino = (device: 'webgpu' | 'wasm', dtype: Dtype = device === 'webgpu' ? 'q4f16' : 'q8') => t.AutoModel.from_pretrained(DINO_MODEL, {
    revision: DINO_REVISION, device, dtype, progress_callback: progress as never,
  })
  let dinoProcessor: Awaited<ReturnType<typeof t.AutoProcessor.from_pretrained>> | null = null
  let dino: Awaited<ReturnType<typeof loadDino>> | null = null
  let dinoLoading: Promise<void> | null = null
  const dinoFeatures = async (model: Awaited<ReturnType<typeof loadDino>>, bitmaps: ImageBitmap[]) => {
    const { last_hidden_state: h } = await model(await dinoProcessor!(bitmaps.map(image)))
    const [, tokens, dim] = h.dims as number[]
    const data = h.data as Float32Array
    // The first token (CLS) describes the whole image.
    return bitmaps.map((_, i) => normalise(data.subarray(i * tokens * dim, i * tokens * dim + dim)))
  }
  const both = async (clip: Awaited<ReturnType<typeof load>>, bitmaps: ImageBitmap[], withDino: boolean) => {
    const out = await embed(clip, bitmaps)
    if (withDino && dino) (await dinoFeatures(dino, bitmaps)).forEach((d, i) => { out[i].dino = d })
    return out
  }

  /** Rejects when a step takes too long: some phone GPUs hang instead of failing. */
  const within = <T,>(ms: number, work: Promise<T>) => Promise.race([
    work,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no answer after ${ms / 1000} s`)), ms)),
  ])
  /**
   * Loads a model onto the GPU and runs the test batch (see gpuCheck.ts). Null when the GPU failed on this device
   * before, or fails now. "testing" is kept during the test run (not the download): a tab that crashes in it does not
   * try again.
   */
  const onGpu = async <M extends Disposable,>(name: GpuModel, load: () => Promise<M>, test: (m: M, b: ImageBitmap[]) => Promise<ArrayLike<number>[]>) => {
    if (!gpuAllowed(name)) return null
    lastPipelineError()
    const probes = probeImages()
    let m: M | null = null
    try {
      m = await load()
      markGpu(name, 'testing')
      pauseGuard(true)
      const out = await within(30000, test(m, PROBE_ORDER.map((i) => probes[i])))
      const wrong = implausible(out)
      if (wrong) throw new Error(`implausible values: ${wrong}`)
      markGpu(name, 'ok')
      return m
    } catch (e) {
      console.warn(`${name} on WebGPU failed, using WebAssembly`, e)
      const gpuError = lastPipelineError()
      const why = `${e instanceof Error ? e.message : e}${gpuError ? ` | GPU: ${gpuError}` : ''}`.slice(0, 1000)
      failedNow = `${name}: ${why}`
      // A failed download: no verdict on the GPU, this visit only runs on the processor.
      if (!gpuError && notGpu(e)) { markGpu(name, undefined); m?.dispose().catch(() => {}); return null }
      markGpu(name, 'bad', why)
      // Frees the GPU memory; a model left loaded slows the phone down.
      m?.dispose().catch(() => {})
      return null
    } finally {
      pauseGuard(false)
      for (const b of probes) b.close()
    }
  }

  /**
   * The 4-bit model (small, fastest) first. Where it failed on an earlier visit, the plain 16-bit model (twice the
   * download): on some phones the GPU driver breaks down on the 4-bit shader only. Not in the visit where the 4-bit
   * model just failed: the GPU may be lost until the page loads again.
   */
  let only16 = false
  /** The model in use on the GPU, by its verdict name: a failure during the analysis marks that one. */
  const onGpuAs: Partial<Record<'clip' | 'dino', GpuModel>> = {}
  const gpuModel = async <M extends Disposable,>(name: 'clip' | 'dino', loadAs: (dtype: Dtype) => Promise<M>, test: (m: M, b: ImageBitmap[]) => Promise<ArrayLike<number>[]>) => {
    // When CLIP needed 16 bit, DINOv2 goes there at once: a 4-bit try could break the GPU that CLIP uses.
    const as = gpuChoice(name, only16)
    if (as !== name) only16 = true
    const m = await onGpu(as, () => loadAs(as === name ? 'q4f16' : 'fp16'), test)
    if (m) onGpuAs[name] = as
    return m
  }

  // Phones too: the test catches the GPUs that stall or return wrong values.
  const gpuInfo = await probeGpu()
  const fastGpu = gpuInfo.fast
  only16 = gpuInfo.only16
  {
    const clipAs = gpuChoice('clip', only16)
    const dtypeOf = (as: GpuModel): Dtype => (fastGpu ? (as.endsWith('-fp16') ? 'fp16' : 'q4f16') : 'q8')
    plan('clip', dtypeOf(clipAs))
    if (dinoWanted) { dinoPlanned = true; plan('dino', dtypeOf(gpuChoice('dino', only16 || clipAs === 'clip-fp16'))) }
  }
  const model = fastGpu
    ? await gpuModel('clip', (dtype) => load('webgpu', dtype), async (m, b) => (await embed(m, b)).map((r) => r.emb))
    : null
  if (fastGpu && !model) { plan('clip', 'q8', true); if (dinoWanted) plan('dino', 'q8', true) }
  let ready = model ?? await load('wasm')
  let gpu = !!model
  let dinoGpu = false
  return {
    device(withDino) {
      if (!fastGpu) return 'nogpu'
      if (!gpu) return 'cpu'
      return withDino && dino && !dinoGpu ? 'mixed' : 'gpu'
    },
    addDino() {
      dinoLoading ??= (async () => {
        dinoProcessor ??= await t.AutoProcessor.from_pretrained(DINO_MODEL, { revision: DINO_REVISION })
        if (!dinoPlanned) { dinoPlanned = true; plan('dino', gpu ? (gpuChoice('dino', only16) === 'dino' ? 'q4f16' : 'fp16') : 'q8') }
        if (gpu) dino = await gpuModel('dino', (dtype) => loadDino('webgpu', dtype), dinoFeatures)
        if (gpu && !dino) plan('dino', 'q8', true)
        dinoGpu = !!dino
        dino ??= await loadDino('wasm')
      })()
      // A failed load may be tried again.
      dinoLoading.catch(() => { dinoLoading = null })
      return dinoLoading
    },
    async run(bitmaps, withDino) {
      if (!gpu) return both(ready, bitmaps, withDino)
      try {
        return await within(30000, both(ready, bitmaps, withDino))
      } catch (e) {
        console.warn('CLIP on WebGPU failed, switching to WebAssembly', e)
        gpu = false
        const why = `failed during the analysis: ${e instanceof Error ? e.message : e}`.slice(0, 1000)
        failedNow = `${onGpuAs.clip ?? 'clip'}: ${why}`
        markGpu(onGpuAs.clip ?? 'clip', 'bad', why)
        ;(ready as Disposable).dispose().catch(() => {})
        if (dino && dinoGpu) {
          markGpu(onGpuAs.dino ?? 'dino', 'bad', why)
          ;(dino as Disposable).dispose().catch(() => {})
          dino = await loadDino('wasm')
          dinoGpu = false
        }
        ready = await load('wasm')
        return both(ready, bitmaps, withDino)
      }
    },
  }
}

/** A copy scaled to length 1, so the dot product of two is their cosine similarity. */
export function normalise(raw: ArrayLike<number>): Float32Array {
  const v = Float32Array.from(raw)
  let n = 0
  for (const x of v) n += x * x
  n = Math.sqrt(n) || 1
  for (let i = 0; i < v.length; i++) v[i] /= n
  return v
}

/** Normalises the CLIP embedding and applies the LAION aesthetic head (as in the reference implementation). */
export function embedAndScore(raw: ArrayLike<number>): ClipResult {
  const emb = Float32Array.from(raw)
  let n = 0
  for (const v of emb) n += v * v
  n = Math.sqrt(n) || 1
  let aes = laion.b
  for (let i = 0; i < emb.length; i++) { emb[i] /= n; aes += laion.w[i] * emb[i] }
  return { emb, aes }
}
