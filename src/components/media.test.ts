import { describe, expect, it } from 'vitest'
import { isMac, isSafari, touchSystem } from './media'

describe('touchSystem', () => {
  it('finds Android', () => expect(touchSystem('Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', 5)).toBe('android'))
  it('finds iPhone and iPad', () => {
    expect(touchSystem('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1', 5)).toBe('ios')
    expect(touchSystem('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15', 5)).toBe('ios')
  })
  it('a Mac without touch is no iPad', () => expect(touchSystem('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15', 0)).toBe('other'))
})

describe('isMac', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
  it('finds a Mac', () => expect(isMac(mac, 0)).toBe(true))
  it('an iPad is no Mac', () => expect(isMac(mac, 5)).toBe(false))
  it('Windows is no Mac', () => expect(isMac('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 0)).toBe(false))
})

describe('isSafari', () => {
  it('finds Safari', () => expect(isSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15')).toBe(true))
  it('Chrome is no Safari', () => expect(isSafari('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36')).toBe(false))
})
