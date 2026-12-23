import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Photo } from '../analysis/types'

const photo = (n: number) => ({ id: n, key: `${n}`, name: `${n}.jpg`, file: new File(['x'], `${n}.jpg`) }) as Photo
const settle = () => new Promise((r) => setTimeout(r, 20))

/** Files the worker made a copy of. */
let made: string[]
let revoked: string[]

beforeEach(() => {
  vi.resetModules()
  made = []; revoked = []
  vi.stubGlobal('OffscreenCanvas', class {})
  vi.stubGlobal('screen', { width: 400, height: 800 })
  vi.stubGlobal('devicePixelRatio', 1)
  vi.stubGlobal('Image', class { src = ''; decode() { return Promise.resolve() } })
  vi.stubGlobal('Worker', class {
    onmessage?: (e: { data: unknown }) => void
    postMessage({ id, file }: { id: number; file: File }) {
      made.push(file.name)
      queueMicrotask(() => this.onmessage?.({ data: { id, blob: new Blob(['copy']) } }))
    }
    terminate() {}
  })
  let n = 0
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${n++}`)
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => { revoked.push(u) })
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe('screen copies made ahead', () => {
  it('has the copies of the photos on the screen ready, and keeps them when the viewer closes', async () => {
    const { warm, readyImageUrl, releaseFullImages } = await import('./fullImages')
    const list = [photo(1), photo(2)]
    expect(readyImageUrl(list[0].file!)).toBeUndefined()
    warm(list)
    await settle()
    expect(made).toEqual(['1.jpg', '2.jpg'])
    const url = readyImageUrl(list[1].file!)
    expect(url).toBeTruthy()
    releaseFullImages()
    await settle()
    expect(readyImageUrl(list[1].file!)).toBe(url)
    expect(made).toHaveLength(2)
  })

  it('makes a limited number and frees all when the overview goes', async () => {
    const { warm } = await import('./fullImages')
    warm(Array.from({ length: 200 }, (_, i) => photo(i)))
    await settle()
    expect(made).toHaveLength(48)
    warm([], true)
    expect(revoked).toHaveLength(48)
  })

  it('makes none while the viewer is open, and goes on when it closes', async () => {
    const { warm, releaseFullImages } = await import('./fullImages')
    const { startViewing } = await import('../priority')
    const close = startViewing()
    warm([photo(1)])
    await settle()
    expect(made).toEqual([])
    close()
    releaseFullImages()
    await settle()
    expect(made).toEqual(['1.jpg'])
  })

  it('makes none on phones while the analysis runs', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { warm, setAnalysing } = await import('./fullImages')
    setAnalysing(true)
    warm([photo(1)])
    await settle()
    expect(made).toEqual([])
    setAnalysing(false)
    await settle()
    expect(made).toEqual(['1.jpg'])
  })
})

describe('photos loaded ahead in the viewer', () => {
  const many = (n: number, from = 0) => Array.from({ length: n }, (_, i) => photo(from + i))

  it('loads the shown photo, its neighbours, then the whole group', async () => {
    const { preload, readyImageUrl } = await import('./fullImages')
    const list = many(20), group = [photo(100), list[10], photo(101), photo(102)]
    await preload(list, 10, 1, false, group)
    expect(made.slice(0, 6)).toEqual(['10.jpg', '11.jpg', '9.jpg', '100.jpg', '101.jpg', '102.jpg'])
    for (const p of group) expect(readyImageUrl(p.file!)).toBeTruthy()
  })

  it('pages first while the user pages fast', async () => {
    const { preload } = await import('./fullImages')
    await preload(many(20), 2, 1, true, [photo(2), photo(100)])
    expect(made.at(-1)).toBe('100.jpg')
  })

  it('keeps every photo of a very large group, and lets go of the surplus when the viewer closes', async () => {
    const { preload, readyImageUrl, releaseFullImages } = await import('./fullImages')
    const group = many(150)
    await preload([group[0]], 0, 1, false, group)
    expect(group.filter((p) => readyImageUrl(p.file!))).toHaveLength(150)
    releaseFullImages()
    expect(group.filter((p) => readyImageUrl(p.file!))).toHaveLength(64)
  })

  it('loads only the nearest photos of a very large group on phones', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { preload, readyImageUrl } = await import('./fullImages')
    const group = many(150)
    await preload([group[75]], 0, 1, false, group)
    expect(made).toHaveLength(24)
    expect(readyImageUrl(group[70].file!)).toBeTruthy()
    expect(readyImageUrl(group[75].file!)).toBeTruthy()
  })

  it('stops when the viewer closes', async () => {
    const { preload, releaseFullImages } = await import('./fullImages')
    const group = many(30)
    const done = preload([group[0]], 0, 1, false, group)
    releaseFullImages()
    await done
    expect(made.length).toBeLessThan(3)
  })
})
