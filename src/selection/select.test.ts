import { describe, expect, it } from 'vitest'
import { hamming } from '../analysis/metrics'
import { hash, photo } from '../test/factories'
import { choose, DEFAULT_SETTINGS, group, hashDistance, rateInSteps, select, sharpness, type Override } from './select'

// Synthetic embeddings can look like documents to CLIP's text vectors; that check has its own test.
const s = (over = {}) => ({ ...DEFAULT_SETTINGS, spread: false, docs: false, ...over })
const none = new Map<number, Override>()
const unitVec = (i: number, j = i, mix = 0) => {
  const v = new Float32Array(512)
  v[i] = Math.sqrt(1 - mix * mix); v[j] += mix
  let n = 0; for (const x of v) n += x * x
  return v.map((x) => x / Math.sqrt(n))
}

describe('select', () => {
  it('keeps only the best of a group of similar photos', () => {
    const a = photo({ id: 1, emb: unitVec(0), m: { sharp: 900 } })
    const b = photo({ id: 2, emb: unitVec(0, 1, 0.1), m: { sharp: 150 } })
    const c = photo({ id: 3, emb: unitVec(5) })
    const r = select([a, b, c], s({ target: 3 }), none)
    expect([...r.selected].sort()).toEqual([1, 3])
    expect(r.ratings.get(1)!.reason).toEqual({ kind: 'bestOf', n: 2 })
    expect(r.ratings.get(2)!.reason).toEqual({ kind: 'similarChosen' })
  })

  it('tells the fewest and most photos the album can hold', () => {
    const photos = [
      photo({ id: 1, emb: unitVec(0), m: { sharp: 900 } }), photo({ id: 2, emb: unitVec(0, 1, 0.1) }), // similar
      photo({ id: 3, emb: unitVec(5) }), photo({ id: 4, emb: unitVec(9) }),
      photo({ id: 5, emb: unitVec(20), m: { mean: 0.05 } }), // too dark
    ]
    const check = (overrides: Map<number, Override>, min: number, max: number) => {
      const all = select(photos, s({ target: 100 }), overrides)
      expect([all.min, all.max, all.selected.size]).toEqual([min, max, max])
      expect(select(photos, s({ target: 1 }), overrides).selected.size).toBe(Math.max(1, min))
    }
    check(none, 0, 3)
    // Both similar photos and the dark one added by hand
    check(new Map([[1, 'in'], [2, 'in'], [5, 'in']]), 3, 5)
    check(new Map([[3, 'out']]), 0, 2)
  })

  it('does not chain a series of small steps into one group', () => {
    // a ~ b and b ~ c, but a and c differ
    const angle = (deg: number) => { const v = new Float32Array(512); v[0] = Math.cos(deg * Math.PI / 180); v[1] = Math.sin(deg * Math.PI / 180); return v }
    const a = photo({ id: 1, emb: angle(0), m: { sharp: 900 } })
    const b = photo({ id: 2, emb: angle(18), m: { sharp: 500 } }) // cosine 0.95 to a and to c
    const c = photo({ id: 3, emb: angle(36), m: { sharp: 300 } }) // cosine 0.81 to a
    const r = select([a, b, c], s({ target: 3 }), none)
    expect(r.groups.length).toBe(2)
    expect(r.selected.has(1) && r.selected.has(3)).toBe(true)
  })

  it('never groups photos taken hours apart', () => {
    const a = photo({ id: 1, time: 0, emb: unitVec(0) })
    const b = photo({ id: 2, time: 3 * 3600_000, emb: unitVec(0) })
    expect(select([a, b], s({ target: 2 }), none).selected.size).toBe(2)
  })

  it('rates 3000 photos quickly', () => {
    const list = Array.from({ length: 3000 }, (_, i) => {
      const v = new Float32Array(512).map(() => Math.random() - 0.5)
      const n = Math.hypot(...v)
      return photo({ id: 10_000 + i, time: i * 20_000, emb: v.map((x) => x / n) })
    })
    const t0 = performance.now()
    select(list, s({ target: 200, spread: true }), none)
    expect(performance.now() - t0).toBeLessThan(3000)
  })

  it('groups by image hash when there are no embeddings', () => {
    const a = photo({ id: 1 })
    const b = photo({ id: 2, m: { hash: a.metrics!.hash, col: a.metrics!.col } })
    const r = select([a, b], s({ target: 2 }), none)
    expect(r.selected.size).toBe(1)
  })

  it('sorts out blurred photos and closed eyes', () => {
    const list = Array.from({ length: 20 }, (_, i) => photo({ id: i + 1, m: { sharp: 500 + i } }))
    list[0].metrics!.sharp = 5
    list[1].faces = { faces: 2, closed: 1, smile: 0.5 }
    const r = select(list, s({ target: 20 }), none)
    expect(r.ratings.get(1)!.flags).toContain('blurred')
    expect(r.ratings.get(2)!.flags).toContain('eyesClosed')
    expect(r.selected.has(1)).toBe(false)
    expect(r.selected.has(2)).toBe(false)
    expect(select(list, s({ target: 20, eyes: false }), none).selected.has(2)).toBe(true)
  })

  it('lowers unflattering expressions without sorting them out', () => {
    const list = Array.from({ length: 4 }, (_, i) => photo({ id: i + 1 }))
    const plain = { faces: 2, closed: 0, half: 0, talking: 0, away: 0, smile: 0.5 }
    list[0].faces = plain
    list[1].faces = { ...plain, half: 1 }
    list[2].faces = { ...plain, talking: 1 }
    list[3].faces = { ...plain, away: 2 }
    const r = select(list, s({ target: 4 }), none)
    const q = (id: number) => r.ratings.get(id)!.quality
    for (const id of [2, 3, 4]) {
      expect(q(id)).toBeLessThan(q(1))
      expect(r.ratings.get(id)!.flags).toEqual([])
      expect(r.selected.has(id)).toBe(true)
    }
    expect(r.ratings.get(3)!.parts.expression).toBe(0.75)
    expect(r.ratings.get(2)!.parts.eyesOpen).toBe(0.75)
  })

  it('respects the target and manual choices', () => {
    const list = Array.from({ length: 10 }, (_, i) => photo({ id: i + 1, m: { sharp: 30 * 1.3 ** i } }))
    const r = select(list, s({ target: 3 }), none)
    expect(r.selected.size).toBe(3)
    expect(r.selected.has(10)).toBe(true)
    const o = new Map<number, Override>([[1, 'in'], [10, 'out']])
    const r2 = select(list, s({ target: 3 }), o)
    expect(r2.selected.has(1)).toBe(true)
    expect(r2.selected.has(10)).toBe(false)
    expect(r2.selected.size).toBe(3)
  })

  it('adds extra photos on top of the size and keeps every other photo', () => {
    const extra = (ids: number[]) => new Map(ids.map((id) => [id, 'extra' as Override]))
    // Pairs of similar photos over a long time, some of them flawed.
    const list = Array.from({ length: 120 }, (_, i) => photo({ id: i + 1, time: Math.floor(i / 2) * 3 * 3600_000, emb: unitVec(i >> 1, 200 + i, 0.1), m: { sharp: i % 9 ? 200 + ((i * 37) % 500) : 5 } }))
    for (const spread of [false, true]) for (const target of [1, 8, 30, 100]) {
      const before = select(list, s({ target, spread }), none)
      const left = list.map((p) => p.id).filter((id) => !before.selected.has(id))
      for (const ids of [left.slice(0, 5), left.filter((_, i) => i % 3 === 0), left]) {
        const after = select(list, s({ target, spread }), extra(ids))
        expect([...after.selected].sort()).toEqual([...before.selected, ...ids].sort())
        expect(after.extras).toBe(ids.length)
        expect(after.min).toBe(ids.length)
        expect(after.max).toBeGreaterThanOrEqual(after.selected.size)
      }
    }
  })

  it('can hold nothing but extra photos, and does not add a similar one to them', () => {
    const a = photo({ id: 1, emb: unitVec(0), m: { sharp: 900 } })
    const b = photo({ id: 2, emb: unitVec(0, 1, 0.1), m: { sharp: 150 } })
    const c = photo({ id: 3, emb: unitVec(5) })
    const o = new Map<number, Override>([[1, 'extra']])
    expect([...select([a, b, c], s({ target: 0 }), o).selected]).toEqual([1])
    const all = select([a, b, c], s({ target: 100 }), o)
    expect([...all.selected].sort()).toEqual([1, 3])
    expect([all.min, all.max]).toEqual([1, 2])
  })

  it('spreads the album over time', () => {
    // 20 strong photos in the first hours, 20 weak ones later
    const early = Array.from({ length: 20 }, (_, i) => photo({ id: i + 1, time: i * 60_000, m: { sharp: 2000 + i, colorful: 80 } }))
    const late = Array.from({ length: 20 }, (_, i) => photo({ id: 100 + i, time: 86_400_000 + i * 60_000, m: { sharp: 400 + i, colorful: 10 } }))
    const plain = select([...early, ...late], s({ target: 10 }), none)
    expect([...plain.selected].filter((id) => id >= 100).length).toBe(0)
    const spread = select([...early, ...late], s({ target: 10, spread: true }), none)
    expect(spread.selected.size).toBe(10)
    expect([...spread.selected].filter((id) => id >= 100).length).toBeGreaterThanOrEqual(4)
  })

  it('uses the aesthetic score for attractiveness', () => {
    const a = photo({ id: 1, aes: 7.5, emb: unitVec(1) })
    const b = photo({ id: 2, aes: 4.0, emb: unitVec(2) })
    const r = select([a, b], s({ target: 1, weight: 100 }), none)
    expect(r.selected.has(1)).toBe(true)
    expect(r.ratings.get(1)!.parts.aesthetics).toBe(1)
  })

  it('ignores photos that are not analysed yet', () => {
    const r = select([photo({ id: 1 }), photo({ id: 2, status: 'run', metrics: undefined })], s(), none)
    expect(r.ratings.size).toBe(1)
  })

  it('says why a photo was left out: close miss or its weak points', () => {
    // 20 photos with falling sharpness and composition; the album takes 5.
    const ps = Array.from({ length: 20 }, (_, i) => photo({ id: 100 + i, m: { sharp: 400 - i * 19, comp: 0.9 - i * 0.04 } }))
    const r = select(ps, s({ target: 5, blur: 0 }), none)
    expect(r.selected.size).toBe(5)
    expect(r.ratings.get(105)!.reason).toEqual({ kind: 'close' })
    const last = r.ratings.get(119)!.reason
    expect(last.kind).toBe('weak')
    expect(last.kind === 'weak' && last.parts).toContain('sharpness')
  })
})

