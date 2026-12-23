import { afterEach, describe, expect, it, vi } from 'vitest'
import { decodePhoto } from './decode'

const JPEG = '\xff\xd8\xff\xe1 image data'
const SAMSUNG_END = 'SEFH....SEFT'
const END_MARKER = '\xff\xd9'

const photo = (text: string) => new Blob([Uint8Array.from(text, (c) => c.charCodeAt(0))], { type: 'image/jpeg' })
const text = async (blob: Blob) => String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))

const bitmap = {} as ImageBitmap
const refused = new DOMException('The source image could not be decoded.', 'InvalidStateError')

/** Like Chrome: refuses a JPEG without an end marker. */
function browser() {
  const decode = vi.fn(async (blob: Blob, _options?: ImageBitmapOptions) => {
    if (!(await text(blob)).includes(END_MARKER)) throw refused
    return bitmap
  })
  vi.stubGlobal('createImageBitmap', decode)
  return decode
}

describe('decodePhoto', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('decodes a photo as it is', async () => {
    const decode = browser(), whole = photo(JPEG + END_MARKER)
    expect(await decodePhoto(whole)).toBe(bitmap)
    expect(decode.mock.calls.map(([blob]) => blob)).toEqual([whole])
  })
  it('decodes a Samsung panorama without an end marker, with the same options', async () => {
    const decode = browser(), options = { resizeWidth: 1024 }
    expect(await decodePhoto(photo(JPEG + SAMSUNG_END), options)).toBe(bitmap)
    const [blob, used] = decode.mock.lastCall!
    expect(await text(blob)).toBe(JPEG + SAMSUNG_END + END_MARKER)
    expect(blob.type).toBe('image/jpeg')
    expect(used).toBe(options)
  })
  it('refuses a cut-off photo, which would show grey', async () => {
    const decode = browser()
    await expect(decodePhoto(photo(JPEG))).rejects.toBe(refused)
    expect(decode).toHaveBeenCalledOnce()
  })
  it('refuses other content that ends like a Samsung photo', async () => {
    browser()
    await expect(decodePhoto(photo('\0\0\0\x18ftypmp42' + SAMSUNG_END))).rejects.toBe(refused)
  })
})
