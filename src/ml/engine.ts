import { engineMemory } from './engineMemory'
import { IntegrityError, sha256 } from './integrity'

/**
 * Sets up ONNX Runtime's engine from this site: the parts are joined and checked against the SHA-256 sum taken at build
 * time. Older Safari without WebGPU gets the plain engine, as Transformers.js would choose.
 */
export async function setupEngine(wasm: { wasmPaths?: unknown; wasmBinary?: ArrayBuffer }): Promise<void> {
  // First of all, and once per page: every download after it takes up address space.
  const page = globalThis as { albumizeEngineMemory?: WebAssembly.Memory }
  page.albumizeEngineMemory ??= engineMemory()
  const ua = navigator.userAgent
  const oldSafari = !('gpu' in navigator) && /Version\/(1\d|2[0-5])\.[\d.]* (Mobile\/\S+ )?Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua)
  const variant = oldSafari ? '' : '.asyncify'
  const { version, variants } = __ORT_ENGINE__
  const { parts, sha256: want } = variants[variant]
  const base = new URL(`ort/${version}/ort-wasm-simd-threaded${variant}`, document.baseURI).href
  const chunks = await Promise.all(Array.from({ length: parts }, async (_, i) => {
    const res = await fetch(`${base}.wasm.${i}`)
    if (!res.ok) throw new Error(`Engine part ${i}: HTTP ${res.status}`)
    return new Uint8Array(await res.arrayBuffer())
  }))
  const binary = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of chunks) { binary.set(c, at); at += c.length }
  if (await sha256(binary) !== want) throw new IntegrityError('AI engine: SHA-256 does not match')
  wasm.wasmBinary = binary.buffer
  // Only the loader script here; without a "wasm" entry Transformers.js does not fetch the engine again.
  wasm.wasmPaths = { mjs: `${base}.mjs` }
}
