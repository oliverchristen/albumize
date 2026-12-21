import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { exifInfo, exifTime, isHeif, jpegSize, parseExifDate } from './exif'

const fixture = (name: string) => {
  const f = readFileSync(new URL(`./fixtures/${name}`, import.meta.url))
  return f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength)
}

/** A minimal JPEG with an EXIF block holding DateTimeOriginal. */
function jpegWithDate(date: string, littleEndian: boolean): ArrayBuffer {
  const tiff = new DataView(new ArrayBuffer(8 + 2 + 12 + 4 + 2 + 12 + 4 + 20))
  const le = littleEndian
  tiff.setUint16(0, le ? 0x4949 : 0x4d4d)
  tiff.setUint16(2, 42, le)
  tiff.setUint32(4, 8, le)
  // IFD0 with one entry: pointer to the EXIF IFD
  tiff.setUint16(8, 1, le)
  tiff.setUint16(10, 0x8769, le); tiff.setUint16(12, 4, le); tiff.setUint32(14, 1, le); tiff.setUint32(18, 26, le)
  tiff.setUint32(22, 0, le)
  // EXIF IFD at 26 with DateTimeOriginal pointing to 44
  tiff.setUint16(26, 1, le)
  tiff.setUint16(28, 0x9003, le); tiff.setUint16(30, 2, le); tiff.setUint32(32, 20, le); tiff.setUint32(36, 44, le)
  tiff.setUint32(40, 0, le)
  for (let i = 0; i < date.length; i++) tiff.setUint8(44 + i, date.charCodeAt(i))
  const app1Len = 2 + 6 + tiff.byteLength
  const out = new Uint8Array(2 + 2 + app1Len + 2)
  const v = new DataView(out.buffer)
  v.setUint16(0, 0xffd8); v.setUint16(2, 0xffe1); v.setUint16(4, app1Len)
  out.set([0x45, 0x78, 0x69, 0x66, 0, 0], 6)
  out.set(new Uint8Array(tiff.buffer), 12)
  v.setUint16(12 + tiff.byteLength, 0xffd9)
  return out.buffer
}

describe('exifTime', () => {
  it('reads DateTimeOriginal in both byte orders', () => {
    const want = new Date(2024, 6, 14, 18, 30, 5).getTime()
    expect(exifTime(jpegWithDate('2024:07:14 18:30:05', true))).toBe(want)
    expect(exifTime(jpegWithDate('2024:07:14 18:30:05', false))).toBe(want)
  })
  it('returns 0 for files without EXIF', () => {
    expect(exifTime(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBe(0)
    expect(exifTime(new ArrayBuffer(0))).toBe(0)
  })
  it('ignores empty camera dates', () => {
    expect(parseExifDate('0000:00:00 00:00:00')).toBe(0)
  })
})

describe('jpegSize', () => {
  it('reads the size from the SOF header', () => {
    const out = new Uint8Array(2 + 2 + 2 + 15)
    const v = new DataView(out.buffer)
    v.setUint16(0, 0xffd8)
    v.setUint16(2, 0xffc0); v.setUint16(4, 17); v.setUint8(6, 8); v.setUint16(7, 3000); v.setUint16(9, 4000)
    expect(jpegSize(out.buffer)).toEqual({ width: 4000, height: 3000 })
  })
  it('returns null for other formats', () => {
    expect(jpegSize(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]).buffer)).toBeNull()
  })
})

describe('exifInfo', () => {
  it('reads camera, exposure and position', () => {
    const f = readFileSync(new URL('./fixtures/exif.jpg', import.meta.url))
    const info = exifInfo(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength))!
    expect(info.make).toBe('Canon')
    expect(info.model).toBe('Canon EOS R6')
    expect(info.lens).toBe('RF50mm F1.8 STM')
    expect(info.aperture).toBeCloseTo(1.8)
    expect(info.exposure).toBeCloseTo(1 / 250)
    expect(info.iso).toBe(400)
    expect(info.focal).toBe(50)
    expect(info.lat).toBeCloseTo(47.3775, 3)
    expect(info.lon).toBeCloseTo(8.54, 3)
  })
  it('returns null without EXIF', () => {
    expect(exifInfo(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]).buffer)).toBeNull()
  })
})

describe('HEIC', () => {
  // exif.heic: 16 × 16 pixels, written by libheif with the EXIF block of exif.jpg and a capture time.
  it('reads capture time and details from a HEIC file', () => {
    const heic = fixture('exif.heic')
    expect(isHeif(heic)).toBe(true)
    expect(exifTime(heic)).toBe(new Date(2024, 6, 14, 18, 30, 5).getTime())
    const info = exifInfo(heic)!
    expect(info.model).toBe('Canon EOS R6')
    expect(info.aperture).toBeCloseTo(1.8)
    expect(info.lat).toBeCloseTo(47.3775, 3)
  })
  it('returns nothing for a HEIC file cut before its EXIF block', () => {
    const heic = fixture('exif.heic').slice(0, 200)
    expect(exifTime(heic)).toBe(0)
    expect(exifInfo(heic)).toBeNull()
  })
  it('does not take a JPEG for HEIF', () => {
    expect(isHeif(fixture('exif.jpg'))).toBe(false)
  })
})
