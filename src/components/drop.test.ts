import { afterEach, describe, expect, it, vi } from 'vitest'
import { pickFolder as pick, readDrop, readFolder, type OnBatch } from './drop'

const pickFolder = async (onBatch: OnBatch) => { const d = await pick(); return d && readFolder(d, onBatch) }

const file = (name: string) => ({ kind: 'file' as const, name, getFile: vi.fn(async () => new File(['x'], name)) })
const dir = (name: string, entries: object[]) => ({ kind: 'directory' as const, name, async *values() { yield* entries } })

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('pickFolder', () => {
  it('collects photos from subfolders, skipping hidden folders and other files', async () => {
    const thumb = file('t.jpg')
    const root = dir('DCIM', [file('a.jpg'), file('notes.txt'), dir('Camera', [file('b.HEIC'), file('c.png')]), dir('.thumbnails', [thumb])])
    vi.stubGlobal('window', { showDirectoryPicker: async () => root })
    const got: File[] = []
    const n = await pickFolder((b) => got.push(...b))
    expect(n).toBe(3)
    expect(got.map((f) => f.name).sort()).toEqual(['a.jpg', 'b.HEIC', 'c.png'])
    expect(thumb.getFile).not.toHaveBeenCalled()
  })

  it('hands on photos in batches while reading', async () => {
    const root = dir('Camera', Array.from({ length: 60 }, (_, i) => file(`IMG_${i}.jpg`)))
    vi.stubGlobal('window', { showDirectoryPicker: async () => root })
    const sizes: number[] = []
    expect(await pickFolder((b) => sizes.push(b.length))).toBe(60)
    expect(sizes.length).toBeGreaterThan(1)
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(60)
  })

  it('stops reading when a batch is no longer wanted', async () => {
    const files = Array.from({ length: 500 }, (_, i) => file(`IMG_${i}.jpg`))
    vi.stubGlobal('window', { showDirectoryPicker: async () => dir('Camera', files) })
    const sizes: number[] = []
    const n = await pickFolder((b) => { sizes.push(b.length); return false })
    expect(sizes).toHaveLength(1)
    expect(n).toBe(500)
    expect(files.filter((f) => f.getFile.mock.calls.length).length).toBeLessThan(100)
  })

  it('tells the number of photos by name before all are open', async () => {
    // Opening a file takes long, listing its name does not.
    const slow = (name: string) => ({ kind: 'file' as const, name, getFile: () => new Promise<File>((r) => setTimeout(() => r(new File(['x'], name)), 1)) })
    const root = dir('DCIM', [dir('Camera', Array.from({ length: 200 }, (_, i) => slow(`IMG_${i}.jpg`))), file('notes.txt')])
    vi.stubGlobal('window', { showDirectoryPicker: async () => root })
    const seen: { got: number; total?: number }[] = []
    let got = 0
    expect(await pickFolder((b, total) => { got += b.length; seen.push({ got, total }) })).toBe(200)
    const known = seen.filter((s) => s.total !== undefined)
    expect(known.length).toBeGreaterThan(0)
    expect(known[0].got).toBeLessThan(200)
    expect(known.every((s) => s.total === 200)).toBe(true)
  })

  it('skips files and subfolders that cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const broken = { kind: 'file' as const, name: 'gone.jpg', getFile: async () => { throw new DOMException('gone', 'NotFoundError') } }
    const locked = { kind: 'directory' as const, name: 'Locked', async *values() { yield file('x.jpg'); throw new DOMException('no', 'NotAllowedError') } }
    const root = dir('Camera', [file('a.jpg'), broken, locked, file('b.jpg')])
    vi.stubGlobal('window', { showDirectoryPicker: async () => root })
    const got: File[] = []
    expect(await pickFolder((b) => got.push(...b))).toBe(3)
    expect(got.map((f) => f.name).sort()).toEqual(['a.jpg', 'b.jpg', 'x.jpg'])
  })

  it('returns null when the user cancels and throws other errors', async () => {
    vi.stubGlobal('window', { showDirectoryPicker: async () => { throw new DOMException('cancelled', 'AbortError') } })
    expect(await pickFolder(() => {})).toBeNull()
    vi.stubGlobal('window', { showDirectoryPicker: async () => { throw new DOMException('no', 'SecurityError') } })
    await expect(pickFolder(() => {})).rejects.toThrow('no')
  })
})

