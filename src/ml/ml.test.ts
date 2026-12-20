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
    expect(r).toEqual({ faces: 2, closed: 1, half: 0, talking: 0, away: 0, smile: 0.5 })
  })
  const shapes = (s: Record<string, number>) => ({ categories: Object.entries(s).map(([categoryName, score]) => ({ categoryName, score })) })
  it('finds half-closed eyes and an open mouth, but not in a laugh', () => {
    const r = summarise({
      faceLandmarks: [face(0, 0.2), face(0.2, 0.4), face(0.4, 0.6), face(0.6, 0.8)],
      faceBlendshapes: [
        shapes({ eyeBlinkLeft: 0.4, eyeBlinkRight: 0.45 }),
        shapes({ jawOpen: 0.5 }),
        shapes({ eyeBlinkLeft: 0.4, eyeBlinkRight: 0.4, jawOpen: 0.5, mouthSmileLeft: 0.8, mouthSmileRight: 0.8 }),
        shapes({ eyeBlinkLeft: 0.1, eyeBlinkRight: 0.1, jawOpen: 0.05 }),
      ],
    })
    expect(r).toMatchObject({ faces: 4, closed: 0, half: 1, talking: 1, away: 0 })
  })
  it('finds a look to the side and a head turned away', () => {
    // A full face mesh: the face edges at 0.3 and 0.5, the nose in the middle or near one edge.
    const mesh = (nose: number) => Array.from({ length: 478 }, (_, i) => ({ x: i === 1 ? nose : i === 234 ? 0.3 : i === 454 ? 0.5 : 0.4 }))
    const r = summarise({
      faceLandmarks: [mesh(0.4), mesh(0.31), mesh(0.4)],
      faceBlendshapes: [shapes({}), shapes({}), shapes({ eyeLookOutLeft: 0.8, eyeLookInRight: 0.7 })],
    })
    expect(r).toMatchObject({ faces: 3, away: 2 })
  })
  it('handles photos without faces', () => {
    expect(summarise({})).toEqual({ faces: 0, closed: 0, half: 0, talking: 0, away: 0, smile: 0 })
  })
})
