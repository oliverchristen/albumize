// Makes a screen-sized JPEG of a photo, for the viewer. A 12-megapixel photo drawn at screen size made Chrome on
// Android decode and draw it tile by tile, which took seconds; a copy of screen size shows at once.

import { decodePhoto } from '../analysis/decode'

/** `short` and `long`: the screen's sides in device pixels. */
export interface ScreenRequest { id: number; file: File; short: number; long: number }
export interface ScreenResponse { id: number; blob: Blob | null }

const scope = self as unknown as { postMessage(msg: ScreenResponse): void; onmessage: ((e: MessageEvent<ScreenRequest>) => void) | null }

/** One photo at a time: each full decode needs much memory. */
let chain: Promise<void> = Promise.resolve()

async function copy(file: File, short: number, long: number): Promise<Blob | null> {
  // Decoded with the orientation of the photo, so its size is the size as shown.
  const full = await decodePhoto(file)
  try {
    // Large enough to fill the screen, upright or turned.
    const { width: w0, height: h0 } = full
    const s = Math.max(Math.min(short / w0, long / h0), Math.min(long / w0, short / h0))
    if (s >= 1) return null // small enough as it is
    const w = Math.max(1, Math.round(full.width * s)), h = Math.max(1, Math.round(full.height * s))
    const small = await createImageBitmap(full, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
    const c = new OffscreenCanvas(w, h)
    c.getContext('2d')!.drawImage(small, 0, 0)
    small.close()
    return await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
  } finally {
    full.close()
  }
}

scope.onmessage = (e) => {
  const { id, file, short, long } = e.data
  chain = chain.then(async () => {
    let blob: Blob | null = null
    try { blob = await copy(file, short, long) } catch { /* the viewer shows the original */ }
    scope.postMessage({ id, blob })
  })
}
