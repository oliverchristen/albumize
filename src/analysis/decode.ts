import { decodeHeic } from './heic'
import { isHeic } from './problem'

const bytes = async (part: Blob) => String.fromCharCode(...new Uint8Array(await part.arrayBuffer()))

/**
 * Some Samsung phones save panoramas without the JPEG end marker, and `createImageBitmap` refuses them. Samsung's own
 * data at the end of the file (it closes with `SEFT`) shows that the photo is complete. A photo cut off by a stopped
 * copy lacks it, and stays refused: it would decode to a mostly grey picture.
 */
async function withEndMarker(blob: Blob): Promise<Blob | null> {
  if (await bytes(blob.slice(0, 3)) !== '\xff\xd8\xff' || await bytes(blob.slice(-4)) !== 'SEFT') return null
  return new Blob([blob, new Uint8Array([0xff, 0xd9])], { type: blob.type })
}

/**
 * `createImageBitmap`, which also takes Samsung panoramas without an end marker and, with the device's decoder, HEIC
 * (in full size, whatever the options). `onConverted`: the browser cannot show this file itself.
 */
export async function decodePhoto(blob: Blob, options?: ImageBitmapOptions, onConverted?: () => void): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, options)
  } catch (err) {
    if (isHeic(await blob.slice(0, 16).arrayBuffer())) {
      const bitmap = await decodeHeic(blob)
      onConverted?.()
      return bitmap
    }
    const complete = await withEndMarker(blob)
    if (!complete) throw err
    return createImageBitmap(complete, options)
  }
}
