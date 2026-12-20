// Transformers.js 4.3 puts every model run in the browser into one global queue: `chain = chain.then(run)`.
// One failed run leaves the queue rejected, so every later run fails with the same error, also on another model;
// one run that hangs (seen on some GPUs) holds every later run for ever. Then the switch from WebGPU to WebAssembly
// can never work. This patch makes the queue go on after a failed run, and after a run that takes too long.

/** After this time the next run starts even if the one before has not finished (a WebGPU run that hangs). */
export const QUEUE_RELEASE_MS = 60_000

const INIT = 'webInitChain = webInitChain.then(load)'
const RUN = 'webInferenceChain = webInferenceChain.then(run)'
const DECL = 'var webInferenceChain = Promise.resolve();'

const HELPER = `
function __albumizeQueue(prev, work, releaseMs, setChain) {
  const p = prev.then(work);
  let timer;
  const release = releaseMs ? new Promise((r) => { timer = setTimeout(r, releaseMs) }) : p;
  const done = () => clearTimeout(timer);
  p.then(done, done);
  setChain(Promise.race([p, release]).then(() => {}, () => {}));
  return p;
}`

/** Changes the source of transformers.web.js. Throws when the code is not as expected, e.g. after an update. */
export function patchInferenceQueue(code: string): string {
  for (const s of [INIT, RUN, DECL]) {
    if (code.split(s).length !== 2) throw new Error(`Transformers.js changed: "${s}" not found once; check src/build/inferenceQueue.ts`)
  }
  return code
    .replace(DECL, DECL + HELPER)
    .replace(INIT, '__albumizeQueue(webInitChain, load, 0, (c) => { webInitChain = c })')
    .replace(RUN, `__albumizeQueue(webInferenceChain, run, ${QUEUE_RELEASE_MS}, (c) => { webInferenceChain = c })`)
}

export const isTransformersWeb = (id: string) => /@huggingface[\\/]transformers[\\/]dist[\\/]transformers\.web\.js$/.test(id.split('?')[0])
