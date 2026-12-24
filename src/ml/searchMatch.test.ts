import { describe, expect, it } from 'vitest'
import type { Photo } from '../analysis/types'
import { photoMean } from './content'
import { normalise } from './normalise'
import { matching, searchTexts, searchVector } from './searchMatch'
import { project, readDense } from './textSearch'

describe('searchTexts', () => {
  it('puts the query into a sentence of the page language', () => {
    expect(searchTexts(' chat ', 'fr')).toEqual(['une photo de chat'])
    expect(searchTexts('Kinder', 'de')).toEqual(['ein Foto von Kinder'])
  })
  it('means food with a lone "Essen", not the city', () => {
    expect(searchTexts('Essen', 'de')).toEqual(['ein Foto von Food'])
    expect(searchTexts('Essen im Freien', 'de')[0]).toBe('ein Foto von Essen im Freien')
  })
  it('adds the spelling with ß in German only', () => {
    expect(searchTexts('Fussball', 'de')).toEqual(['ein Foto von Fussball', 'ein Foto von Fußball'])
    expect(searchTexts('glass', 'en')).toHaveLength(1)
  })
})

describe('matching', () => {
  const mean = photoMean()
  const unit = (at: number) => normalise(Float32Array.from(mean, (x, i) => x + (i === at ? 1 : 0)))
  const photo = (id: number, emb?: Float32Array) => ({ id, emb }) as Photo
  it('gives the fitting photos, best first, and leaves out photos without a vector', () => {
    const vector = searchVector([unit(3)])
    const half = normalise(unit(3).map((x, i) => x + unit(7)[i]))
    expect(matching([photo(1), photo(2, half), photo(3, unit(9)), photo(4, unit(3))], vector).map((p) => p.id)).toEqual([4, 2])
  })
})

describe('text model output', () => {
  it('reads the dense layer from a safetensors file', () => {
    const header = new TextEncoder().encode(JSON.stringify({ 'linear.weight': { dtype: 'F32', shape: [1, 2], data_offsets: [0, 8] } }))
    const file = new Uint8Array(8 + header.length + 8)
    new DataView(file.buffer).setBigUint64(0, BigInt(header.length), true)
    file.set(header, 8)
    file.set(new Uint8Array(new Float32Array([1.5, -2]).buffer), 8 + header.length)
    expect([...readDense(file.buffer)]).toEqual([1.5, -2])
  })
  it('takes the mean of the tokens through the dense layer', () => {
    const dense = new Float32Array(512 * 2)
    dense[0] = 1 // value 0 = first number
    dense[3] = 1 // value 1 = second number
    const out = project(new Float32Array([1, 4, 5, 4]), 2, 2, dense)
    expect(out[0]).toBeCloseTo(0.6)
    expect(out[1]).toBeCloseTo(0.8)
  })
})
