import type { Problem } from './types'

/** The first bytes of the image formats that Albumize takes. */
const SIGNATURES: [offset: number, bytes: string][] = [
  [0, '\xff\xd8\xff'], [0, '\x89PNG'], [0, 'GIF8'], [0, 'BM'], [8, 'WEBP'],
]

/** The brands of HEIC and HEIF; other files with an `ftyp` box are mostly videos. */
const HEIC = /^[^]{4}ftyp(hei[cmsx]|hev[cmsx]|mif1|msf1)/

const headOf = (data: ArrayBuffer) => String.fromCharCode(...new Uint8Array(data, 0, Math.min(16, data.byteLength)))

/** True for HEIC and HEIF, by the first bytes. */
export const isHeic = (data: ArrayBuffer) => HEIC.test(headOf(data))

/**
 * Why a file that could be read did not decode, from its content: the file name often tells nothing (a HEIC photo named
 * .jpg, or a file full of zeros after a failed copy). Safari decodes HEIC, so there such a file is damaged.
 */
export function decodeProblem(data: ArrayBuffer, ua = navigator.userAgent): Problem {
  if (!data.byteLength) return 'empty'
  const head = headOf(data)
  if (SIGNATURES.some(([at, bytes]) => head.startsWith(bytes, at)) || head.startsWith('ftypavi', 4)) return 'broken'
  if (!HEIC.test(head)) return 'unknown'
  return /Safari\//.test(ua) && !/Chrom|Android/.test(ua) ? 'broken' : 'heic'
}
