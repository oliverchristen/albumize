import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { KEEP_DAYS, loadFolderFiles, loadFolderHandles, loadFolders, loadPhotos, loadSession, needsAnalysis, prune, rememberFolder, saveChoices, savePhotos, type Saved } from './store'
import { METRICS_VERSION } from './analysis/types'
import { DEFAULT_SETTINGS } from './selection/select'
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
    const now = Date.UTC(2027, 5, 1)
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
    it('tries at once again after a failure from before the memory fix', () => {
      const soon = Date.UTC(2026, 11, 22, 10)
      expect(needsAnalysis(done({ ml: true, mlTried: soon - 3600_000 }), clip, soon)).toBe(true)
      expect(needsAnalysis(done({ ml: true, emb, mlTried: soon - 3600_000 }), clip, soon)).toBe(false)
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

describe('folder keys', () => {
  it('keeps the photo keys of a folder apart from the list, until the folder is forgotten', async () => {
    const { forgetFolder, loadFolderFiles, loadFolders, rememberFolder } = await import('./store')
    // Handles come back from IndexedDB as plain objects: the browser's own handles keep their methods.
    const proto = Object.prototype as { isSameEntry?: (o: { name: string }) => Promise<boolean> }
    proto.isSameEntry = async function (this: { name: string }, o) { return o.name === this.name }
    const dir = { kind: 'directory' as const, name: 'Ferien' }
    try {
      await rememberFolder(dir, 2, false, false, [{ key: 'a|1|1' }, { key: 'b|1|1' }])
      let [f] = await loadFolders()
      expect(f.id).toBeTruthy()
      expect(await loadFolderFiles(f)).toEqual([{ key: 'a|1|1' }, { key: 'b|1|1' }])
      // Without keys (reading stopped early) the keys saved before stay, and so does the id.
      await rememberFolder(dir, 1, false, true)
      const [again] = await loadFolders()
      expect(again.id).toBe(f.id)
      expect(await loadFolderFiles(again)).toEqual([{ key: 'a|1|1' }, { key: 'b|1|1' }])
      // Keys of a folder read in part are added to the keys saved before.
      await rememberFolder(dir, 1, false, true, [{ key: 'c|1|1' }, { key: 'a|1|1' }])
      expect(await loadFolderFiles(again)).toEqual([{ key: 'c|1|1' }, { key: 'a|1|1' }, { key: 'b|1|1' }])
      f = again
      await forgetFolder(f)
      expect(await loadFolderFiles(f)).toEqual([])
    } finally {
      delete proto.isSameEntry
    }
  })

  it('keeps the album name of a folder when it is read again', async () => {
    const { folderTitle, forgetFolder, loadFolders, updateFolder, rememberFolder } = await import('./store')
    const proto = Object.prototype as { isSameEntry?: (o: { name: string }) => Promise<boolean> }
    proto.isSameEntry = async function (this: { name: string }, o) { return o.name === this.name }
    const dir = { kind: 'directory' as const, name: 'Fotos vom 21.12.26, 11.40' }
    try {
      // Named before it is listed: nothing to name yet.
      await updateFolder(dir, { title: 'Zu früh' })
      expect(await loadFolders()).toEqual([])
      // Changes that come at once run one after the other, so none is lost.
      await Promise.all([rememberFolder(dir, 2, true), updateFolder(dir, { suggested: '12.–19. Juli 2026' })])
      let [f] = await loadFolders()
      expect(folderTitle(f)).toBe('12.–19. Juli 2026')
      await updateFolder(dir, { title: 'Tessin' })
      await rememberFolder(dir, 3, true)
      ;[f] = await loadFolders()
      expect(f).toMatchObject({ title: 'Tessin', suggested: '12.–19. Juli 2026', count: 3 })
      expect(folderTitle(f)).toBe('Tessin')
      // An empty name takes the user's name away.
      await updateFolder(dir, { title: '' })
      ;[f] = await loadFolders()
      expect(f.title).toBeUndefined()
      expect(folderTitle(f)).toBe('12.–19. Juli 2026')
      await forgetFolder(f)
    } finally {
      delete proto.isSameEntry
    }
  })

  it('keeps the settings of each album when it is read again', async () => {
    const { forgetFolder, loadFolders, rememberFolder, updateFolder } = await import('./store')
    const proto = Object.prototype as { isSameEntry?: (o: { name: string }) => Promise<boolean> }
    proto.isSameEntry = async function (this: { name: string }, o) { return o.name === this.name }
    const [a, b] = ['A', 'B'].map((name) => ({ kind: 'directory' as const, name }))
    const settings = { ...DEFAULT_SETTINGS, target: 25 }
    try {
      await rememberFolder(a, 2)
      await rememberFolder(b, 2)
      await updateFolder(a, { settings })
      await rememberFolder(a, 3)
      const list = await loadFolders()
      expect(list.find((f) => f.name === 'A')).toMatchObject({ settings, count: 3 })
      expect(list.find((f) => f.name === 'B')!.settings).toBeUndefined()
      for (const f of list) await forgetFolder(f)
    } finally {
      delete proto.isSameEntry
    }
  })

  it('treats another period of the same folder as another album', async () => {
    const { forgetFolder, loadFolderFiles, loadFolders, updateFolder, rememberFolder } = await import('./store')
    const proto = Object.prototype as { isSameEntry?: (o: { name: string }) => Promise<boolean> }
    proto.isSameEntry = async function (this: { name: string }, o) { return o.name === this.name }
    const dir = { kind: 'directory' as const, name: 'Camera' }
    const july = { from: '2026-07-12', to: '2026-07-19' }
    try {
      await rememberFolder(dir, 9, false, false, [{ key: 'a|1|1' }], july)
      await updateFolder(dir, { title: 'Tessin' })
      // Read again without a new choice: period and name stay.
      await rememberFolder(dir, 10, false, false, [{ key: 'a|1|1' }])
      let [f] = await loadFolders()
      expect(f).toMatchObject({ period: july, title: 'Tessin', count: 10 })
      await rememberFolder(dir, 4, false, true, undefined, { from: '2026-10-01', to: '' })
      ;[f] = await loadFolders()
      expect(f).toMatchObject({ period: { from: '2026-10-01', to: '' }, count: 4 })
      expect(f.title).toBeUndefined()
      expect(await loadFolderFiles(f)).toEqual([])
      await rememberFolder(dir, 20, false, false, [], null)
      ;[f] = await loadFolders()
      expect(f.period).toBeUndefined()
      await forgetFolder(f)
    } finally {
      delete proto.isSameEntry
    }
  })

  it('takes name, size and date of a photo from its key', async () => {
    const { keyName, keyParts } = await import('./store')
    expect(keyName('IMG|1.jpg|300|17')).toBe('IMG|1.jpg')
    expect(keyParts('IMG|1.jpg|300|17')).toEqual({ name: 'IMG|1.jpg', size: 300, lastModified: 17 })
  })
})

describe('dedupeCopies', () => {
  it('keeps the newest of copies with the same photos', async () => {
    const { dedupeCopies, loadFolders, rememberFolder } = await import('./store')
    const proto = Object.prototype as { isSameEntry?: (o: { name: string }) => Promise<boolean> }
    proto.isSameEntry = async function (this: { name: string }, o) { return o.name === this.name }
    try {
      const files = [{ key: 'x|1|1' }, { key: 'y|1|1' }]
      await rememberFolder({ kind: 'directory', name: 'Kopie A' }, 2, true, false, files)
      await rememberFolder({ kind: 'directory', name: 'Kopie B' }, 2, true, false, [...files].reverse())
      await rememberFolder({ kind: 'directory', name: 'Andere' }, 1, true, false, [{ key: 'z|1|1' }])
      expect(await dedupeCopies()).toBe(1)
      expect((await loadFolders()).map((f) => f.name).filter((n) => n !== 'Ferien')).toEqual(['Andere', 'Kopie B'])
    } finally {
      delete proto.isSameEntry
    }
  })
})

describe('copies in the folder list', () => {
  it('keeps no file handles, as Safari cannot store them, and finds the copy by its name', async () => {
    const dir = { kind: 'directory' as const, name: 'copy-1', isSameEntry: async (o: { name: string }) => o.name === 'copy-1', getFileHandle: async (n: string) => ({ getFile: async () => new File(['x'], n) }) }
    vi.stubGlobal('navigator', { storage: { getDirectory: async () => ({ getDirectoryHandle: async () => ({ getDirectoryHandle: async () => dir }) }) } })
    // Functions cannot be stored either: a handle left in would throw, and the list would stay empty.
    await rememberFolder(dir, 1, true, false, [{ key: 'a.jpg|1|1', source: { path: 'a.jpg', handle: { kind: 'file', name: 'a.jpg', getFile: async () => new File([], 'a.jpg') } } }])
    const f = (await loadFolders()).find((x) => x.name === 'copy-1')!
    expect(f.handle).toBe(dir)
    const files = await loadFolderFiles(f)
    expect(files).toEqual([{ key: 'a.jpg|1|1', path: 'a.jpg' }])
    expect((await (await loadFolderHandles(f, files))[0]!.getFile!()).name).toBe('a.jpg')
    vi.unstubAllGlobals()
  })
})
