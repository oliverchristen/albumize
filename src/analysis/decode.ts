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

/** `createImageBitmap`, which also takes Samsung panoramas without an end marker. */
export async function decodePhoto(blob: Blob, options?: ImageBitmapOptions): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, options)
  } catch (err) {
    const complete = await withEndMarker(blob)
    if (!complete) throw err
    return createImageBitmap(complete, options)
  }
}
