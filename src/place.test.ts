import { describe, expect, it } from 'vitest'
import { LANG_CODES, PAGE_PATH } from './languages'
import notFound from '../public/404.js?raw'
import { depth, parsePlace, photoId, placeHash } from './place'

describe('place in the address', () => {
  const album = '0b9f4a52-3c1e-4d0f-9a57-6f2f3f1f7a10'

  it('reads what it writes', () => {
    const photo = photoId(album, 'IMG 1.jpg|10|20')
    expect(parsePlace(placeHash('photo', album, photo))).toEqual({ album, photo })
    expect(parsePlace(placeHash('album', album))).toEqual({ album })
  })

  it('takes a damaged address for the nearest place', () => {
    expect(parsePlace(`#photo/${album}`)).toEqual({ album })
    expect(parsePlace(`#photo/${album}/`)).toEqual({ album })
    for (const h of ['', '#', '#photo', '#album', '#album/', '#faq-models', '#other/x/y']) expect(parsePlace(h)).toBeUndefined()
  })

  it('names no folder for photos that cannot be opened again', () => {
    expect(placeHash('photo')).toBe('#photo')
    expect(placeHash('album', undefined)).toBe('#album')
  })

  it('gives each photo and folder its own id, without the file name', () => {
    const ids = Array.from({ length: 20_000 }, (_, i) => photoId(album, `IMG_${i}.jpg|${i}|1`))
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every((x) => /^[0-9a-z]{1,11}$/.test(x))).toBe(true)
    expect(photoId('other', 'IMG_1.jpg|1|1')).not.toBe(ids[1])
  })

  it('counts the entries above the start page', () => {
    expect([null, {}, { work: true }, { viewer: true }].map(depth)).toEqual([0, 0, 1, 2])
  })
})

describe('404 page', () => {
  const nearest = (pathname: string, hash = '') => {
    let to = ''
    new Function('location', notFound)({ pathname, hash, replace: (x: string) => { to = x } })
    return to
  }
  it('opens the start page in the language of the address', () => {
    for (const l of LANG_CODES) expect(nearest(`/${PAGE_PATH[l]}wrong/page`)).toBe('/' + PAGE_PATH[l])
    expect(nearest('/fr/')).toBe('/')
    expect(nearest('/french')).toBe('/')
    expect(nearest('/x', '#album/1')).toBe('/#album/1')
  })
})
