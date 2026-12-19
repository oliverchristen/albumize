import { describe, expect, it } from 'vitest'
import { photo } from '../test/factories'
import { exportNames, safeName } from './export'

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
