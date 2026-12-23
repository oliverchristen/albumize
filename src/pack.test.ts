import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { loadPacks, savePacks, unpack, pack, type Packed } from './pack'
import { metrics } from './test/factories'

const item = (i: number, over: Partial<Packed> = {}): [string, Packed] => [`IMG_${i}.jpg|1|${i}`, {
  width: i, height: 3, time: i, hasExifTime: true, metrics: metrics({ sharp: i, col: Array.from({ length: 48 }, (_, k) => k + i / 3) }), ml: true, shot: null, ...over,
}]
const emb = new Float32Array(512).fill(0.25), dino = new Float32Array(384).fill(-0.5)

describe('pack', () => {
  it('gives back what went in, with and without AI results', () => {
    const list = [item(1), item(2, { emb, aes: 5 }), item(3, { emb, dino, preciseTried: 7, faces: { faces: 1, closed: 0, half: 0, smile: 1 } })]
    expect(unpack(pack(list))).toEqual(list)
    // Storing one photo again must not store the numbers of all.
    expect(unpack(pack(list))[2][1].emb!.buffer.byteLength).toBe(512 * 4)
  })
  it('leaves out photos of another form', () => {
    expect(pack([item(1), item(2, { emb: new Float32Array(3) })]).keys).toEqual([item(1)[0]])
  })
  it('stores a folder in several records and replaces them', async () => {
    const all = async (now?: number) => { const out: [string, Packed][] = []; for await (const p of loadPacks('a', now)) out.push(...p); return out }
    const go = () => Promise.resolve(true)
    await savePacks('a', Array.from({ length: 2300 }, (_, i) => item(i)), go)
    expect((await all()).map(([k]) => k)).toEqual(Array.from({ length: 2300 }, (_, i) => item(i)[0]))
    await savePacks('a', [item(5)], go)
    expect(await all()).toEqual([item(5)])
    expect(await all(Date.now() + 31 * 86_400_000)).toEqual([])
  })
})
