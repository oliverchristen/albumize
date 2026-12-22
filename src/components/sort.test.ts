import { describe, expect, it } from 'vitest'
import { nameTime } from '../nameTime'
import type { Result } from '../selection/select'
import { photo } from '../test/factories'
import { sortPhotos } from './sort'

const at = (h: number, m = 0, s = 0) => new Date(2024, 6, 14, h, m, s).getTime()

describe('nameTime', () => {
  it.each([
    'IMG_20240714_183005.jpg', 'PXL_20240714_183005123.jpg', '20240714_183005.heic', '2024-07-14 18.30.05.jpg',
    'Screenshot_2024-07-14-18-30-05-123_app.png', 'signal-2024-07-14-183005.jpg', 'WhatsApp Bild 2024-07-14 um 18.30.05.jpeg',
    'WhatsApp Image 2024-07-14 at 6.30.05 PM.jpeg', '2023-01-01 Trip/IMG_20240714_183005.jpg',
  ])('reads date and time from %s', (name) => expect(nameTime(name, 0)).toBe(at(18, 30, 5)))
  it('takes the file time for a date without a time only on the same day', () => {
    expect(nameTime('IMG-20240714-WA0003.jpg', at(9))).toBe(at(9))
    expect(nameTime('IMG-20240714-WA0003.jpg', Date.UTC(2026, 0, 5))).toBe(at(23, 59, 59))
  })
  it.each(['DSC01234.jpg', 'scan 7.jpg', 'IMG_20240231_120000.jpg', '1202407141.jpg', '2024-07-14/scan.jpg'])(
    'finds no date in %s', (name) => expect(nameTime(name, at(9))).toBeNull())
})

describe('sortPhotos', () => {
  const copied = { time: Date.UTC(2020, 0, 1), hasExifTime: false }
  it('puts photos without a capture time by the date in the name, the others last by name', () => {
    const list = [
      photo({ name: 'scan 10.jpg', ...copied }), photo({ name: 'scan 2.jpg', ...copied, time: at(23) }),
      photo({ name: 'IMG-20240714-WA0002.jpg', ...copied }), photo({ name: 'IMG-20240714-WA0001.jpg', ...copied }),
      photo({ name: 'next day.jpg', time: at(24 + 8) }), photo({ name: 'evening.jpg', time: at(20) }),
      photo({ name: 'IMG_20240714_120000.jpg', ...copied }),
    ]
    expect(sortPhotos(list, 'time', { ratings: new Map() } as unknown as Result).map((p) => p.name)).toEqual([
      'IMG_20240714_120000.jpg', 'evening.jpg', 'IMG-20240714-WA0001.jpg', 'IMG-20240714-WA0002.jpg', 'next day.jpg',
      'scan 2.jpg', 'scan 10.jpg',
    ])
  })
})
