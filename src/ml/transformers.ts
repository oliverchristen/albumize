import { setupEngine } from './engine'
import { verifiedFetch } from './integrity'

type Transformers = typeof import('@huggingface/transformers')
let ready: Promise<Transformers> | undefined
/** Stops the downloads of the model with this address prefix (see textSearch.ts). */
let stoppable: { prefix: string; signal: AbortSignal } | undefined
export function stopDownloadsWith(prefix: string, signal: AbortSignal) { stoppable = { prefix, signal } }

/** Transformers.js with verified downloads and the engine from this site, set up once for all models. */
export function transformers(): Promise<Transformers> {
  ready ??= (async () => {
    const t = await import('@huggingface/transformers')
    t.env.allowLocalModels = false
    t.env.fetch = verifiedFetch((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      return fetch(input, stoppable && url.startsWith(stoppable.prefix) ? { ...init, signal: stoppable.signal } : init)
    })
    await setupEngine(t.env.backends.onnx.wasm as never)
    return t
  })()
  // A failed set-up may be tried again.
  ready.catch(() => { ready = undefined })
  return ready
}
