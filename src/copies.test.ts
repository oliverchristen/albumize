import { afterEach, describe, expect, it, vi } from 'vitest'
import { deleteCopies, planCopies, pruneOrphanCopies } from './copies'

/** Browser-private storage with a folder `copies` that holds `folders`: name → time its files were written. */
function fakeStorage(folders: Record<string, number[]>) {
  const dir = (times: number[]) => ({
    async *keys() { yield* times.map((_, i) => `f${i}.jpg`) },
    async getFileHandle(k: string) { return { async getFile() { return new File(['x'], k, { lastModified: times[+k.slice(1, -4)] }) } } },
  })
  const copies = {
    async *keys() { yield* Object.keys(folders) },
    async getDirectoryHandle(n: string) { return dir(folders[n]) },
    async removeEntry(n: string) { delete folders[n] },
  }
  vi.stubGlobal('navigator', { storage: { getDirectory: async () => ({ getDirectoryHandle: async () => copies }) } })
  return folders
}

afterEach(() => { vi.unstubAllGlobals() })

describe('pruneOrphanCopies', () => {
  it('deletes old copies in no list and keeps listed ones and copies being written', async () => {
    const now = Date.now(), hour = 3600_000
    const folders = fakeStorage({ listed: [now - 100 * hour], cut: [now - 2 * hour, now - 3 * hour], writing: [now - 2 * hour, now - 60_000], empty: [] })
    expect(await pruneOrphanCopies(['listed'], now)).toBe(2)
    expect(Object.keys(folders).sort()).toEqual(['listed', 'writing'])
  })
})

describe('deleteCopies', () => {
  it('deletes only the named copies, not one being written', async () => {
    const now = Date.now()
    const folders = fakeStorage({ old: [now], writing: [now], kept: [now] })
    await deleteCopies(['old', 'gone'])
    expect(Object.keys(folders).sort()).toEqual(['kept', 'writing'])
  })
})

const file = (name: string, lastModified = 1) => new File(['x'], name, { type: 'image\/jpeg', lastModified })

describe('planCopies', () => {
  it('gives names already in the copy a number, also for photos added later', () => {
    const manifest = {}
    expect(planCopies([file('a.jpg'), file('A.jpg', 2)], manifest).map(([n]) => n)).toEqual(['a.jpg', 'A_2.jpg'])
    // "a_2.jpg" is taken by "A_2.jpg": names in a copy do not depend on case.
    expect(planCopies([file('a.jpg', 3)], manifest).map(([n]) => n)).toEqual(['a_3.jpg'])
    expect(manifest).toMatchObject({ 'a.jpg': { name: 'a.jpg', lastModified: 1 }, 'A_2.jpg': { name: 'A.jpg', lastModified: 2 } })
  })
})
