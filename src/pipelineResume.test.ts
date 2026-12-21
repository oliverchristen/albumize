import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { Pipeline } from './pipeline'
import { photoKey, savePhotos, type Saved } from './store'
import { METRICS_VERSION } from './analysis/types'
import { metrics } from './test/factories'

const saved = (): Saved => ({
  width: 4, height: 3, time: 5, hasExifTime: true, metrics: metrics({ v: METRICS_VERSION }), thumb: new Blob(['x']), ml: false,
})

describe('Pipeline: picking up a folder from storage', () => {
  it('shows saved photos at once, gives them their files, and drops those not found in the folder', async () => {
    vi.stubGlobal('window', { setTimeout, clearTimeout })
    vi.stubGlobal('document', { addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' })
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} })
    const a = new File(['a'], 'a.jpg', { lastModified: 1 })
    const b = new File(['bb'], 'b|x.jpg', { lastModified: 2 })
    await savePhotos([[photoKey(a), saved()], [photoKey(b), saved()]])
    const p = new Pipeline()
    p.setReading(true)
    expect(await p.restoreSaved([photoKey(a), photoKey(b), 'unknown|1|1'])).toBe(2)
    expect(p.photos.map((x) => x.name)).toEqual(['a.jpg', 'b|x.jpg'])
    expect(p.photos.every((x) => x.status === 'ok' && !x.file)).toBe(true)
    expect(p.opened).toBe(0)

    expect(p.add([a])).toBe(1)
    expect(p.photos[0].file).toBe(a)
    expect(p.opened).toBe(1)
    // The same file again is no new photo.
    expect(p.add([a])).toBe(0)

    p.setReading(false)
    expect(p.photos.map((x) => x.name)).toEqual(['a.jpg'])
    p.dispose()
  })

  it('shows the first photos before the rest are taken from storage', async () => {
    const keys = Array.from({ length: 150 }, (_, i) => `x${i}.jpg|1|${i}`)
    await savePhotos(keys.map((k) => [k, saved()]))
    const p = new Pipeline()
    let atFirst = -1
    expect(await p.restoreSaved(keys, () => { atFirst = p.photos.length })).toBe(150)
    expect(atFirst).toBe(100)
    expect(p.photos.map((x) => x.key)).toEqual(keys)
    p.dispose()
  })
})
