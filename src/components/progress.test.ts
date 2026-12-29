import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import type { Pipeline } from '../pipeline'
import { progress } from './progress'

const t = ((key: string, values?: object) => (values ? `${key} ${JSON.stringify(values)}` : key)) as unknown as TFunction
const state = (done: number, wait: number, more: Partial<Pipeline>) => progress({
  photos: [...Array(done).fill({ status: 'ok' }), ...Array(wait).fill({ status: 'wait' })],
  finished: false, reading: false, totalKnown: true, total: done + wait, ready: done + wait, secondsLeft: null, paused: false, modelsLoading: () => false,
  ...more,
} as unknown as Pipeline, t)

describe('progress', () => {
  it('has an open end while the folder is read and the number of photos is not known', () => {
    const p = state(50, 0, { reading: true, totalKnown: false })
    expect(p).toMatchObject({ running: true, open: true, line: 'stats.progressReading', status: 'stats.found {"found":50,"done":50}' })
  })
  it('has an open end while a known folder is read and all its photos so far are analysed', () => {
    expect(state(50, 0, { reading: true, ready: 10 })).toMatchObject({ open: true, line: 'stats.progressReading', reading: 'stats.opening {"read":10,"all":50}' })
  })
  it('counts up to the total once it is known, also while files are still opened', () => {
    expect(state(20, 10, { reading: true, total: 80 })).toMatchObject({ open: false, pct: 25, line: 'stats.progress {"done":20,"all":80}' })
  })
  it('says that it is done only at the end', () => {
    expect(state(50, 0, { finished: true })).toMatchObject({ running: false, open: false, pct: 100, line: 'stats.done {"done":50}' })
  })
  it('does not count unreadable photos as analysed', () => {
    const photos = [{ status: 'ok' }, { status: 'err' }, { status: 'err' }] as Pipeline['photos']
    expect(state(3, 0, { finished: true, photos })).toMatchObject({ pct: 100, line: 'stats.done {"done":1}' })
    expect(state(2, 0, { finished: true, photos: photos.slice(1) })).toMatchObject({ pct: 100, line: 'stats.done {"done":0}' })
  })
})
