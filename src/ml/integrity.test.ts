import { describe, expect, it } from 'vitest'
import { CLIP_REVISION, IntegrityError, modelFile, sha256, verifiedFetch } from './integrity'

const url = (file: string, rev = CLIP_REVISION) => `https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/${rev}/${file}`
const body = '{"a":1}'
const served = (text: string): typeof fetch => async () => new Response(text, { status: 200 })

describe('modelFile', () => {
  it('accepts only the fixed commit', () => {
    expect(modelFile(url('onnx/vision_model_quantized.onnx'))).toEqual({ model: 'Xenova/clip-vit-base-patch32', file: 'onnx/vision_model_quantized.onnx' })
    expect(modelFile('https://huggingface.co/onnx-community/dinov2-small/resolve/8b1f705a3a7f6f062f6bdd21986c1583d3ef105d/config.json')?.file).toBe('config.json')
    expect(modelFile(url('config.json', 'main'))).toBeNull()
    expect(modelFile('https://huggingface.co/other/model/resolve/x/config.json')).toBeNull()
  })
})

describe('verifiedFetch', () => {
  it('passes a file with the right sum and rejects a changed one', async () => {
    const { CLIP_FILES } = await import('./integrity')
    CLIP_FILES['test.json'] = await sha256(new TextEncoder().encode(body))
    expect(await (await verifiedFetch(served(body))(url('test.json'))).text()).toBe(body)
    await expect((await verifiedFetch(served('{"a":2}'))(url('test.json'))).text()).rejects.toBeInstanceOf(IntegrityError)
  })
  it('checks a file whose length is missing or too small', async () => {
    const { CLIP_FILES } = await import('./integrity')
    CLIP_FILES['test.json'] = await sha256(new TextEncoder().encode(body))
    const parts = (length?: string): typeof fetch => async () => new Response(new ReadableStream({
      start(c) { for (const ch of body) c.enqueue(new TextEncoder().encode(ch)); c.close() },
    }), { headers: length ? { 'Content-Length': length } : {} })
    for (const length of [undefined, '3', '7', '20']) expect(await (await verifiedFetch(parts(length))(url('test.json'))).text()).toBe(body)
  })
  it('answers 404 for unknown files and other commits without asking the server', async () => {
    let asked = 0
    const f = verifiedFetch(async () => { asked++; return new Response(body) })
    expect((await f(url('evil.onnx'))).status).toBe(404)
    expect((await f(url('config.json', 'main'))).status).toBe(404)
    expect(asked).toBe(0)
  })
  it('leaves other hosts alone', async () => {
    expect(await (await verifiedFetch(served('x'))('https://example.org/a')).text()).toBe('x')
  })
})