describe('sharpness', () => {
  it('counts a sharp portrait as fully sharp and a slightly blurred copy as weak', () => {
    // Measured on a phone portrait with a blurred background: 855 sharp, 38 after a 1.5 px blur.
    expect(sharpness(855)).toBe(1)
    expect(sharpness(38)).toBeLessThan(0.3)
    expect(sharpness(2)).toBe(0)
  })
})

describe('select with DINOv2', () => {
  const unit = (deg: number, n: number) => { const v = new Float32Array(n); v[0] = Math.cos(deg * Math.PI / 180); v[1] = Math.sin(deg * Math.PI / 180); return v }
  it('groups by DINOv2 when both photos have it, even if CLIP differs', () => {
    // CLIP cosine 0.5 (different), DINOv2 cosine 0.8 (a series)
    const a = photo({ id: 1, emb: unit(0, 512), dino: unit(0, 384), m: { sharp: 900 } })
    const b = photo({ id: 2, emb: unit(60, 512), dino: unit(37, 384), m: { sharp: 300 } })
    const r = select([a, b], s({ target: 2 }), none)
    expect([...r.selected]).toEqual([1])
  })
  it('keeps photos apart when DINOv2 says they differ, even if CLIP is close', () => {
    // CLIP cosine 0.97, DINOv2 cosine 0.34
    const a = photo({ id: 1, emb: unit(0, 512), dino: unit(0, 384) })
    const b = photo({ id: 2, emb: unit(14, 512), dino: unit(70, 384) })
    const r = select([a, b], s({ target: 2 }), none)
    expect(r.selected.size).toBe(2)
  })
})

