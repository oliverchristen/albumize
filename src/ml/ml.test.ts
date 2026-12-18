import { describe, expect, it } from 'vitest'
import { embedAndScore } from './clip'
import { summarise } from './faces'
import laion from './laion_vit_b_32.json'

describe('embedAndScore', () => {
  it('normalises the embedding and applies the LAION head', () => {
    const raw = laion.w.map((w) => w * 3)
    const { emb, aes } = embedAndScore(raw)
    let n = 0
    for (const v of emb) n += v * v
    expect(n).toBeCloseTo(1, 5)
    const norm = Math.sqrt(laion.w.reduce((a, w) => a + w * w, 0))
    expect(aes).toBeCloseTo(laion.b + norm, 4)
  })
})

describe('summarise', () => {
  const face = (x0: number, x1: number) => [{ x: x0 }, { x: x1 }]
  const blend = (blink: number, smile: number) => ({ categories: [
    { categoryName: 'eyeBlinkLeft', score: blink }, { categoryName: 'eyeBlinkRight', score: blink },
    { categoryName: 'mouthSmileLeft', score: smile }, { categoryName: 'mouthSmileRight', score: smile },
  ] })
  it('counts closed eyes and ignores tiny background faces', () => {
    const r = summarise({ faceLandmarks: [face(0.1, 0.3), face(0.5, 0.7), face(0.9, 0.91)], faceBlendshapes: [blend(0.1, 0.8), blend(0.9, 0.2), blend(0.9, 0)] })
    expect(r).toEqual({ faces: 2, closed: 1, smile: 0.5 })
  })
  it('handles photos without faces', () => {
    expect(summarise({})).toEqual({ faces: 0, closed: 0, smile: 0 })
  })
})
