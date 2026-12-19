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
}

export class IntegrityError extends Error {}

export async function sha256(data: BufferSource): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const PREFIX = `https://huggingface.co/${CLIP_MODEL}/resolve/`

/** The file name in a model URL, or null if the URL is not a file of CLIP_MODEL at CLIP_REVISION. */
export function modelFile(url: string): string | null {
  if (!url.startsWith(PREFIX)) return null
  const [rev, ...rest] = url.slice(PREFIX.length).split('?')[0].split('/')
  return rev === CLIP_REVISION ? decodeURIComponent(rest.join('/')) : null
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
    const file = modelFile(url)
    const want = file === null ? undefined : CLIP_FILES[file]
    if (!want) return new Response(null, { status: 404, statusText: 'Not in the list of verified files' })
    // A one-byte range request only asks whether the file exists; its bytes are not used.
    if (new Headers(init?.headers).has('Range')) return base(input, init)
    const res = await base(input, init)
    if (!res.ok || !res.body) return res
    const chunks: Uint8Array[] = []
    const check = new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, c) { chunks.push(chunk); c.enqueue(chunk) },
      async flush(c) {
        const all = new Uint8Array(chunks.reduce((n, x) => n + x.length, 0))
        let at = 0
        for (const x of chunks) { all.set(x, at); at += x.length }
        if (await sha256(all) !== want) c.error(new IntegrityError(`${file}: SHA-256 does not match, file rejected`))
      },
    })
    return new Response(res.body.pipeThrough(check), { status: res.status, statusText: res.statusText, headers: res.headers })
  }
}
