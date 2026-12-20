import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { isTransformersWeb, patchInferenceQueue, QUEUE_RELEASE_MS } from './inferenceQueue'

const file = join(process.cwd(), 'node_modules/@huggingface/transformers/dist/transformers.web.js')
const source = readFileSync(file, 'utf8')

/** The queue code from the patched file, run on its own. */
function queue() {
  const patched = patchInferenceQueue(source)
  const start = patched.indexOf('var webInferenceChain')
  const end = patched.indexOf('function isONNXTensor')
  const body = patched.slice(start, end)
  // eslint-disable-next-line no-new-func
  return new Function('apis', `${body}; return (session) => runInferenceSession(session, {})`)({ IS_WEB_ENV: true }) as
    (s: { run(): Promise<unknown> }) => Promise<unknown>
}

describe('patchInferenceQueue', () => {
  it('finds the installed Transformers.js file', () => {
    expect(isTransformersWeb(file)).toBe(true)
    expect(isTransformersWeb('/x/transformers.node.mjs')).toBe(false)
  })

  it('keeps running after a failed run', async () => {
    const run = queue()
    await expect(run({ run: () => Promise.reject(new Error('gpu lost')) })).rejects.toThrow('gpu lost')
    await expect(run({ run: () => Promise.resolve('wasm ok') })).resolves.toBe('wasm ok')
  })

  it('runs one at a time', async () => {
    const run = queue()
    const order: string[] = []
    let finish!: () => void
    const a = run({ run: () => new Promise<void>((r) => { finish = () => { order.push('a'); r() } }) })
    const b = run({ run: async () => { order.push('b') } })
    await Promise.resolve()
    expect(order).toEqual([])
    finish()
    await Promise.all([a, b])
    expect(order).toEqual(['a', 'b'])
  })

  it('goes on after a run that hangs', async () => {
    vi.useFakeTimers()
    try {
      const run = queue()
      void run({ run: () => new Promise(() => {}) })
      const next = run({ run: () => Promise.resolve('ok') })
      await vi.advanceTimersByTimeAsync(QUEUE_RELEASE_MS)
      await expect(next).resolves.toBe('ok')
    } finally {
      vi.useRealTimers()
    }
  })

  it('refuses code it does not know', () => {
    expect(() => patchInferenceQueue('var x = 1')).toThrow('Transformers.js changed')
  })
})
