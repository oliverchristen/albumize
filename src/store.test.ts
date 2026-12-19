import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { KEEP_DAYS, loadPhotos, prune, savePhotos, type Saved } from './store'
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
})
