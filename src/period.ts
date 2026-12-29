import { exifTime, isHeif } from './analysis/exif'
import { isImageFile } from './copies'
import { nameTime } from './nameTime'
import type { Source } from './components/drop'

/** Days as yyyy-mm-dd, both included; an empty day sets no limit. */
export interface Period { from: string; to: string }

/** A folder with at least this many photos may hold years: then the user can choose a period first. */
export const MANY = 1000

/** So many photos without a folder: chosen together in the media list of the Mac's file window. */
const MANY_LOOSE = 100

/** True when the user should choose a period before these photos open; `loose` is the limit for photos without a folder. */
export function askPeriod({ library, photos }: { library: boolean; photos: File[] }, loose = MANY_LOOSE): boolean {
  return photos.length > 0 && (library || photos.length >= MANY || (photos.length >= loose && !photos[0].webkitRelativePath))
}

/**
 * The photos of a folder picked in Safari or Firefox. The library of the Mac's Photos app is a folder too: only its
 * originals count, as it also holds previews and edited versions of the same photos.
 */
export function folderPhotos(files: File[]): { library: boolean; photos: File[] } {
  const library = files.some((f) => /\.photoslibrary\//i.test(f.webkitRelativePath))
  return { library, photos: files.filter((f) => isImageFile(f) && (!library || /\.photoslibrary\/(originals|masters)\//i.test(f.webkitRelativePath))) }
}

/** From this many photos on, a folder whose file names tell dates further apart than one trip also asks. */
const SOME = 100
const TRIP = 60 * 86_400_000

/** True when the user should choose a period before the photos of a folder open, told by their names alone. */
export function askPeriodFor(names: string[]): boolean {
  if (names.length >= MANY) return true
  if (names.length < SOME) return false
  let min = Infinity, max = -Infinity
  for (const name of names) {
    const x = nameTime(name, NaN)
    if (x !== null) { min = Math.min(min, x); max = Math.max(max, x) }
  }
  return max - min > TRIP
}

/**
 * When a photo of a folder was taken: the date in its name, else the date of the file; NaN when it cannot be read.
 * Its content stays unread, as that would download every photo of a folder that is only in the cloud.
 */
export async function foundAt({ handle }: Source): Promise<number> {
  try {
    return nameTime(handle.name, NaN) ?? (await handle.getFile!()).lastModified
  } catch {
    return NaN
  }
}

/** Enough for the EXIF block of nearly every photo. */
const HEAD = 128 * 1024
const PARALLEL = 16

/** When the photo was taken; without EXIF, the date of the file. */
export async function takenAt(file: File): Promise<number> {
  try {
    const head = await file.slice(0, HEAD).arrayBuffer()
    // HEIC can keep its EXIF block further back.
    return exifTime(head) || (isHeif(head) && file.size > HEAD && exifTime(await file.arrayBuffer())) || file.lastModified
  } catch {
    return file.lastModified
  }
}

/** Reads when the photos were taken, in their order; `onCount` gets the number read so far. Stops once `live` is false. */
export async function takenTimes<T>(files: T[], onCount: (n: number) => void, live: () => boolean, timeOf: (file: T) => Promise<number>): Promise<number[]> {
  const times: number[] = []
  let next = 0, done = 0, told = 0
  const work = async () => {
    while (next < files.length && live()) {
      const i = next++
      times[i] = await timeOf(files[i])
      done++
      if (performance.now() - told > 200) { told = performance.now(); onCount(done) }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, work))
  return times
}

/** The start of a day given as yyyy-mm-dd in local time, plus `days`; undefined for an empty or unfinished date. */
function day(s: string, days = 0): number | undefined {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s)
  return m ? new Date(+m[1], +m[2] - 1, +m[3] + days).getTime() : undefined
}

/** True when `time` is from the day `from` to the day `to`, both included; an empty day sets no limit. */
export function inPeriod(time: number, from: string, to: string): boolean {
  return time >= (day(from) ?? -Infinity) && time < (day(to, 1) ?? Infinity)
}
