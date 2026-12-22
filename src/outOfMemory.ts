/**
 * True when the browser had too little memory for the AI models: "Out of memory" (Safari), "could not allocate memory"
 * (Chrome), "failed to allocate a buffer" and "bad_alloc" (ONNX Runtime).
 */
export const outOfMemory = (error: string | undefined) => /out of memory|allocate memory|failed to allocate|bad_alloc/i.test(error ?? '')
