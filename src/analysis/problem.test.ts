import { describe, expect, it } from 'vitest'
import { decodeProblem } from './problem'

const data = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer

describe('decodeProblem', () => {
  it('tells an empty file', () => expect(decodeProblem(new ArrayBuffer(0))).toBe('empty'))
  it('knows image formats by their first bytes', () => {
    for (const head of ['\xff\xd8\xff\xe1', '\x89PNG\r\n', 'GIF89a', 'BM12', 'RIFF1234WEBPVP8 ', '\0\0\0\x1cftypavif\0\0\0\0']) {
      expect(decodeProblem(data(head))).toBe('broken')
    }
  })
  it('tells HEIC, whatever the file name says', () => expect(decodeProblem(data('\0\0\0\x18ftypheic\0\0\0\0'))).toBe('heic'))
  it('knows that Safari decodes HEIC', () => expect(decodeProblem(data('\0\0\0\x18ftypheic\0\0\0\0'), 'Version/26.0 Safari/605.1.15')).toBe('broken'))
  it('tells content that is no image', () => {
    expect(decodeProblem(new ArrayBuffer(4096))).toBe('unknown')
    expect(decodeProblem(data('<html>'))).toBe('unknown')
    expect(decodeProblem(data('\0\0\0\x18ftypmp42\0\0\0\0'))).toBe('unknown')
  })
})
