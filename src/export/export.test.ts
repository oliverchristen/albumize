import { describe, expect, it } from 'vitest'
import { photo } from '../test/factories'
import { exportNames } from './export'

describe('exportNames', () => {
  it('numbers the files in album order', () => {
    const list = [photo({ id: 1 }), photo({ id: 2 })]
    expect(exportNames(list, true)).toEqual(['001_IMG_1.jpg', '002_IMG_2.jpg'])
    expect(exportNames(list, false)).toEqual(['IMG_1.jpg', 'IMG_2.jpg'])
  })
  it('keeps two files of the same name apart', () => {
    const a = photo({ id: 1, file: new File(['a'], 'DSC_0001.JPG') })
    const b = photo({ id: 2, file: new File(['b'], 'DSC_0001.JPG') })
    expect(exportNames([a, b], false)).toEqual(['DSC_0001.JPG', 'DSC_0001_2.JPG'])
  })
})
