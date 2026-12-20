import { describe, expect, it } from 'vitest'
import { touchSystem } from './media'

describe('touchSystem', () => {
  it('finds Android', () => expect(touchSystem('Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', 5)).toBe('android'))
  it('finds iPhone and iPad', () => {
    expect(touchSystem('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1', 5)).toBe('ios')
    expect(touchSystem('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15', 5)).toBe('ios')
  })
  it('a Mac without touch is no iPad', () => expect(touchSystem('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15', 0)).toBe('other'))
})
