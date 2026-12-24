// Supply chain: every file of the AI model is checked against a SHA-256 sum fixed here before the browser uses it.
// A changed file on Hugging Face or its CDN makes loading fail instead of running unknown data.

export const CLIP_MODEL = 'Xenova/clip-vit-base-patch32'
/** Fixed Git commit of the model on Hugging Face (instead of "main", which can change). */
export const CLIP_REVISION = '6b7c523703ae26e39be4b03774966f8571c7f523'

/** SHA-256 of the files at CLIP_REVISION (Hugging Face API: lfs.oid; small files hashed once by hand). */
export const CLIP_FILES: Record<string, string> = {
  'config.json': '493ef57ff783e42d1530c91b53469b7fdf8db8a9c1408e86998fcb7899a4f495',
  'preprocessor_config.json': '6f638fb9401a6d6296feff533ee7efe657b787c49f954f82f5906b36ef2a1b1f',
  'tokenizer.json': 'f7f3b7af117d467b58374797691a6438d3e6b9e9cef800dfd5dced7f697a90cd',
  'tokenizer_config.json': '60ba2912bc6344c94bc16bbdec27fa1209409167b6f2fdf3cfe9e65462ea3967',
  'special_tokens_map.json': 'c4864a9376a8401918425bed71fc14fc0e81f9b59ec45c1cf96cccb2df508eac',
  'vocab.json': '5047b556ce86ccaf6aa22b3ffccfc52d391ea4accdab9c2f2407da5b742d4363',
  'merges.txt': '9fd691f7c8039210e0fced15865466c65820d09b63988b0174bfe25de299051a',
  'onnx/vision_model_quantized.onnx': '583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299',
  'onnx/vision_model_q4f16.onnx': 'd238c4e0afe798c47c5991a046b923c5bcbeed19c2d75d7c0db845ba73bb7b87',
  'onnx/vision_model_fp16.onnx': '35c4e0fb0aeee527dcde1693520b214a34424a786babd530f35366bad5844efd',
}

/** DINOv2 small (Meta, Apache-2.0): image features that tell series and near-duplicates apart from other photos. */
export const DINO_MODEL = 'onnx-community/dinov2-small'
export const DINO_REVISION = '8b1f705a3a7f6f062f6bdd21986c1583d3ef105d'
export const DINO_FILES: Record<string, string> = {
  'config.json': '50965b6c1dc4a9e38af8b5e8736cf059e56aa60d9047c2aef05f7e134371d02a',
  'preprocessor_config.json': '14e780d86fa1861f8751f868d7f45425b5feb55c38ca26f152ca5097ab30f828',
  'onnx/model_quantized.onnx': 'c179f8f7f592449c4c1bca4cd124a7538021428c5ffb89afde9503935b197efb',
  'onnx/model_q4f16.onnx': '0fa238b4b3474c7bd834987a6078339569d4f709065beaf8fb1a56c0ad4e167c',
  'onnx/model_fp16.onnx': '16845e153bbaf3fd1ef8a2154c454940f901f6fe8a80dd4c6c319eaecdb4d2ee',
}

/** CLIP's text side for many languages (sentence-transformers, Apache-2.0), only for the search by text (see textSearch.ts). */
export const TEXT_MODEL = 'sentence-transformers/clip-ViT-B-32-multilingual-v1'
export const TEXT_REVISION = '58edf8cada9e398793dca955574a48cbb7f18be2'
/** The 8-bit model, without folder and ending. */
export const TEXT_ONNX = 'model_quint8_avx2'
export const TEXT_FILES: Record<string, string> = {
  'config.json': 'edc12f518bfc445dedfe8a7c58374ea659525e0b6e67814686bd6cd57f90f8b3',
  'tokenizer.json': '5b4e1a8171c81dfd666ae40265b9530c6e0b3d53923fe8ac493dcc84229adf81',
  'tokenizer_config.json': '8f66d0ad85be46afc77e0bbf48312cff326ddb9e7290926df96a8228d69a814e',
  '2_Dense/model.safetensors': 'd12568dc7300970a4d3dbb49068ad16cd89b99840b74b026f8e48071e9414f74',
  'onnx/model_quint8_avx2.onnx': 'fbc8fbeaa5237d96bd1bf430057c70d34de8334a463e933a5faa305f6caeed9c',
}
/** Bytes of each file, for the progress of the download. */
export const TEXT_SIZES: Record<string, number> = {
  'config.json': 572,
  'tokenizer.json': 1_961_847,
  'tokenizer_config.json': 371,
  '2_Dense/model.safetensors': 1_572_984,
  'onnx/model_quint8_avx2.onnx': 135_377_779,
}

