import { describe, expect, it } from 'vitest'
import { installKind } from './install'

const UA = {
  chromeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
  edgeWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0',
  firefoxWin: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  firefoxAndroid: 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0',
  edgeAndroid: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  macChrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
}
const no = { prompt: false, standalone: false, touch: false }

describe('installKind', () => {
  it('uses the browser dialog when the browser offers one', () => {
    expect(installKind(UA.edgeWin, { ...no, prompt: true })).toBe('prompt')
    expect(installKind(UA.chromeAndroid, { ...no, prompt: true, touch: true })).toBe('prompt')
  })
  it('offers nothing in the installed app', () => {
    expect(installKind(UA.edgeWin, { ...no, prompt: true, standalone: true })).toBe('none')
    expect(installKind(UA.iphone, { ...no, standalone: true, touch: true })).toBe('none')
  })
  it('offers nothing in Chrome or Edge without the dialog', () => {
    expect(installKind(UA.chromeWin, no)).toBe('none')
    expect(installKind(UA.edgeWin, no)).toBe('none')
    expect(installKind(UA.macChrome, no)).toBe('none')
    expect(installKind(UA.chromeAndroid, { ...no, touch: true })).toBe('none')
  })
  it('tells how on Apple devices, also on an iPad that reports a Mac', () => {
    expect(installKind(UA.iphone, { ...no, touch: true })).toBe('ios')
    expect(installKind(UA.macSafari, { ...no, touch: true })).toBe('ios')
    expect(installKind(UA.macSafari, no)).toBe('mac-safari')
  })
  it('points Firefox and Edge on Android to Chrome, Firefox on the computer to Chrome or Edge', () => {
    expect(installKind(UA.firefoxWin, no)).toBe('firefox')
    expect(installKind(UA.firefoxAndroid, { ...no, touch: true })).toBe('android-other')
    expect(installKind(UA.edgeAndroid, { ...no, touch: true })).toBe('android-other')
  })
})
