import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MAX_PAGES, patchEngineMemory } from './engineMemory'

const source = (variant: string) => readFileSync(join(process.cwd(), `node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded${variant}.mjs`), 'utf8')

/** Runs the patched memory code in a browser that can reserve `limit` pages at most. */
function create(code: string, limit: number, error: new (m: string) => Error = RangeError) {
  const tried: number[] = []
  class Memory {
    maximum: number
    constructor(o: { maximum: number }) {
      tried.push(o.maximum)
      if (o.maximum > limit) throw new error('Out of memory')
      this.maximum = o.maximum
    }
  }
  const start = code.indexOf('((sizes)=>')
  const end = code.indexOf(JSON.stringify(MAX_PAGES) + ')', start) + JSON.stringify(MAX_PAGES).length + 1
  // eslint-disable-next-line no-new-func
  const run = () => new Function('WebAssembly', `return ${code.slice(start, end)}`)({ Memory }) as Memory
  return { run, tried }
}

describe.each(['', '.asyncify'])('patchEngineMemory, engine "%s"', (variant) => {
  const code = patchEngineMemory(source(variant))

  it('keeps 4 GB where the browser allows it', () => {
    const { run, tried } = create(code, 65536)
    expect(run().maximum).toBe(65536)
    expect(tried).toEqual([65536])
  })

  it('takes a smaller maximum when the browser has no space for 4 GB', () => {
    expect(create(code, 20000).run().maximum).toBe(16384)
  })

  it('passes the error on when nothing fits, and any other error at once', () => {
    const none = create(code, 100)
    expect(none.run).toThrow('Out of memory')
    expect(none.tried).toEqual(MAX_PAGES)
    const other = create(code, 100, TypeError)
    expect(other.run).toThrow(TypeError)
    expect(other.tried).toEqual([65536])
  })
})

it('refuses code it does not know', () => {
  expect(() => patchEngineMemory('var x = 1')).toThrow('ONNX Runtime changed')
})
