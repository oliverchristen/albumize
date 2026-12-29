import { describe, expect, it } from 'vitest'
import { askPeriod, askPeriodFor, folderPhotos, foundAt, inPeriod, takenAt, takenTimes } from './period'

const at = (path: string, lastModified = 0) => {
  const f = new File(['x'], path.split('/').pop()!, { lastModified })
  Object.defineProperty(f, 'webkitRelativePath', { value: path })
  return f
}

describe('folderPhotos', () => {
  it('takes only the originals of a Photos library', () => {
    const { library, photos } = folderPhotos([
      at('Fotos.photoslibrary/originals/0/A.heic'), at('Fotos.photoslibrary/originals/0/A.mov'), at('Fotos.photoslibrary/resources/derivatives/0/A_1.jpeg'), at('Fotos.photoslibrary/database/Photos.sqlite'),
    ])
    expect(library).toBe(true)
    expect(photos.map((f) => f.name)).toEqual(['A.heic'])
  })
  it('takes all photos of another folder', () => {
    const { library, photos } = folderPhotos([at('Trip/a.jpg'), at('Trip/originals/b.jpg'), at('Trip/notes.txt')])
    expect(library).toBe(false)
    expect(photos).toHaveLength(2)
  })
})

describe('askPeriod', () => {
  const many = (n: number, dir: string) => ({ library: false, photos: Array.from({ length: n }, (_, i) => at(dir ? `${dir}/${i}.jpg` : '', i)) })
  it('asks for a library, a very large folder and many photos without a folder', () => {
    expect(askPeriod({ library: true, photos: [at('a.jpg')] })).toBe(true)
    expect(askPeriod(many(1000, 'Trip'))).toBe(true)
    expect(askPeriod(many(100, ''))).toBe(true)
  })
  it('does not ask for a normal folder, a few photos or none', () => {
    expect(askPeriod(many(999, 'Trip'))).toBe(false)
    expect(askPeriod(many(99, ''))).toBe(false)
    expect(askPeriod({ library: true, photos: [] })).toBe(false)
  })
})

describe('inPeriod', () => {
  const t = new Date(2026, 6, 14, 18, 30).getTime()
  it('includes the first and the last day', () => {
    expect(inPeriod(t, '2026-07-14', '2026-07-14')).toBe(true)
    expect(inPeriod(t, '2026-07-15', '')).toBe(false)
    expect(inPeriod(t, '', '2026-07-13')).toBe(false)
  })
  it('has no limit without dates', () => expect(inPeriod(t, '', '')).toBe(true))
})

it('uses the date of the file when the photo names none', async () => {
  expect(await takenTimes([at('a/1.jpg', 5), at('a/2.jpg', 7)], () => {}, () => true, takenAt)).toEqual([5, 7])
})

describe('askPeriodFor', () => {
  const names = (n: number, month: (i: number) => number) => Array.from({ length: n }, (_, i) => `2026${String(month(i)).padStart(2, '0')}14_1830${String(i % 60).padStart(2, '0')}.jpg`)
  it('asks when the names tell more than one trip', () => {
    expect(askPeriodFor(names(200, (i) => 1 + (i % 12)))).toBe(true)
    expect(askPeriodFor(names(200, () => 7))).toBe(false)
    expect(askPeriodFor(names(50, (i) => 1 + (i % 12)))).toBe(false)
  })
  it('without dates in the names, asks only for a very large folder', () => {
    expect(askPeriodFor(Array.from({ length: 999 }, (_, i) => `DSC_${i}.jpg`))).toBe(false)
    expect(askPeriodFor(Array.from({ length: 1000 }, (_, i) => `DSC_${i}.jpg`))).toBe(true)
  })
})

it('opens a file for its date only when the name tells none', async () => {
  let opened = 0
  const source = (name: string) => ({ path: name, handle: { kind: 'file' as const, name, getFile: async () => { opened++; return new File([], name, { lastModified: 5 }) } } })
  expect(await foundAt(source('20260714_183005.jpg'))).toBe(new Date(2026, 6, 14, 18, 30, 5).getTime())
  expect(opened).toBe(0)
  expect(await foundAt(source('DSC_1.jpg'))).toBe(5)
})
