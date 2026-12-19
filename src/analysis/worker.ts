// Decodes one photo, measures it and makes a thumbnail. Runs as a Web Worker; the photo never leaves the device.
import { exifInfo, exifTime, jpegSize, type ShotInfo } from './exif'
import { analyze } from './metrics'

export interface WorkerRequest { id: number; file: File }
export type WorkerResponse =
  | { id: number; ok: true; width: number; height: number; time: number; shot: ShotInfo | null; thumb: Blob; bitmap: ImageBitmap; metrics: ReturnType<typeof analyze> }
  | { id: number; ok: false; error: string }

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
  try {
    const head = await file.slice(0, 262144).arrayBuffer()
    const size = jpegSize(head)
    let a: OffscreenCanvas, width: number, height: number
    if (size && Math.max(size.width, size.height) > 1024) {
      // Decode straight to the analysis size: much faster and lighter than decoding the full photo, above all on phones.
      ;({ width, height } = size)
      const s = 1024 / Math.max(width, height)
      const bmp = await createImageBitmap(file, { resizeWidth: Math.round(width * s), resizeHeight: Math.round(height * s), resizeQuality: 'high' })
      a = downscale(bmp, bmp.width, bmp.height, 1024)
      bmp.close()
    } else {
      const bmp = await createImageBitmap(file)
      width = bmp.width; height = bmp.height
      a = downscale(bmp, width, height, 1024)
      bmp.close()
    }
    const data = a.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, a.width, a.height).data
    const metrics = analyze(data, a.width, a.height)
    const thumb = await downscale(a, a.width, a.height, 360).convertToBlob({ type: 'image/jpeg', quality: 0.82 })
    const time = exifTime(head)
    let shot: ShotInfo | null = null
    try { shot = exifInfo(head) } catch { /* details are optional */ }
    const bitmap = a.transferToImageBitmap()
    const msg: WorkerResponse = { id, ok: true, width, height, time, shot, thumb, bitmap, metrics }
    scope.postMessage(msg, [bitmap])
  } catch (err) {
    const msg: WorkerResponse = { id, ok: false, error: err instanceof Error ? err.message : String(err) }
    scope.postMessage(msg)
  }
}
