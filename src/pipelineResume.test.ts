import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { Pipeline } from './pipeline'
import { photoKey, savePhotos, type Saved } from './store'
import { DEFAULT_SETTINGS } from './selection/select'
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
    expect(await p.restoreSaved([photoKey(a), photoKey(b), 'unknown|1|1'].map((key) => ({ key })))).toBe(2)
    expect(p.photos.map((x) => x.name)).toEqual(['a.jpg', 'b|x.jpg'])
    expect(p.photos.every((x) => x.status === 'ok' && !x.file)).toBe(true)
    expect(p.ready).toBe(0)

    expect(p.add([a])).toBe(1)
    expect(p.photos[0].file).toBe(a)
    expect(p.ready).toBe(1)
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
    expect(await p.restoreSaved(keys.map((key) => ({ key })), () => { atFirst = p.photos.length })).toBe(150)
    expect(atFirst).toBe(100)
    expect(p.photos.map((x) => x.key)).toEqual(keys)
    p.dispose()
  })

  it('rates a large folder in the background and has every photo rated after show', async () => {
    const keys = Array.from({ length: 1500 }, (_, i) => `y${i}.jpg|1|${i}`)
    await savePhotos(keys.map((k) => [k, saved()]))
    const p = new Pipeline()
    await p.restoreSaved(keys.map((key) => ({ key })))
    await p.show()
    const rated = p.ratings(DEFAULT_SETTINGS)
    expect(rated.ok.length).toBe(1500)
    expect(p.ratings({ ...DEFAULT_SETTINGS })).toBe(rated)
    p.dispose()
  })

  it('keeps photos that can open their file, and drops those no longer in the folder', async () => {
    const file = new File(['abc'], 'IMG_9.jpg', { lastModified: 77 })
    const key = photoKey(file)
    await savePhotos([[key, saved()], ['gone.jpg|1|1', saved()]])
    const handle = { kind: 'file' as const, name: 'copy-9.jpg', getFile: async () => new File(['abc'], 'copy-9.jpg', { lastModified: 5 }) }
    const p = new Pipeline()
    p.setReading(true)
    await p.restoreSaved([{ key, source: { handle, path: 'sub/copy-9.jpg' } }, { key: 'gone.jpg|1|1', source: { handle, path: 'gone.jpg' } }])
    expect(p.ready).toBe(2)
    p.drop(['gone.jpg|1|1'])
    p.setReading(false)
    expect(p.photos.map((x) => x.key)).toEqual([key])
    // Opened when needed, with the name and date of its key.
    const { openPhoto } = await import('./photoFile')
    const opened = await openPhoto(p.photos[0])
    expect([opened!.name, opened!.lastModified, opened!.size]).toEqual(['IMG_9.jpg', 77, 3])
    expect(p.photos[0].file).toBe(opened)
    p.dispose()
  })

  it('counts the files opened per second over the last 10 seconds', async () => {
    const file = new File(['pace'], 'pace.jpg', { lastModified: 9 })
    await savePhotos([[photoKey(file), saved()]])
    const p = new Pipeline()
    await p.restoreSaved([{ key: photoKey(file) }])
    expect(p.pace().opened).toBe(0)
    p.add([file])
    expect(p.pace()).toEqual({ opened: 0.1, analysed: 0 })
    expect(p.pace(performance.now() + 11_000).opened).toBe(0)
    p.dispose()
  })

  it('shows photos with older results at once while they wait to be analysed again', async () => {
    const { hasResult } = await import('./analysis/types')
    const old = { ...saved(), metrics: metrics({ v: METRICS_VERSION - 1 }) }
    await savePhotos([['old.jpg|1|1', old]])
    const p = new Pipeline()
    expect(await p.restoreSaved([{ key: 'old.jpg|1|1' }])).toBe(1)
    expect(p.photos[0]).toMatchObject({ status: 'wait', stale: true })
    expect(hasResult(p.photos[0])).toBe(true)
    p.dispose()
  })

  it('keeps the last ratings of a large folder while it rates with new settings', async () => {
    const files = Array.from({ length: 1200 }, (_, i) => ({ key: `big_${i}.jpg|1|1` }))
    await savePhotos(files.map((f) => [f.key, saved()]))
    const p = new Pipeline()
    await p.restoreSaved(files)
    const before = p.ratings(DEFAULT_SETTINGS)
    const changed = { ...DEFAULT_SETTINGS, weight: 80 }
    // The page goes on with the last ratings; it does not wait for the new ones.
    expect(p.ratings(changed)).toBe(before)
    expect(p.outdated(changed)).toBe(true)
    p.rateWith(changed)
    // Changed again before the first ones are ready: only the last settings count.
    const last = { ...DEFAULT_SETTINGS, weight: 20 }
    p.rateWith(last)
    await vi.waitFor(() => expect(p.outdated(last)).toBe(false), 5000)
    expect(p.ratings(last)).not.toBe(before)
    expect(p.ratings(last).ok).toHaveLength(1200)
    p.dispose()
  })
})
