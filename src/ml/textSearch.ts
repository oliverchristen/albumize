// Search by text: a multilingual text model (sentence-transformers, Apache-2.0) trained to give a text the same vector
// that CLIP gives a matching image. The photos have their CLIP vectors from the analysis, so only the text runs here.
// The model (about 139 MB) comes from Hugging Face on the first search, at a fixed commit and checked by SHA-256.
import { TEXT_FILES, TEXT_MODEL, TEXT_ONNX, TEXT_REVISION, TEXT_SIZES, verifiedFetch } from './integrity'
import { normalise } from './normalise'
import { stopDownloadsWith, transformers } from './transformers'

const BASE = `https://huggingface.co/${TEXT_MODEL}/resolve/${TEXT_REVISION}/`
const DENSE = '2_Dense/model.safetensors'
/** Values in a CLIP vector. */
const CLIP_DIM = 512
/** The cache of Transformers.js, so all models lie in one place. */
const CACHE = 'transformers-cache'

/** Bytes of all files of the text model. */
export const TEXT_BYTES = Object.values(TEXT_SIZES).reduce((a, b) => a + b, 0)

export type Encode = (text: string) => Promise<Float32Array>
let model: Promise<Encode> | undefined

/** True when a search needs no download: the model is loaded, or all its files are in the browser's cache. */
export async function textModelStored(): Promise<boolean> {
  if (model) return true
  try {
    const cache = await caches.open(CACHE)
    const hits = await Promise.all(Object.keys(TEXT_FILES).map((f) => cache.match(BASE + f)))
    return hits.every(Boolean)
  } catch {
    return false
  }
}

/** Loads the text model once. `signal` stops the download; files loaded in full stay for the next try. */
export function loadTextModel(signal: AbortSignal, onProgress?: (loaded: number) => void): Promise<Encode> {
  if (model) return model
  const loading = create(signal, onProgress)
  model = loading
  const forget = () => { if (model === loading) model = undefined }
  // At once when stopped: a search right after must not wait for a model that will not come.
  signal.addEventListener('abort', forget)
  loading.then(() => signal.removeEventListener('abort', forget), forget)
  return loading
}

async function create(signal: AbortSignal, onProgress?: (loaded: number) => void): Promise<Encode> {
  const loaded = new Map<string, number>()
  const report = (file: string, bytes: number) => {
    // Unknown files and sizes of compressed answers must not push the sum over the total.
    loaded.set(file, Math.min(bytes, TEXT_SIZES[file] ?? 0))
    onProgress?.([...loaded.values()].reduce((a, b) => a + b, 0))
  }
  const t = await transformers()
  signal.throwIfAborted()
  stopDownloadsWith(BASE, signal)
  const options = {
    revision: TEXT_REVISION,
    progress_callback: ((p: { status: string; file?: string; loaded?: number }) => {
      if (p.status === 'progress' && p.file) report(p.file, p.loaded ?? 0)
    }) as never,
  }
  const read = async (name: string) => {
    const data = await modelFile(name, signal)
    report(name, Infinity)
    return data
  }
  const json = async (name: string) => JSON.parse(new TextDecoder().decode(await read(name))) as object
  const dense = readDense(await read(DENSE))
  // Not with AutoTokenizer: it looks for the files on the branch "main" first, which is no fixed commit and needs internet.
  const tokenizer = new t.PreTrainedTokenizer(await json('tokenizer.json'), await json('tokenizer_config.json'))
  signal.throwIfAborted()
  // The file is 8-bit already; "fp32" only stops Transformers.js from adding a suffix to its name.
  const net = await t.AutoModel.from_pretrained(TEXT_MODEL, { ...options, device: 'wasm', dtype: 'fp32', model_file_name: TEXT_ONNX })
  if (signal.aborted) { void net.dispose(); signal.throwIfAborted() }
  return async (text) => {
    const { last_hidden_state: h } = await net(tokenizer(text, { truncation: true }))
    const [, tokens, dim] = h.dims as number[]
    return project(h.data as Float32Array, tokens, dim, dense)
  }
}

/** One file of the model, from the cache or downloaded and checked. */
async function modelFile(name: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const url = BASE + name
  const cache = await caches.open(CACHE).catch(() => undefined)
  const hit = await cache?.match(url)
  if (hit) return hit.arrayBuffer()
  const res = await verifiedFetch()(url, { signal })
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
  const data = await res.arrayBuffer()
  await cache?.put(url, new Response(data.slice(0))).catch(() => {})
  return data
}

/** The only matrix of a safetensors file: 8 bytes with the length of the JSON header, the header, the values. */
export function readDense(file: ArrayBuffer): Float32Array {
  const length = Number(new DataView(file).getBigUint64(0, true))
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, length))) as Record<string, { dtype: string; data_offsets: [number, number] }>
  const { dtype, data_offsets: [from, to] } = header['linear.weight']
  if (dtype !== 'F32') throw new Error(`Dense layer: ${dtype}`)
  return new Float32Array(file.slice(8 + length + from, 8 + length + to))
}

/** Mean of the token vectors, then the linear layer into CLIP's space, at length 1. */
export function project(hidden: Float32Array, tokens: number, dim: number, dense: Float32Array): Float32Array {
  const mean = new Float32Array(dim)
  for (let i = 0; i < tokens; i++) for (let j = 0; j < dim; j++) mean[j] += hidden[i * dim + j] / tokens
  return normalise(Float32Array.from({ length: CLIP_DIM }, (_, k) => {
    let s = 0
    for (let j = 0; j < dim; j++) s += dense[k * dim + j] * mean[j]
    return s
  }))
}
