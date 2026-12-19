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

/** Capture details for the viewer. Fields the camera did not write stay undefined. */
export interface ShotInfo {
  make?: string
  model?: string
  lens?: string
  /** f-number, such as 1.8 */
  aperture?: number
  /** seconds, such as 0.004 */
  exposure?: number
  iso?: number
  /** mm, and the 35 mm equivalent if written */
  focal?: number
  focal35?: number
  lat?: number
  lon?: number
}

/** Reads camera, lens, exposure and GPS position from a JPEG's EXIF block; null without EXIF. */
export function exifInfo(buf: ArrayBuffer): ShotInfo | null {
  try {
    const b = new DataView(buf)
    if (b.byteLength < 4 || b.getUint16(0) !== 0xffd8) return null
    let o = 2
    while (o < b.byteLength - 10) {
      const marker = b.getUint16(o), len = b.getUint16(o + 2)
      if (marker === 0xffe1 && b.getUint32(o + 4) === 0x45786966) return readTiff(b, o + 10)
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) break
      o += 2 + len
    }
  } catch {
    // damaged or truncated EXIF
  }
  return null
}

function readTiff(b: DataView, t: number): ShotInfo {
  const le = b.getUint16(t) === 0x4949
  const u16 = (p: number) => b.getUint16(p, le), u32 = (p: number) => b.getUint32(p, le)
  const entries = (p: number) => {
    const m = new Map<number, number>()
    const n = u16(p)
    for (let i = 0; i < n; i++) { const e = p + 2 + i * 12; m.set(u16(e), e) }
    return m
  }
  const count = (e: number) => u32(e + 4)
  const at = (e: number, size: number) => (count(e) * size <= 4 ? e + 8 : t + u32(e + 8))
  const text = (m: Map<number, number>, tag: number) => {
    const e = m.get(tag)
    if (e === undefined || u16(e + 2) !== 2) return undefined
    const p = at(e, 1)
    let s = ''
    for (let i = 0; i < count(e); i++) { const c = b.getUint8(p + i); if (!c) break; s += String.fromCharCode(c) }
    return s.trim() || undefined
  }
  const rational = (m: Map<number, number>, tag: number, i = 0) => {
    const e = m.get(tag)
    if (e === undefined) return undefined
    const p = at(e, 8) + i * 8
    const d = u32(p + 4)
    return d ? u32(p) / d : undefined
  }
  const short = (m: Map<number, number>, tag: number) => {
    const e = m.get(tag)
    if (e === undefined) return undefined
    return u16(e + 2) === 4 ? u32(e + 8) : u16(e + 8)
  }

  const ifd0 = entries(t + u32(t + 4))
  const info: ShotInfo = { make: text(ifd0, 0x010f), model: text(ifd0, 0x0110) }
  const ex = ifd0.get(0x8769)
  if (ex !== undefined) {
    const m = entries(t + u32(ex + 8))
    info.aperture = rational(m, 0x829d)
    info.exposure = rational(m, 0x829a)
    info.iso = short(m, 0x8827)
    info.focal = rational(m, 0x920a)
    info.focal35 = short(m, 0xa405) || undefined
    info.lens = text(m, 0xa434)
  }
  const gps = ifd0.get(0x8825)
  if (gps !== undefined) {
    const m = entries(t + u32(gps + 8))
    const deg = (tag: number) => {
      const d = rational(m, tag, 0), mi = rational(m, tag, 1), s = rational(m, tag, 2)
      return d === undefined ? undefined : d + (mi ?? 0) / 60 + (s ?? 0) / 3600
    }
    const lat = deg(0x0002), lon = deg(0x0004)
    if (lat !== undefined && lon !== undefined && (lat || lon)) {
      info.lat = text(m, 0x0001) === 'S' ? -lat : lat
      info.lon = text(m, 0x0003) === 'W' ? -lon : lon
    }
  }
  return info
}
