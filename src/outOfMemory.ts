/** True when the browser had too little memory for the AI models: "Out of memory" (Safari), "could not allocate memory" (Chrome). */
export const outOfMemory = (error: string | undefined) => /out of memory|allocate memory/i.test(error ?? '')
