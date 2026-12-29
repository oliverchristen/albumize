// Reads HEIC photos where the browser itself does not (all but Safari): takes the HEVC data out of the file and hands it
// to the device's own video decoder (WebCodecs). Albumize ships no HEVC decoder.

/** What it takes to decode and show a HEIC photo. */
export interface Heic {
  /** Size before the turns in `turn`. */
  width: number
  height: number
  /** The photo is cut into tiles (iPhone: 512 px); a photo in one piece is a single tile. */
  cols: number
  tileWidth: number
  tileHeight: number
  tiles: Uint8Array[]
  /** WebCodecs name of the format, and the decoder settings from the file (`hvcC`). */
  codec: string
  config: Uint8Array
  /** To show the photo upright, in this order: quarter turns to the left, or a mirroring. */
  turn: ({ left: number } | { mirror: 'x' | 'y' })[]
}

interface Box { type: string; start: number; end: number }

/** The biggest photo taken apart (200 megapixels come in 768 tiles). */
const MAX_TILES = 2048

/** Takes a HEIC file apart (ISO/IEC 23008-12). Throws when it is none or uses parts not known here. */
export function parseHeic(buf: ArrayBuffer): Heic {
  const v = new DataView(buf), bytes = new Uint8Array(buf)
  const uint = (at: number, size: number) => (size === 0 ? 0 : size === 1 ? v.getUint8(at) : size === 2 ? v.getUint16(at) : size === 4 ? v.getUint32(at) : Number(v.getBigUint64(at)))
  const text = (at: number) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3))
  const boxes = (from: number, end: number): Box[] => {
    const list: Box[] = []
    for (let at = from; at + 8 <= end;) {
      let size = v.getUint32(at), head = 8
      if (size === 1) { size = uint(at + 8, 8); head = 16 } else if (size === 0) size = end - at
      if (size < head) break
      list.push({ type: text(at + 4), start: at + head, end: Math.min(end, at + size) })
      at += size
    }
    return list
  }
  const need = (list: Box[], type: string): Box => {
    const box = list.find((b) => b.type === type)
    if (!box) throw new Error(`HEIC without ${type}`)
    return box
  }
  const meta = need(boxes(0, buf.byteLength), 'meta')
  const parts = boxes(meta.start + 4, meta.end)

  const pitm = need(parts, 'pitm').start
  const primary = uint(pitm + 4, v.getUint8(pitm) ? 4 : 2)

  const types = new Map<number, string>()
  const iinf = need(parts, 'iinf')
  for (const b of boxes(iinf.start + (v.getUint8(iinf.start) ? 8 : 6), iinf.end)) {
    const version = v.getUint8(b.start), size = version === 2 ? 2 : 4
    if (b.type === 'infe' && version >= 2) types.set(uint(b.start + 4, size), text(b.start + 4 + size + 2))
  }

  // Where the data of each item is, in one or more pieces.
  const places = new Map<number, [start: number, size: number][]>()
  {
    let at = need(parts, 'iloc').start
    const version = v.getUint8(at)
    const take = (size: number) => { const n = uint(at, size); at += size; return n }
    at += 4
    const a = take(1), b = take(1)
    const id = version < 2 ? 2 : 4
    for (let n = take(id); n > 0; n--) {
      const item = take(id)
      // 0: from the start of the file, 1: from the start of the `idat` box.
      const from = version ? take(2) & 15 : 0
      at += 2
      const base = take(b >> 4) + (from === 1 ? need(parts, 'idat').start : 0)
      const list: [number, number][] = []
      for (let k = take(2); k > 0; k--) {
        if (version) at += b & 15
        const start = base + take(a >> 4)
        list.push([start, take(a & 15)])
      }
      if (from < 2) places.set(item, list)
    }
  }
  const data = (item: number): Uint8Array => {
    const pieces = (places.get(item) ?? []).map(([start, size]) => bytes.subarray(start, start + size))
    if (!pieces.length || pieces.some((p, i) => p.length !== places.get(item)![i][1])) throw new Error('HEIC cut off')
    if (pieces.length === 1) return pieces[0]
    const all = new Uint8Array(pieces.reduce((n, p) => n + p.length, 0))
    let at = 0
    for (const p of pieces) { all.set(p, at); at += p.length }
    return all
  }

  const iprp = need(parts, 'iprp')
  const inside = boxes(iprp.start, iprp.end)
  const ipco = need(inside, 'ipco')
  const all = boxes(ipco.start, ipco.end)
  const props = new Map<number, Box[]>()
  for (const b of inside) {
    if (b.type !== 'ipma') continue
    const size = v.getUint8(b.start) ? 4 : 2, wide = v.getUint8(b.start + 3) & 1
    let at = b.start + 8
    for (let n = v.getUint32(b.start + 4); n > 0; n--) {
      const item = uint(at, size)
      at += size
      const list: Box[] = []
      for (let k = v.getUint8(at++); k > 0; k--) {
        const i = wide ? v.getUint16(at) & 0x7fff : v.getUint8(at) & 0x7f
        at += wide ? 2 : 1
        if (all[i - 1]) list.push(all[i - 1])
      }
      props.set(item, list)
    }
  }
  const sizeOf = (item: number) => { const { start } = need(props.get(item) ?? [], 'ispe'); return [v.getUint32(start + 4), v.getUint32(start + 8)] }

  let [width, height] = sizeOf(primary)
  let items = [primary], cols = 1
  if (types.get(primary) === 'grid') {
    const g = data(primary), gv = new DataView(g.buffer, g.byteOffset, g.byteLength), big = g[1] & 1
    cols = g[3] + 1
    width = big ? gv.getUint32(4) : gv.getUint16(4)
    height = big ? gv.getUint32(8) : gv.getUint16(6)
    const iref = need(parts, 'iref'), size = v.getUint8(iref.start) ? 4 : 2
    const link = boxes(iref.start + 4, iref.end).find((b) => b.type === 'dimg' && uint(b.start, size) === primary)
    const count = link ? v.getUint16(link.start + size) : 0
    if (!link || count !== cols * (g[2] + 1) || count > MAX_TILES) throw new Error('HEIC with an unknown grid')
    items = Array.from({ length: count }, (_, i) => uint(link.start + size + 2 + i * size, size))
  }
  if (items.some((i) => types.get(i) !== 'hvc1')) throw new Error(`HEIC made of ${types.get(items[0])}`)
  const [tileWidth, tileHeight] = sizeOf(items[0])
  const hvcC = need(props.get(items[0]) ?? [], 'hvcC')
  const config = bytes.slice(hvcC.start, hvcC.end)
  const turn: Heic['turn'] = []
  for (const b of props.get(primary) ?? []) {
    if (b.type === 'irot') turn.push({ left: v.getUint8(b.start) & 3 })
    else if (b.type === 'imir') turn.push({ mirror: v.getUint8(b.start) & 1 ? 'x' : 'y' })
  }
  return { width, height, cols, tileWidth, tileHeight, tiles: items.map(data), codec: codecName(config), config, turn }
}

