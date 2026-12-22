import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { patchEngineMemory } from './engineMemory'

it.each(['', '.asyncify'])('finds the memory in the installed engine "%s"', (variant) => {
  const source = readFileSync(join(process.cwd(), `node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded${variant}.mjs`), 'utf8')
  expect(patchEngineMemory(source)).toContain('=(globalThis.albumizeEngineMemory??new WebAssembly.Memory(')
})

it('refuses code it does not know', () => {
  expect(() => patchEngineMemory('var x = 1')).toThrow('ONNX Runtime changed')
})
