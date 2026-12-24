import { afterEach, describe, expect, it, vi } from 'vitest'
import { photo } from '../test/factories'
import { copyToFolder, exportNames, newFolder, offerShare, safeName, sharePacketSize, shownPath, zipParts } from './export'

describe('exportNames', () => {
  it('numbers the files in album order', () => {
    const list = [photo({ id: 1 }), photo({ id: 2 })]
    expect(exportNames(list, true)).toEqual(['001_IMG_1.jpg', '002_IMG_2.jpg'])
    expect(exportNames(list, false)).toEqual(['IMG_1.jpg', 'IMG_2.jpg'])
  })
  it('keeps two files of the same name apart', () => {
    const a = photo({ id: 1, file: new File(['a'], 'DSC_0001.JPG') })
    const b = photo({ id: 2, file: new File(['b'], 'DSC_0001.JPG') })
    expect(exportNames([a, b], false)).toEqual(['DSC_0001.JPG', 'DSC_0001_2.JPG'])
  })
})

describe('sharePacket', () => {
  it('shares the photos in packets of ten, with ordered names', async () => {
    const { sharePacket, SHARE_PACKET } = await import('./export')
    const { photo } = await import('../test/factories')
    const photos = Array.from({ length: 23 }, () => photo())
    const calls: string[][] = []
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: async (d: { files: File[] }) => { calls.push(d.files.map((f) => f.name)) } } })
    expect(await sharePacket(photos, true, 0)).toBe(true)
    expect(await sharePacket(photos, true, 20)).toBe(true)
    expect(calls[0]).toHaveLength(SHARE_PACKET)
    expect(calls[0][0]).toMatch(/^001_/)
    expect(calls[1]).toHaveLength(3)
    expect(calls[1][0]).toMatch(/^021_/)
  })

  it('reports a closed share sheet as not shared', async () => {
    const { sharePacket } = await import('./export')
    const { photo } = await import('../test/factories')
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: async () => { throw new DOMException('closed', 'AbortError') } } })
    expect(await sharePacket([photo()], true, 0)).toBe(false)
  })
})

describe('safeName', () => {
  it('makes a name every file system takes', () => {
    expect(safeName('Album Ferien 2026')).toBe('Album Ferien 2026')
    expect(safeName(' Reise: Rom/Neapel? ')).toBe('Reise- Rom-Neapel-')
    expect(safeName('...')).toBe('Album')
  })
})

describe('sharePacketSize', () => {
  it('shares all at once on Apple devices and in packets of 10 in Chromium', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
    const iphoneChrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1'
    const macSafari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
    const android = 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
    const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0'
    expect(sharePacketSize(iphone, 5)).toBe(Infinity)
    expect(sharePacketSize(iphoneChrome, 5)).toBe(Infinity)
    expect(sharePacketSize(macSafari, 0)).toBe(Infinity)
    expect(sharePacketSize(android, 5)).toBe(10)
    expect(sharePacketSize(windows, 0)).toBe(10)
  })
})

describe('offerShare', () => {
  it('offers up to three packets where the photos can go into a folder', () => {
    expect(offerShare(30, 10, true)).toBe(true)
    expect(offerShare(31, 10, true)).toBe(false)
  })
  it('always offers sharing where the only other way is the ZIP', () => expect(offerShare(300, 10, false)).toBe(true))
  it('always offers sharing where all photos go at once', () => expect(offerShare(300, Infinity, true)).toBe(true))
})

describe('newFolder', () => {
  /** A parent folder: name → files in it, or 'file' for a file of that name. */
  const parent = (entries: Record<string, string[] | 'file'>) => ({
    async getDirectoryHandle(name: string, { create }: { create: boolean }) {
      const e = entries[name]
      if (e === 'file') throw new DOMException('file', 'TypeMismatchError')
      if (!e && !create) throw new DOMException('missing', 'NotFoundError')
      entries[name] ??= []
      return { name, async *keys() { yield* entries[name] as string[] } }
    },
  })
  it('takes a new or empty folder and never one with files in it', async () => {
    expect((await newFolder(parent({}), 'Ferien')).name).toBe('Ferien')
    expect((await newFolder(parent({ Ferien: [] }), 'Ferien')).name).toBe('Ferien')
    expect((await newFolder(parent({ Ferien: ['001_a.jpg'], 'Ferien (2)': 'file' }), 'Ferien')).name).toBe('Ferien (3)')
  })
})

describe('copyToFolder', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
  /** An album folder that keeps what is written; writing `bad` fails like a file that cannot be read. */
  const setup = (bad: Blob | null) => {
    const written = new Map<string, Blob>()
    const album = {
      name: 'Ferien', async *keys() { yield* written.keys() },
      async removeEntry(n: string) { written.delete(n) },
      async getDirectoryHandle(): Promise<never> { throw new Error('unused') },
      async getFileHandle(n: string) {
        written.set(n, new Blob())
        return { async createWritable() {
          return { async write(d: Blob) { if (d === bad) throw new DOMException('gone', 'NotFoundError'); written.set(n, d) }, async close() {}, async abort() {} }
        } }
      },
    }
    const parent = { name: 'Pictures', async getDirectoryHandle() { return album } }
    vi.stubGlobal('window', { showDirectoryPicker: async () => parent })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    return written
  }

  it('copies the other photos when one cannot be read, and leaves no empty file', async () => {
    const list = [photo({ id: 1 }), photo({ id: 2 }), photo({ id: 3 })]
    const written = setup(list[1].file)
    const done = await copyToFolder(list, true, 'Ferien', () => {})
    expect(done).toEqual({ path: 'Pictures > Ferien', missing: ['IMG_2.jpg'] })
    expect([...written.keys()]).toEqual(['001_IMG_1.jpg', '003_IMG_3.jpg'])
  })

  it('fails when not one photo could be copied', async () => {
    const list = [photo({ id: 1 })]
    setup(list[0].file)
    await expect(copyToFolder(list, false, 'Ferien', () => {})).rejects.toThrow('gone')
  })
})

describe('shownPath', () => {
  it('names the picked folder and the new one in it', () => expect(shownPath('Pictures', 'Ferien')).toBe('Pictures > Ferien'))
  it('names only the new folder in the root of a drive', () => {
    expect(shownPath('', 'Ferien')).toBe('Ferien')
    expect(shownPath('\\', 'Ferien')).toBe('Ferien')
  })
})

describe('zipParts', () => {
  it('keeps a small album in one ZIP', () => {
    expect(zipParts([5, 5, 5], 100)).toEqual([[0, 1, 2]])
  })
  it('splits in order at the limit, and gives a larger photo its own part', () => {
    expect(zipParts([40, 40, 30, 150, 10], 100)).toEqual([[0, 1], [2], [3], [4]])
  })
  it('has no part for no photos', () => {
    expect(zipParts([], 100)).toEqual([])
  })
})
