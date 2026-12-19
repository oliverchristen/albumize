// CLIP ViT-B/32 (OpenAI, MIT) via Transformers.js (Apache-2.0): image embeddings for finding similar photos,
// and the LAION Aesthetics Predictor V1 (LAION-AI, MIT), a linear head on the same embedding, for aesthetics.
// The model (about 90 MB) comes from Hugging Face once, at a fixed commit and checked by SHA-256 (see integrity.ts),
// and stays in the browser's cache. The ONNX Runtime engine comes from this site (see engine.ts).
import { setupEngine } from './engine'
import { CLIP_MODEL, CLIP_REVISION, DINO_MODEL, DINO_REVISION, verifiedFetch } from './integrity'
import laion from './laion_vit_b_32.json'

export { CLIP_MODEL }

/** dino: DINOv2 features (normalised, 384 values), only in the precise mode. */
export interface ClipResult { emb: Float32Array; aes: number; dino?: Float32Array }
export interface Clip { run(bitmaps: ImageBitmap[]): Promise<ClipResult[]> }

type GpuNavigator = Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }

/** WebGPU with 16-bit floats (most phones and computers since 2024) runs CLIP many times faster than WebAssembly. */
async function hasFastGpu(): Promise<boolean> {
  try {
    const adapter = await (navigator as GpuNavigator).gpu?.requestAdapter()
    return !!adapter && adapter.features.has('shader-f16')
  } catch {
    return false
  }
}

type Progress = (loaded: number, total: number) => void
const loading = new Map<boolean, { clip: Promise<Clip>; listeners: Set<Progress>; last?: [number, number] }>()

/**
 * Loads the models once per variant (with or without DINOv2): a second call, e.g. after the start page preloaded them,
 * gets the same models and the download progress from then on.
 */
export function loadClip(onProgress?: Progress, opts: { dino?: boolean } = {}): Promise<Clip> {
  const key = !!opts.dino
  let entry = loading.get(key)
  if (!entry) {
    const listeners = new Set<Progress>()
    const e: { clip: Promise<Clip>; listeners: Set<Progress>; last?: [number, number] } = { listeners, clip: null as never }
    e.clip = createClip((l, t) => { e.last = [l, t]; for (const f of listeners) f(l, t) }, opts)
    // A failed load may be tried again.
    e.clip.catch(() => { if (loading.get(key) === e) loading.delete(key) })
    loading.set(key, e)
    entry = e
  }
  if (onProgress) { entry.listeners.add(onProgress); if (entry.last) onProgress(...entry.last) }
  return entry.clip
}

async function createClip(onProgress: Progress, opts: { dino?: boolean }): Promise<Clip> {
  const t = await import('@huggingface/transformers')
  t.env.allowLocalModels = false
  t.env.fetch = verifiedFetch()
  await setupEngine(t.env.backends.onnx.wasm as never)
  const files = new Map<string, [number, number]>()
  const progress = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress' && p.file && p.total) {
      files.set(p.file, [p.loaded ?? 0, p.total])
      let l = 0, s = 0
      for (const [a, b] of files.values()) { l += a; s += b }
      onProgress?.(l, s)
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
  const load = (device: 'webgpu' | 'wasm') => t.CLIPVisionModelWithProjection.from_pretrained(CLIP_MODEL, {
    revision: CLIP_REVISION, device, dtype: device === 'webgpu' ? 'q4f16' : 'q8', progress_callback: progress as never,
  })
  const embed = async (model: Awaited<ReturnType<typeof load>>, bitmaps: ImageBitmap[]) => {
    const inputs = await processor(bitmaps.map(image))
    const { image_embeds } = await model(inputs)
    const data = image_embeds.data as Float32Array
    const dim = data.length / bitmaps.length
    return bitmaps.map((_, i) => embedAndScore(data.subarray(i * dim, (i + 1) * dim)))
  }

  // DINOv2 tells series and near-duplicates apart far better than CLIP (see docs/models.md); CLIP stays for aesthetics.
  const dinoProcessor = opts.dino ? await t.AutoProcessor.from_pretrained(DINO_MODEL, { revision: DINO_REVISION }) : null
  const loadDino = (device: 'webgpu' | 'wasm') => t.AutoModel.from_pretrained(DINO_MODEL, {
    revision: DINO_REVISION, device, dtype: device === 'webgpu' ? 'q4f16' : 'q8', progress_callback: progress as never,
  })
  const dinoFeatures = async (model: Awaited<ReturnType<typeof loadDino>>, bitmaps: ImageBitmap[]) => {
    const { last_hidden_state: h } = await model(await dinoProcessor!(bitmaps.map(image)))
    const [, tokens, dim] = h.dims as number[]
    const data = h.data as Float32Array
    // The first token (CLS) describes the whole image.
    return bitmaps.map((_, i) => normalise(data.subarray(i * tokens * dim, i * tokens * dim + dim)))
  }
  let dino: Awaited<ReturnType<typeof loadDino>> | null = null
  const both = async (clip: Awaited<ReturnType<typeof load>>, bitmaps: ImageBitmap[]) => {
    const out = await embed(clip, bitmaps)
    if (dino) (await dinoFeatures(dino, bitmaps)).forEach((d, i) => { out[i].dino = d })
    return out
  }

  /** Rejects when a step takes too long: some phone GPUs hang instead of failing. */
  const within = <T,>(ms: number, work: Promise<T>) => Promise.race([
    work,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`no answer after ${ms / 1000} s`)), ms)),
  ])

  let model = null
  // Phones use WebAssembly: on several Android GPUs, CLIP on WebGPU stalls or returns wrong values.
  if (!matchMedia('(pointer: coarse)').matches && await hasFastGpu()) {
    try {
      model = await load('webgpu')
      if (opts.dino) dino = await loadDino('webgpu')
      // A first run proves the GPU path works on this device, with a full batch.
      const probe = new OffscreenCanvas(32, 32)
      probe.getContext('2d')!.fillRect(0, 0, 16, 16)
      const bmp = probe.transferToImageBitmap()
      await within(30000, both(model, Array(8).fill(bmp)))
      bmp.close()
    } catch (e) {
      console.warn('CLIP on WebGPU failed, using WebAssembly', e)
      model = null
      dino = null
    }
  }
  let ready = model ?? await load('wasm')
  if (opts.dino && !dino) dino = await loadDino('wasm')
  let onGpu = !!model
  return {
    async run(bitmaps) {
      if (!onGpu) return both(ready, bitmaps)
      try {
        return await within(30000, both(ready, bitmaps))
      } catch (e) {
        console.warn('CLIP on WebGPU failed, switching to WebAssembly', e)
        onGpu = false
        ready = await load('wasm')
        if (opts.dino) dino = await loadDino('wasm')
        return both(ready, bitmaps)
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
