import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { decodeHeic, parseHeic } from './heic'

const fixture = (name: string) => Uint8Array.from(readFileSync(new URL(`./fixtures/${name}`, import.meta.url))).buffer

describe('parseHeic', () => {
  it('takes a photo in tiles apart, with its turn', () => {
    const h = parseHeic(fixture('grid.heic'))
    expect(h).toMatchObject({ width: 160, height: 120, cols: 3, tileWidth: 64, tileHeight: 64, turn: [{ left: 3 }] })
    expect(h.tiles).toHaveLength(6)
    expect(h.codec).toMatch(/^hvc1\.3\.E\.L\d+/)
    // Each tile starts with the length of its first HEVC unit.
    for (const t of h.tiles) expect(new DataView(t.buffer, t.byteOffset).getUint32(0)).toBeLessThan(t.length)
  })
  it('refuses a file cut off, and what is no HEIC', () => {
    expect(() => parseHeic(fixture('grid.heic').slice(0, -1500))).toThrow('cut off')
    expect(() => parseHeic(new ArrayBuffer(0))).toThrow('meta')
    expect(() => parseHeic(fixture('exif.jpg'))).toThrow()
  })
})

describe('decodeHeic', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('fails where the device has no decoder', async () => {
    const photo = new Blob([fixture('grid.heic')])
    vi.stubGlobal('VideoDecoder', undefined)
    await expect(decodeHeic(photo)).rejects.toThrow('No video decoder')
    vi.stubGlobal('VideoDecoder', { isConfigSupported: async () => ({ supported: false }) })
    await expect(decodeHeic(photo)).rejects.toThrow('No decoder for hvc1')
  })
})
