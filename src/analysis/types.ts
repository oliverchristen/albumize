import type { ShotInfo } from './exif'
import type { Source } from '../components/drop'
/** Measurements of one photo, computed in the analysis worker from a downscaled copy (long side 1024 px). */
/** Raised when a measurement changes, so that saved results are measured again. */
export const METRICS_VERSION = 4

export interface Metrics {
  /** `METRICS_VERSION` at the time of measuring (missing: version 1). */
  v?: number
  /** Mean luminance, 0..1. */
  mean: number
  /** Standard deviation of luminance (global contrast), 0..1. */
  std: number
  /** Share of blown-out highlights. */
  hi: number
  /** Share of crushed shadows. */
  lo: number
  /** Mean HSV saturation, 0..1. */
  sat: number
  /** Hasler and Süsstrunk colourfulness. */
  colorful: number
  /** Laplacian variance of the sharpest tiles: the subject's sharpness, even with a blurred background. */
  sharp: number
  /** 0..1, how close the centre of detail lies to a rule-of-thirds point or the centre. */
  comp: number
  /** 64-bit difference hash (dHash) as 0/1 values. */
  hash: number[]
  /** Mean colour of a 4 x 4 grid, RGB, 48 values. */
  col: number[]
}

export interface FaceInfo {
  /** Faces large enough to matter (not people far in the background). */
  faces: number
  /** Faces with both eyes closed. */
  closed: number
  /** Faces with both eyes half closed, without a laugh (missing in results saved before it was measured). */
  half?: number
  /** Faces with the mouth open mid-speech, without a laugh. */
  talking?: number
  /** Faces that look or turn far to the side. */
  away?: number
  /** Mean smile, 0..1. */
  smile: number
}

/**
 * Why a photo could not be analysed, as far as the code can tell: the file is empty, cannot be opened or read, is HEIC
 * and neither the browser nor the device's decoder reads it, is an image that does not decode, has the content of no known image format, or
 * the analysis of it stopped (crash or no answer).
 */
export type Problem = 'empty' | 'access' | 'heic' | 'broken' | 'unknown' | 'stopped'

export type PhotoStatus = 'wait' | 'run' | 'ok' | 'err'

export interface Photo {
  id: number
  /**
   * The photo file. Missing for a photo shown from storage when "Pick up where you left off" opens a folder: the
   * overview shows at once, and the file comes once the folder has been read (see `Pipeline.restoreSaved`).
   */
  file?: File
  /** Where the photo is in a folder: a photo shown from storage opens its file from here when needed (see photoFile.ts). */
  source?: Source
  /** Identifies the file across visits (see `photoKey`). */
  key: string
  /** Path inside the chosen folder, or the file name. */
  name: string
  status: PhotoStatus
  /**
   * Shown with the results of an earlier visit while it is analysed again (a newer measure, or another accuracy), so
   * picking up a folder shows it at once.
   */
  stale?: boolean
  /** Set when `status` is 'err'. */
  problem?: Problem
  width: number
  height: number
  /** Capture time in ms (EXIF), or the file's modification time when there is none. */
  time: number
  hasExifTime: boolean
  /** Small JPEG for the overview; see `thumbUrl` in thumbs.ts. */
  thumb?: Blob
  metrics?: Metrics
  /** Normalised CLIP image embedding (512 values). */
  emb?: Float32Array
  /** Normalised DINOv2 features (384 values), precise mode only: the better measure for similar photos. */
  dino?: Float32Array
  /** LAION aesthetic score, roughly 1..10. */
  aes?: number
  faces?: FaceInfo
  /** Capture details (EXIF), read during the analysis; null when the photo has none, undefined when not read yet. */
  shot?: ShotInfo | null
}

/** True when the photo has results to show: analysed, or with earlier results while analysed again. */
export const hasResult = (p: Photo) => p.status === 'ok' || (!!p.stale && p.status !== 'err')

/** A photo whose file is there (see `Photo.file`). */
export type OpenPhoto = Photo & { file: File }
export const hasFile = (p: Photo): p is OpenPhoto => p.file !== undefined
/** A photo whose file is there or can be opened. */
export const canOpen = (p: Photo) => p.file !== undefined || p.source !== undefined

