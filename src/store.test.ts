import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { KEEP_DAYS, loadPhotos, loadSession, needsAnalysis, prune, saveChoices, savePhotos, type Saved } from './store'
import { METRICS_VERSION } from './analysis/types'
import { metrics } from './test/factories'

const DAY = 86_400_000
const saved = (used?: number): Saved => ({
  width: 1, height: 1, time: 0, hasExifTime: false, metrics: metrics(), thumb: new Blob(['x']), ml: false, used,
})

describe('store', () => {
  it('deletes photos unused for the keep period and keeps the rest', async () => {
    const now = Date.now()
    await savePhotos([['old', saved(now - (KEEP_DAYS + 1) * DAY)], ['recent', saved(now - DAY)], ['undated', saved()]])
    expect(await prune(now)).toBe(1)
    const [old, recent, undated] = await loadPhotos(['old', 'recent', 'undated'])
    expect(old).toBeUndefined()
    expect(recent).toBeDefined()
    expect(undated!.used).toBe(now)
  })

  it('forgets the choices made for deleted photos', async () => {
    const now = Date.now()
    await savePhotos([['gone', saved(now - (KEEP_DAYS + 1) * DAY)], ['kept', saved(now)]])
    await saveChoices(new Set(['gone', 'kept']), new Map([['gone', 'in'], ['kept', 'out']]), 2)
    expect(await prune(now)).toBe(1)
    expect((await loadSession())!.overrides).toEqual([['kept', 'out']])
  })

  describe('needsAnalysis', () => {
    const now = Date.now()
    const done = (over: Partial<Saved>): Saved => ({ ...saved(now), metrics: { ...metrics(), v: METRICS_VERSION }, ...over })
    const emb = new Float32Array(512)
    const clip = { clip: true, faces: false }

    it('keeps a photo the models analysed', () => {
      expect(needsAnalysis(done({ ml: true, emb }), clip, now)).toBe(false)
    })
    it('tries the models again a day after they missed a photo', () => {
      expect(needsAnalysis(done({ ml: true, mlTried: now - 3600_000 }), clip, now)).toBe(false)
      expect(needsAnalysis(done({ ml: true, mlTried: now - 2 * DAY }), clip, now)).toBe(true)
    })
    it('tries again for data saved before the date of the try was kept', () => {
      expect(needsAnalysis(done({ ml: true }), clip, now)).toBe(true)
    })
    it('tries the face model and DINOv2 again a day after they missed a photo', () => {
      const precise = { clip: true, faces: true }
      expect(needsAnalysis(done({ ml: true, emb, preciseTried: now - 3600_000 }), precise, now)).toBe(false)
      expect(needsAnalysis(done({ ml: true, emb, preciseTried: now - 2 * DAY }), precise, now)).toBe(true)
      expect(needsAnalysis(done({ ml: true, emb, faces: { faces: 1, closed: 0, half: 0, talking: 0, away: 0, smile: 0.5 }, dino: emb }), precise, now)).toBe(false)
      // Faces saved before expressions were measured.
      expect(needsAnalysis(done({ ml: true, emb, faces: { faces: 1, closed: 0, smile: 0.5 }, dino: emb }), precise, now)).toBe(true)
    })
    it('does not need the models in the fast mode', () => {
      expect(needsAnalysis(done({ ml: false }), { clip: false, faces: false }, now)).toBe(false)
    })
    it('analyses an older measure again', () => {
      expect(needsAnalysis(done({ ml: true, emb, metrics: { ...metrics(), v: METRICS_VERSION - 1 } }), clip, now)).toBe(true)
    })
  })
})
