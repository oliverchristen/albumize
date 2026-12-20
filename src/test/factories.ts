import type { Metrics, OpenPhoto, Photo } from '../analysis/types'

let next = 1000

export function metrics(over: Partial<Metrics> = {}): Metrics {
  return {
    mean: 0.48, std: 0.2, hi: 0, lo: 0, sat: 0.35, colorful: 40, sharp: 500, comp: 0.8,
    hash: Array.from({ length: 64 }, (_, i) => (i * 7) % 3 === 0 ? 1 : 0),
    col: new Array(48).fill(100),
    ...over,
  }
}

/** A distinct random-looking hash, so photos are not similar to each other by default. */
export function hash(seed: number): number[] {
  let x = seed * 2654435761 >>> 0
  return Array.from({ length: 64 }, () => { x = (x * 1103515245 + 12345) >>> 0; return (x >>> 16) & 1 })
}

export function photo(over: Partial<Photo> & { m?: Partial<Metrics> } = {}): OpenPhoto {
  const id = over.id ?? next++
  const { m, ...rest } = over
  return {
    id, file: new File(['x'], `IMG_${id}.jpg`), key: `IMG_${id}.jpg`, name: `IMG_${id}.jpg`, status: 'ok',
    width: 4000, height: 3000, time: id * 3_600_000, hasExifTime: true,
    metrics: metrics({ hash: hash(id), col: new Array(48).fill(id % 200), ...m }),
    ...rest,
  } as OpenPhoto
}