describe('reopenFolder', () => {
  const folder = (state: PermissionState, afterAsk: PermissionState) => ({
    kind: 'directory' as const, name: 'Ferien',
    queryPermission: async () => state,
    requestPermission: async () => afterAsk,
    async *values() { yield { kind: 'file' as const, name: 'a.jpg', getFile: async () => new File(['x'], 'a.jpg') } },
  })
  it('reads the folder again once the browser allows it', async () => {
    const { reopenFolder } = await import('./drop')
    const got: File[] = []
    expect(await reopenFolder(folder('prompt', 'granted'), (b) => got.push(...b))).toBe(1)
    expect(got.map((f) => f.name)).toEqual(['a.jpg'])
  })
  it('returns null when the user refuses', async () => {
    const { reopenFolder } = await import('./drop')
    expect(await reopenFolder(folder('prompt', 'denied'), () => {})).toBeNull()
  })
})

describe('readFolder while the viewer is open', () => {
  it('stops opening files and goes on when the viewer closes', async () => {
    const { readFolder } = await import('./drop')
    const { startViewing } = await import('../priority')
    let opened = 0
    const file = (name: string) => ({ kind: 'file', name, getFile: async () => { opened++; return new File(['x'], name) } })
    const dir = { kind: 'directory', name: 'd', values: async function* () { for (let i = 0; i < 40; i++) yield file(`p${i}.jpg`) } }
    const close = startViewing()
    const batches: number[] = []
    const done = readFolder(dir as never, (b) => { batches.push(b.length) })
    await new Promise((r) => setTimeout(r, 20))
    expect(opened).toBe(0)
    close()
    expect(await done).toBe(40)
    expect(opened).toBe(40)
  })
})

describe('readFolder with known photos', () => {
  it('lists known photos without opening them, and tells where each opened file is', async () => {
    const { readFolder, sourceOf } = await import('./drop')
    const opened: string[] = []
    const file = (name: string) => ({ kind: 'file' as const, name, getFile: async () => { opened.push(name); return new File(['x'], name) } })
    const sub = { kind: 'directory' as const, name: 'sub', async *values() { yield file('b.jpg') } }
    const dir = { kind: 'directory' as const, name: 'root', async *values() { yield file('a.jpg'); yield sub; yield file('c.jpg') } }
    const got: File[] = []
    let listed: string[] = []
    const n = await readFolder(dir, (b) => got.push(...b), { known: new Set(['a.jpg']), onListed: (p) => { listed = p } })
    expect(n).toBe(3)
    expect(opened.sort()).toEqual(['b.jpg', 'c.jpg'])
    expect(listed).toEqual(['a.jpg', 'sub/b.jpg', 'c.jpg'])
    expect(got.map((f) => sourceOf.get(f)?.path).sort()).toEqual(['c.jpg', 'sub/b.jpg'])
  })
})

describe('readDrop', () => {
  const fileEntry = (name: string) => ({ isFile: true, isDirectory: false, name, file: vi.fn((ok: (f: File) => void) => ok(new File(['x'], name))) })
  const dirEntry = (name: string, inside: object[]) => ({
    isFile: false, isDirectory: true, name,
    createReader: () => { let left = [inside]; return { readEntries: (ok: (e: object[]) => void) => { ok(left[0] ?? []); left = [] } } },
  })
  const drop = (entries: { name: string }[]) => readDrop({
    items: entries.map((e) => ({ kind: 'file', webkitGetAsEntry: () => e })), files: entries.map((e) => new File(['x'], e.name)),
  } as unknown as DataTransfer)

  it('takes single files from the event, without opening them again', async () => {
    const a = fileEntry('a.jpg'), b = fileEntry('b.jpg')
    const count = vi.fn()
    expect((await drop([a, b]).files(count)).map((f) => f.name)).toEqual(['a.jpg', 'b.jpg'])
    expect(a.file).not.toHaveBeenCalled()
    expect(count).toHaveBeenLastCalledWith(2)
  })
  it('reads folders with their subfolders, beside single files', async () => {
    const files = await drop([fileEntry('a.jpg'), dirEntry('trip', [fileEntry('b.jpg'), dirEntry('day 2', [fileEntry('c.jpg')])])]).files()
    expect(files.map((f) => f.name)).toEqual(['a.jpg', 'b.jpg', 'c.jpg'])
  })
})

describe('readFolder with a period', () => {
  it('opens only the photos of the period, by name or else by the date of the file', async () => {
    const dated = (name: string, day: number) => ({ kind: 'file' as const, name, getFile: vi.fn(async () => new File(['x'], name, { lastModified: new Date(2026, 6, day, 12).getTime() })) })
    const june = dated('20260614_120000.jpg', 14)
    const root = dir('Camera', [june, dated('20260714_120000.jpg', 30), dated('DSC_1.jpg', 15), dated('DSC_2.jpg', 25)])
    const got: File[] = []
    const n = await readFolder(root as never, (b) => got.push(...b), { period: { from: '2026-07-12', to: '2026-07-19' } })
    expect(got.map((f) => f.name).sort()).toEqual(['20260714_120000.jpg', 'DSC_1.jpg'])
    expect(n).toBe(2)
    expect(june.getFile).not.toHaveBeenCalled()
  })
})
