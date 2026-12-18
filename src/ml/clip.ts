// CLIP ViT-B/32 (OpenAI, MIT) via Transformers.js (Apache-2.0): image embeddings for finding similar photos,
// and the LAION Aesthetics Predictor V1 (LAION-AI, MIT), a linear head on the same embedding, for aesthetics.
// The model (about 90 MB) comes from Hugging Face once and stays in the browser's cache. The ONNX Runtime engine
// (27 MB) loads from jsDelivr, because Cloudflare Pages serves no file over 25 MB.
import laion from './laion_vit_b_32.json'

export const CLIP_MODEL = 'Xenova/clip-vit-base-patch32'

export interface ClipResult { emb: Float32Array; aes: number }
export interface Clip { run(bmp: ImageBitmap): Promise<ClipResult> }

export async function loadClip(onProgress?: (loaded: number, total: number) => void): Promise<Clip> {
  const t = await import('@huggingface/transformers')
  t.env.allowLocalModels = false
  const files = new Map<string, [number, number]>()
  const progress = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status === 'progress' && p.file && p.total) {
      files.set(p.file, [p.loaded ?? 0, p.total])
      let l = 0, s = 0
      for (const [a, b] of files.values()) { l += a; s += b }
      onProgress?.(l, s)
    }
  }
  const [processor, model] = await Promise.all([
    t.AutoProcessor.from_pretrained(CLIP_MODEL),
    t.CLIPVisionModelWithProjection.from_pretrained(CLIP_MODEL, { dtype: 'q8', device: 'wasm', progress_callback: progress as never }),
  ])
  const canvas = new OffscreenCanvas(1, 1)
  const g = canvas.getContext('2d')!
  return {
    async run(bmp) {
      // Shorter side to 256 px; the processor crops the centre to 224 px.
      const s = 256 / Math.min(bmp.width, bmp.height)
      canvas.width = Math.max(1, Math.round(bmp.width * s))
      canvas.height = Math.max(1, Math.round(bmp.height * s))
      g.drawImage(bmp, 0, 0, canvas.width, canvas.height)
      const inputs = await processor(t.RawImage.fromCanvas(canvas))
      const { image_embeds } = await model(inputs)
      return embedAndScore(image_embeds.data as Float32Array)
    },
  }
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
