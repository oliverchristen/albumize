import { afterEach, describe, expect, it, vi } from 'vitest'
import { pickFolder } from './drop'

const file = (name: string) => ({ kind: 'file' as const, name, getFile: vi.fn(async () => new File(['x'], name)) })
const dir = (name: string, entries: object[]) => ({ kind: 'directory' as const, name, async *values() { yield* entries } })

afterEach(() => { vi.unstubAllGlobals() })

describe('pickFolder', () => {
  it('collects photos from subfolders, skipping hidden folders and other files', async () => {
    const thumb = file('t.jpg')
    const root = dir('DCIM', [file('a.jpg'), file('notes.txt'), dir('Camera', [file('b.HEIC'), file('c.png')]), dir('.thumbnails', [thumb])])
    vi.stubGlobal('window', { showDirectoryPicker: async () => root })
    const files = await pickFolder(() => {})
    expect(files!.map((f) => f.name)).toEqual(['a.jpg', 'b.HEIC', 'c.png'])
    expect(thumb.getFile).not.toHaveBeenCalled()
  })

  it('returns null when the user cancels and throws other errors', async () => {
    vi.stubGlobal('window', { showDirectoryPicker: async () => { throw new DOMException('cancelled', 'AbortError') } })
    expect(await pickFolder(() => {})).toBeNull()
    vi.stubGlobal('window', { showDirectoryPicker: async () => { throw new DOMException('no', 'SecurityError') } })
    await expect(pickFolder(() => {})).rejects.toThrow('no')
  })
})
