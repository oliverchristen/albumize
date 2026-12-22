// ONNX Runtime creates its shared memory with a maximum of 4 GB. The browser reserves the maximum as address space at
// once. Safari on iPhone and iPad often has no free block of that size: "RangeError: Out of memory", and no AI model
// runs. This patch tries smaller maximums then. WebAssembly accepts a maximum below the one the engine declares, and the
// engine handles a memory that cannot grow further.

/** Maximum sizes to try, in pages of 64 KB: 4 GB (as before), 2 GB, 1 GB, 512 MB. */
export const MAX_PAGES = [65536, 32768, 16384, 8192]

/** Part of the engine's address, which browsers keep for ever: raise it with each change of this patch. */
export const ENGINE_PATCH = 'm1'

const MEMORY = 'new WebAssembly.Memory({initial:256,maximum:65536,shared:!0})'

/** Changes the source of the engine's loader script. Throws when the code is not as expected, e.g. after an update. */
export function patchEngineMemory(code: string): string {
  if (code.split(MEMORY).length !== 2) throw new Error(`ONNX Runtime changed: "${MEMORY}" not found once; check src/build/engineMemory.ts`)
  return code.replace(MEMORY, `((sizes)=>{for(let i=0;;i++)try{return new WebAssembly.Memory({initial:256,maximum:sizes[i],shared:!0})}catch(e){if(!(e instanceof RangeError)||i===sizes.length-1)throw e}})(${JSON.stringify(MAX_PAGES)})`)
}