/** The format's name for WebCodecs, such as `hvc1.3.E.L90.B0` (ISO/IEC 14496-15, annex E). */
function codecName(hvcC: Uint8Array): string {
  const space = ['', 'A', 'B', 'C'][hvcC[1] >> 6], tier = hvcC[1] & 32 ? 'H' : 'L'
  const flags = new DataView(hvcC.buffer).getUint32(2)
  let turned = 0
  for (let i = 0; i < 32; i++) if (flags & (1 << i)) turned |= 1 << (31 - i)
  const hex = (n: number) => n.toString(16).toUpperCase()
  const limits = [...hvcC.subarray(6, 12)]
  while (limits.length && !limits[limits.length - 1]) limits.pop()
  return ['hvc1', space + (hvcC[1] & 31), hex(turned >>> 0), tier + hvcC[12], ...limits.map(hex)].join('.')
}

/** Decoders at work at the same time, in all workers: graphics cards allow only a few. */
const AT_ONCE = 4
/** A decoder without an answer for this long has broken down. */
const TIMEOUT = 15_000
let turnNo = Math.floor(Math.random() * AT_ONCE)

/** Decodes a HEIC photo with the device's HEVC decoder, upright. Throws where there is none. */
export async function decodeHeic(blob: Blob): Promise<ImageBitmap> {
  if (typeof VideoDecoder === 'undefined') throw new Error('No video decoder for HEIC')
  const h = parseHeic(await blob.arrayBuffer())
  const config: VideoDecoderConfig = { codec: h.codec, codedWidth: h.tileWidth, codedHeight: h.tileHeight, description: h.config }
  if (!(await VideoDecoder.isConfigSupported(config)).supported) throw new Error(`No decoder for ${h.codec}`)
  return navigator.locks.request(`albumize-heic-${turnNo++ % AT_ONCE}`, async () => {
    // Once more after a failure: another page may just have used the decoder.
    const full = await decodeTiles(h, config).catch(() => decodeTiles(h, config))
    return upright(full, h.turn)
  })
}

async function decodeTiles(h: Heic, config: VideoDecoderConfig): Promise<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(h.width, h.height), g = canvas.getContext('2d')!
  let done = 0, timer: ReturnType<typeof setTimeout> | undefined
  let decoder: VideoDecoder | undefined
  try {
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('The HEIC decoder does not answer')), TIMEOUT)
      decoder = new VideoDecoder({
        output(frame) {
          const i = frame.timestamp
          g.drawImage(frame, (i % h.cols) * h.tileWidth, Math.floor(i / h.cols) * h.tileHeight, h.tileWidth, h.tileHeight)
          frame.close()
          done++
        },
        error: reject,
      })
      decoder.configure(config)
      h.tiles.forEach((data, i) => decoder!.decode(new EncodedVideoChunk({ type: 'key', timestamp: i, data })))
      decoder.flush().then(resolve, reject)
    })
  } finally {
    clearTimeout(timer)
    if (decoder && decoder.state !== 'closed') decoder.close()
  }
  if (done !== h.tiles.length) throw new Error(`Only ${done} of ${h.tiles.length} HEIC tiles decoded`)
  return canvas
}

function upright(full: OffscreenCanvas, turn: Heic['turn']): ImageBitmap {
  if (!turn.length) return full.transferToImageBitmap()
  const { width: w, height: h } = full
  const side = turn.reduce((n, t) => n + ('left' in t ? t.left : 0), 0) % 2 === 1
  const out = new OffscreenCanvas(side ? h : w, side ? w : h), g = out.getContext('2d')!
  g.translate(out.width / 2, out.height / 2)
  // The canvas applies the last one first.
  for (const t of [...turn].reverse()) {
    if ('left' in t) g.rotate(-t.left * Math.PI / 2)
    else g.scale(t.mirror === 'x' ? -1 : 1, t.mirror === 'y' ? -1 : 1)
  }
  g.drawImage(full, -w / 2, -h / 2)
  return out.transferToImageBitmap()
}
