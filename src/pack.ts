// The results of a large folder in a few large records instead of one per photo. Reading 25,000 records takes the
// browser many seconds, whatever their size; reading 25 takes less than one. The records per photo (store.ts) stay
// the ones that count: they hold the thumbnails, which are read when they are first shown (see thumbs.ts).
import { dropRecords, readRecord, writeRecord, type Saved } from './store'

/** A photo's results without its thumbnail. */
export type Packed = Omit<Saved, 'thumb'>

/** Photos in one record. */
export const PACK_SIZE = 1000
/** Raised when the form of a record changes; records of another form are not read. */
const VERSION = 1
/** After this time a folder is read photo by photo once more, which marks its photos as used (see `loadPhotos`). */
const MAX_AGE = 30 * 86_400_000

const HASH = 64, COL = 48, EMB = 512, DINO = 384

type Row = Omit<Packed, 'metrics' | 'emb' | 'dino'> & { metrics: Omit<Packed['metrics'], 'hash' | 'col'>; emb: boolean; dino: boolean }
interface Pack { v: number; at: number; keys: string[]; rows: Row[]; hash: Uint8Array; col: Float64Array; emb: Float32Array; dino: Float32Array }

/** Numbers in one long list for all photos: the browser stores and reads that far faster than a list per photo. */
export function pack(items: [string, Packed][], at = Date.now()): Pack {
  const fits = items.filter(([, s]) => s.metrics.hash.length === HASH && s.metrics.col.length === COL
    && (s.emb?.length ?? EMB) === EMB && (s.dino?.length ?? DINO) === DINO)
  const n = fits.length
  const out: Pack = {
    v: VERSION, at, keys: fits.map(([k]) => k), rows: [],
    hash: new Uint8Array(n * HASH), col: new Float64Array(n * COL), emb: new Float32Array(n * EMB), dino: new Float32Array(n * DINO),
  }
  fits.forEach(([, { metrics: { hash, col, ...metrics }, emb, dino, ...rest }], i) => {
    out.hash.set(hash, i * HASH)
    out.col.set(col, i * COL)
    if (emb) out.emb.set(emb, i * EMB)
    if (dino) out.dino.set(dino, i * DINO)
    out.rows.push({ ...rest, metrics, emb: !!emb, dino: !!dino })
  })
  return out
}

export function unpack(p: Pack): [string, Packed][] {
  // Copies, not views: a view keeps the numbers of all photos in memory, and storing it again would store them all.
  const part = <T extends Uint8Array | Float32Array | Float64Array>(list: T, i: number, size: number) => list.slice(i * size, (i + 1) * size) as T
  return p.rows.map(({ metrics, emb, dino, ...rest }, i) => [p.keys[i], {
    ...rest,
    metrics: { ...metrics, hash: Array.from(part(p.hash, i, HASH)), col: Array.from(part(p.col, i, COL)) },
    ...(emb ? { emb: part(p.emb, i, EMB) } : {}), ...(dino ? { dino: part(p.dino, i, DINO) } : {}),
  }])
}

/** Fixed width, so the records of a folder stand in order. */
const nameOf = (folder: string, i: number) => `pack:${folder}:${String(i).padStart(4, '0')}`

/** Reads a folder's results, one record after the other; ends at once when there are none. Never throws. */
export async function* loadPacks(folder: string, now = Date.now()): AsyncGenerator<[string, Packed][]> {
  for (let i = 0; ; i++) {
    const p = await readRecord<Pack>(nameOf(folder, i))
    if (!p || p.v !== VERSION || p.at < now - MAX_AGE) return
    yield unpack(p)
  }
}

/** Writes a folder's results anew. `pause` runs between the records; it returns false when the rest has no more use. */
export async function savePacks(folder: string, items: [string, Packed][], pause: () => Promise<boolean>): Promise<void> {
  await dropPacks(folder)
  for (let i = 0; i * PACK_SIZE < items.length; i++) {
    if (!await pause() || !await writeRecord(nameOf(folder, i), pack(items.slice(i * PACK_SIZE, (i + 1) * PACK_SIZE)))) return
  }
}

export const dropPacks = (folder: string) => dropRecords(`pack:${folder}:`)
