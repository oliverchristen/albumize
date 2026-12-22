// Makes ONNX Runtime take the memory that Albumize made for it (see src/ml/engineMemory.ts) instead of asking for one
// with a maximum of 4 GB, which some phones and tablets cannot give.

/** Part of the engine's address, which browsers keep for ever: raise it with each change of this patch. */
export const ENGINE_PATCH = 'm2'

const MEMORY = 'new WebAssembly.Memory({initial:256,maximum:65536,shared:!0})'

/** Changes the source of the engine's loader script. Throws when the code is not as expected, e.g. after an update. */
export function patchEngineMemory(code: string): string {
  if (code.split(MEMORY).length !== 2) throw new Error(`ONNX Runtime changed: "${MEMORY}" not found once; check src/build/engineMemory.ts`)
  return code.replace(MEMORY, `(globalThis.albumizeEngineMemory??${MEMORY})`)
}
