import { describe, expect, it } from 'vitest'
import { contentKind, contentScore } from './content'
import data from './content.json'

const vec = (q: string, scale: number) => {
  const v = Float32Array.from(new Int8Array(Uint8Array.from(atob(q), (c) => c.charCodeAt(0)).buffer), (x) => x * scale)
  const n = Math.hypot(...v)
  return v.map((x) => x / n)
}
const prompt = (text: string) => { const p = data.prompts.find((x) => x.text === text)!; return vec(p.q, p.scale) }

describe('content', () => {
  it('has a vector of 512 values for each prompt', () => {
    for (const p of data.prompts) expect(vec(p.q, p.scale).length).toBe(512)
  })

  it('sorts out an embedding that matches a document prompt, and keeps one that matches a photo prompt', () => {
    expect(contentKind({ name: 'IMG_1.jpg', emb: prompt('a photo of a receipt') })).toBe('document')
    expect(contentKind({ name: 'IMG_2.jpg', emb: prompt('a screenshot of a chat') })).toBe('screenshot')
    expect(contentKind({ name: 'IMG_3.jpg', emb: prompt('a group photo of friends') })).toBeNull()
    expect(contentScore(prompt('a landscape photo')).document).toBeLessThan(0.1)
  })

  it('knows screenshots by their file name, also without CLIP', () => {
    for (const name of ['Screenshot_20240101-120000.png', 'Bildschirmfoto 2024-01-01 um 12.00.00.png', 'Pictures/Screenshots/a.jpg', 'Capture d’écran 2024.png', 'Schermata 2024.png'])
      expect(contentKind({ name })).toBe('screenshot')
    expect(contentKind({ name: 'IMG_0001.HEIC' })).toBeNull()
  })
})
