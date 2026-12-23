// Decodes one photo, measures it and makes a thumbnail. Runs as a Web Worker; the photo never leaves the device.
import { decodePhoto } from './decode'
import { exifInfo, exifTime, jpegSize, type ShotInfo } from './exif'
import { analyze } from './metrics'
import { decodeProblem } from './problem'
import type { Problem } from './types'

export interface WorkerRequest { id: number; file: File }
/** Milliseconds per step, for the pace shown while working. */
export interface Steps { read: number; decode: number; measure: number; thumb: number }
export type WorkerResponse =
  | { id: number; ok: true; width: number; height: number; time: number; shot: ShotInfo | null; thumb: Blob; bitmap: ImageBitmap; metrics: ReturnType<typeof analyze>; steps: Steps }
  | { id: number; ok: false; problem: Problem; error: string }

/** Halves the image step by step (sharper than one big downscale), then scales to `target` on the long side. */
function downscale(src: CanvasImageSource, w: number, h: number, target: number): OffscreenCanvas {
  let cur: CanvasImageSource = src, cw = w, ch = h
  while (Math.max(cw, ch) / 2 >= target) {
    const nw = Math.max(1, cw >> 1), nh = Math.max(1, ch >> 1)
    const c = new OffscreenCanvas(nw, nh)
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(cur, 0, 0, nw, nh)
    cur = c; cw = nw; ch = nh
  }
  const s = Math.min(1, target / Math.max(cw, ch))
  const c = new OffscreenCanvas(Math.max(1, Math.round(cw * s)), Math.max(1, Math.round(ch * s)))
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(cur, 0, 0, c.width, c.height)
  return c
}

const scope = self as unknown as { postMessage(msg: WorkerResponse, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null }

scope.onmessage = async (e) => {
  const { id, file } = e.data
  // Where the work is when it fails tells why (see `Problem`).
  let whole: ArrayBuffer | undefined, decoded = false
  try {
    // The whole file first, then decoding from memory: so the time to read the file shows apart from decoding.
    const tr = performance.now()
    whole = await file.arrayBuffer()
    const t0 = performance.now()
    const head = whole.slice(0, 262144)
    const blob = new Blob([whole], { type: file.type })
    const size = jpegSize(head)
    let a: OffscreenCanvas, width: number, height: number
    if (size && Math.max(size.width, size.height) > 1024) {
      // Decode straight to the analysis size: much faster and lighter than decoding the full photo, above all on phones.
      ;({ width, height } = size)
      const s = 1024 / Math.max(width, height)
      const bmp = await decodePhoto(blob, { resizeWidth: Math.round(width * s), resizeHeight: Math.round(height * s), resizeQuality: 'high' })
      a = downscale(bmp, bmp.width, bmp.height, 1024)
      bmp.close()
    } else {
      const bmp = await decodePhoto(blob)
      width = bmp.width; height = bmp.height
      a = downscale(bmp, width, height, 1024)
      bmp.close()
    }
    decoded = true
    const t1 = performance.now()
    const data = a.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, a.width, a.height).data
    const metrics = analyze(data, a.width, a.height)
    const t2 = performance.now()
    const thumb = await downscale(a, a.width, a.height, 360).convertToBlob({ type: 'image/jpeg', quality: 0.82 })
    const steps: Steps = { read: t0 - tr, decode: t1 - t0, measure: t2 - t1, thumb: performance.now() - t2 }
    // HEIC can keep its EXIF block after the first 256 KB: so from the whole file.
    const time = exifTime(whole)
    let shot: ShotInfo | null = null
    try { shot = exifInfo(whole) } catch { /* details are optional */ }
    const bitmap = a.transferToImageBitmap()
    const msg: WorkerResponse = { id, ok: true, width, height, time, shot, thumb, bitmap, metrics, steps }
    scope.postMessage(msg, [bitmap])
  } catch (err) {
    const problem = !whole ? 'access' : decoded ? 'stopped' : decodeProblem(whole)
    const msg: WorkerResponse = { id, ok: false, problem, error: err instanceof Error ? err.message : String(err) }
    scope.postMessage(msg)
  }
}
