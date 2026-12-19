import { DEFAULT_SETTINGS, type Settings } from './selection/select'

const KEY = 'albumize/settings'

export function loadSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // ignore
  }
}

/** How thoroughly photos are analysed: fast uses simple measures only, balanced adds CLIP and LAION, precise adds faces. */
export type Mode = 'fast' | 'balanced' | 'precise'
export const MODES: Mode[] = ['fast', 'balanced', 'precise']

const MODE_KEY = 'albumize/mode'
const OLD_ML_KEY = 'albumize/use-models'
export function loadMode(): Mode {
  try {
    const m = localStorage.getItem(MODE_KEY)
    if (MODES.includes(m as Mode)) return m as Mode
    return localStorage.getItem(OLD_ML_KEY) === 'false' ? 'fast' : 'precise'
  } catch {
    return 'precise'
  }
}
export function saveMode(m: Mode) {
  try { localStorage.setItem(MODE_KEY, m) } catch { /* ignore */ }
}