/** Bytes of each model file (Hugging Face API), so the download shows its whole size from the start. */
export const MODEL_SIZES: Record<'clip' | 'dino', Record<'q8' | 'q4f16' | 'fp16', number>> = {
  clip: { q8: 89_117_001, q4f16: 53_267_374, fp16: 176_080_659 },
  dino: { q8: 24_446_700, q4f16: 13_908_222, fp16: 44_420_939 },
}

/** Every model Albumize may load, at its fixed commit, with the SHA-256 of each file. */
const MODELS: Record<string, { revision: string; files: Record<string, string> }> = {
  [CLIP_MODEL]: { revision: CLIP_REVISION, files: CLIP_FILES },
  [DINO_MODEL]: { revision: DINO_REVISION, files: DINO_FILES },
  [TEXT_MODEL]: { revision: TEXT_REVISION, files: TEXT_FILES },
}

export class IntegrityError extends Error {}

export async function sha256(data: BufferSource): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Model and file of a model URL, or null if it is not a listed model at its fixed commit. */
export function modelFile(url: string): { model: string; file: string } | null {
  const m = /^https:\/\/huggingface\.co\/([^/]+\/[^/]+)\/resolve\/([^/]+)\/([^?]+)/.exec(url)
  if (!m || MODELS[m[1]]?.revision !== m[2]) return null
  return { model: m[1], file: decodeURIComponent(m[3]) }
}

/**
 * fetch() for Transformers.js. Requests to Hugging Face get only the files listed above, at the fixed commit; their
 * body fails at the end if the SHA-256 sum differs. Unknown files answer 404, as Hugging Face does for missing files.
 * The body still streams, so the download progress keeps working.
 */
export function verifiedFetch(base: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.startsWith('https://huggingface.co/')) return base(input, init)
    const found = modelFile(url)
    const want = found ? MODELS[found.model].files[found.file] : undefined
    const file = found?.file
    if (!want) return new Response(null, { status: 404, statusText: 'Not in the list of verified files' })
    // A one-byte range request only asks whether the file exists; its bytes are not used.
    if (new Headers(init?.headers).has('Range')) return base(input, init)
    const res = await base(input, init)
    if (!res.ok || !res.body) return res
    // One buffer of the expected size: chunks joined at the end would need the size of the file twice. It only grows
    // when the length is unknown or is that of the compressed file.
    let all = new Uint8Array(Number(res.headers.get('Content-Length')) || 0)
    let size = 0
    const check = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, c) {
        if (size + chunk.length > all.length) {
          const larger = new Uint8Array(Math.max(size + chunk.length, all.length * 2))
          larger.set(all.subarray(0, size))
          all = larger
        }
        all.set(chunk, size)
        size += chunk.length
        c.enqueue(chunk)
      },
      async flush(c) {
        const sum = await sha256(all.subarray(0, size))
        all = new Uint8Array(0)
        if (sum !== want) c.error(new IntegrityError(`${file}: SHA-256 does not match, file rejected`))
      },
    })
    return new Response(res.body.pipeThrough(check), { status: res.status, statusText: res.statusText, headers: res.headers })
  }
}
