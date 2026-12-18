/**
 * Reads the capture time (DateTimeOriginal, else DateTime) from a JPEG's EXIF block.
 * Returns local time in ms, or 0 when the file has none.
 */
export function exifTime(buf: ArrayBuffer): number {
  try {
    const b = new DataView(buf)
    if (b.byteLength < 4 || b.getUint16(0) !== 0xffd8) return 0
    let o = 2
    while (o < b.byteLength - 10) {
      const marker = b.getUint16(o), len = b.getUint16(o + 2)
      if (marker === 0xffe1 && b.getUint32(o + 4) === 0x45786966) {
        const t = o + 10
        const le = b.getUint16(t) === 0x4949
        const u16 = (p: number) => b.getUint16(p, le), u32 = (p: number) => b.getUint32(p, le)
        const find = (p: number, tag: number) => {
          const k = u16(p)
          for (let i = 0; i < k; i++) { const e = p + 2 + i * 12; if (u16(e) === tag) return e }
          return 0
        }
        const ifd0 = t + u32(t + 4)
        let entry = 0
        const exifIfd = find(ifd0, 0x8769)
        if (exifIfd) entry = find(t + u32(exifIfd + 8), 0x9003)
        if (!entry) entry = find(ifd0, 0x0132)
        if (!entry) return 0
        const p = t + u32(entry + 8)
        let s = ''
        for (let i = 0; i < 19; i++) s += String.fromCharCode(b.getUint8(p + i))
        return parseExifDate(s)
      }
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break
      o += 2 + len
    }
  } catch {
    // damaged or truncated EXIF: no time
  }
  return 0
}

export function parseExifDate(s: string): number {
  const m = s.match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/)
  if (!m || m[1] === '0000') return 0
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime()
}

/**
 * Pixel size of a JPEG as displayed (EXIF orientation applied), read from its header; null if unknown.
 * Lets the worker decode straight to a small size instead of decoding all 12 megapixels first.
 */
export function jpegSize(buf: ArrayBuffer): { width: number; height: number } | null {
  try {
    const b = new DataView(buf)
    if (b.byteLength < 4 || b.getUint16(0) !== 0xffd8) return null
    let o = 2, orientation = 1
    while (o < b.byteLength - 9) {
      const marker = b.getUint16(o), len = b.getUint16(o + 2)
      if ((marker & 0xff00) !== 0xff00) return null
      if (marker === 0xffe1 && b.getUint32(o + 4) === 0x45786966) orientation = exifOrientation(b, o + 10)
      // SOF0..SOF15 except DHT (C4), JPG (C8) and DAC (CC)
      if (marker >= 0xffc0 && marker <= 0xffcf && marker !== 0xffc4 && marker !== 0xffc8 && marker !== 0xffcc) {
        const height = b.getUint16(o + 5), width = b.getUint16(o + 7)
        return orientation >= 5 ? { width: height, height: width } : { width, height }
      }
      if (marker === 0xffda) return null
      o += 2 + len
    }
  } catch {
    // truncated header
  }
  return null
}

function exifOrientation(b: DataView, t: number): number {
  const le = b.getUint16(t) === 0x4949
  const ifd0 = t + b.getUint32(t + 4, le)
  const n = b.getUint16(ifd0, le)
  for (let i = 0; i < n; i++) {
    const e = ifd0 + 2 + i * 12
    if (b.getUint16(e, le) === 0x0112) return b.getUint16(e + 8, le)
  }
  return 1
}
