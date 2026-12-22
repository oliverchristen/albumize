import { expect, it } from 'vitest'
import { outOfMemory } from './outOfMemory'

it('knows the memory errors of Safari, Chrome and ONNX Runtime', () => {
  expect(outOfMemory('Error: no available backend found. ERR: [wasm] RangeError: Out of memory')).toBe(true)
  expect(outOfMemory('RangeError: WebAssembly.Memory(): could not allocate memory')).toBe(true)
  expect(outOfMemory("Error: Can't create a session. failed to allocate a buffer of size 89117001.")).toBe(true)
  expect(outOfMemory('TypeError: Failed to fetch')).toBe(false)
  expect(outOfMemory(undefined)).toBe(false)
})