describe('grouping', () => {
  it('counts different hash bits like hamming', () => {
    for (let i = 0; i < 100; i++) expect(hashDistance(hash(i), hash(3 * i + 7))).toBe(hamming(hash(i), hash(3 * i + 7)))
  })

  it('groups similar photos taken close in time, also across a stretch border, and never hours apart', () => {
    const h = hash(42)
    const hour = 3600_000
    // 1:59 and 2:01 lie in two stretches of two hours, but only two minutes apart.
    const a = photo({ id: 1, time: 2 * hour - 60_000, m: { hash: h } })
    const b = photo({ id: 2, time: 2 * hour + 60_000, m: { hash: h } })
    const c = photo({ id: 3, time: 9 * hour, m: { hash: h } })
    const d = photo({ id: 4, time: 0, hasExifTime: false, m: { hash: h } })
    const groups = group([a, b, c, d], 3, (p) => -p.id)
    expect(groups.map((g) => g.map((p) => p.id))).toEqual([[1, 2, 4], [3]])
  })
})

describe('documents and screenshots', () => {
  it('sorts out a screenshot with its reason, and keeps it when the setting is off', () => {
    const a = photo({ id: 1, emb: unitVec(0) })
    const b = photo({ id: 2, emb: unitVec(9) })
    b.name = 'Screenshot_20240101-120000.png'
    const on = select([a, b], s({ target: 2, docs: true }), none)
    expect(on.selected.has(2)).toBe(false)
    expect(on.ratings.get(2)!.reason).toEqual({ kind: 'flags', flags: ['screenshot'] })
    expect(select([a, b], s({ target: 2, docs: false }), none).selected.has(2)).toBe(true)
    expect(select([a, b], s({ target: 2, docs: true }), new Map([[2, 'in' as Override]])).selected.has(2)).toBe(true)
  })
})

