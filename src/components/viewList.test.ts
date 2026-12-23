import { describe, expect, it } from 'vitest'
import type { Photo } from '../analysis/types'
import type { Result } from '../selection/select'
import { viewList } from './viewList'

const photo = (id: number) => ({ id, name: `${id}.jpg`, time: id, hasExifTime: true, status: 'ok' }) as Photo
const [a, b, c, d] = [1, 2, 3, 4].map(photo)
const result = {
  selected: new Set([1, 4]), groups: [[a, b], [c], [d]],
  ratings: new Map([1, 2, 3, 4].map((id) => [id, { total: 0.5, reason: undefined }])),
} as unknown as Result
const ids = (view: 'selected' | 'groups' | 'rest' | 'all', keep?: Photo, cause = '') =>
  viewList([d, c, b, a], result, { view, sort: 'time', cause }, keep).map((p) => p.id)

describe('viewList', () => {
  it('lists the photos of each view in order', () => {
    expect(ids('selected')).toEqual([1, 4])
    expect(ids('rest')).toEqual([2, 3])
    expect(ids('groups')).toEqual([1, 2])
    expect(ids('all')).toEqual([1, 2, 3, 4])
  })
  it('puts a photo that the view does not show in its place', () => {
    expect(ids('selected', c)).toEqual([1, 3, 4])
    expect(ids('selected', a)).toEqual([1, 4])
    expect(ids('groups', c)).toEqual([1, 2, 3, 4])
  })
  it('ignores a reason that no photo has', () => expect(ids('rest', undefined, 'views.none')).toEqual([2, 3]))
})
