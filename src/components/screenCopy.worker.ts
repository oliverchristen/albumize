// Makes a screen-sized JPEG of a photo, for the viewer. A 12-megapixel photo drawn at screen size made Chrome on
// Android decode and draw it tile by tile, which took seconds; a copy of screen size shows at once.

import { decodePhoto } from '../analysis/decode'

/**
 * `short` and `long`: the screen's sides in device pixels. `whole`: a photo that the browser cannot show itself (HEIC)
 * keeps its full size, as its copy also serves for zooming.
 */
export interface ScreenRequest { id: number; file: File; short: number; long: number; whole: boolean }
/** `converted`: the browser cannot show the original. */
export interface ScreenResponse { id: number; blob: Blob | null; converted: boolean }

const scope = self as unknown as { postMessage(msg: ScreenResponse): void; onmessage: ((e: MessageEvent<ScreenRequest>) => void) | null }

/** One photo at a time: each full decode needs much memory. */
let chain: Promise<void> = Promise.resolve()

async function copy({ file, short, long, whole }: ScreenRequest): Promise<Omit<ScreenResponse, 'id'>> {
  // Decoded with the orientation of the photo, so its size is the size as shown.
  let converted = false
  const full = await decodePhoto(file, undefined, () => { converted = true })
  try {
    // Large enough to fill the screen, upright or turned.
    const { width: w0, height: h0 } = full
    const fill = Math.max(Math.min(short / w0, long / h0), Math.min(long / w0, short / h0))
    if (fill >= 1 && !converted) return { blob: null, converted } // small enough as it is
    const s = converted && whole ? 1 : Math.min(1, fill)
    const w = Math.max(1, Math.round(full.width * s)), h = Math.max(1, Math.round(full.height * s))
    const small = await createImageBitmap(full, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
    const c = new OffscreenCanvas(w, h)
    c.getContext('2d')!.drawImage(small, 0, 0)
    small.close()
    return { blob: await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 }), converted }
  } finally {
    full.close()
  }
}

scope.onmessage = (e) => {
  chain = chain.then(async () => {
    let made: Omit<ScreenResponse, 'id'> = { blob: null, converted: false }
    try { made = await copy(e.data) } catch { /* the viewer shows the original */ }
    scope.postMessage({ id: e.data.id, ...made })
  })
}