describe('rateInSteps', () => {
  // Bursts, single shots far apart and photos without a capture time, with and without embeddings.
  const mixed = Array.from({ length: 400 }, (_, i) => photo({
    id: i + 1, time: Math.floor(i / 4) * 3_600_000 + (i % 4) * 3000, hasExifTime: i % 7 !== 0,
    ...(i % 5 ? { emb: unitVec(Math.floor(i / 4) % 60, 100 + (i % 4), 0.1) } : {}), m: { sharp: 200 + ((i * 37) % 500) },
  }))
  const plain = (r: ReturnType<typeof select>) => ({ selected: [...r.selected], groups: r.groups.map((g) => g.map((p) => p.id)), ratings: [...r.ratings], min: r.min, max: r.max })

  it('gives the same album in steps as at once', async () => {
    const rated = await rateInSteps(mixed.map((p) => ({ ...p })), s(), () => true)
    expect(plain(choose(rated!, s(), none))).toEqual(plain(select(mixed, s(), none)))
  })
  it('groups the same however the photos arrive', () => {
    const late = mixed.map((p) => ({ ...p }))
    for (const n of [50, 51, 300, 400]) select(late.slice(0, n), s(), none)
    expect(plain(select(late, s(), none))).toEqual(plain(select(mixed, s(), none)))
  })
})
