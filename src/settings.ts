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

const ML_KEY = 'albumize/use-models'
export function loadUseModels(): boolean {
  try { return localStorage.getItem(ML_KEY) !== 'false' } catch { return true }
}
export function saveUseModels(on: boolean) {
  try { localStorage.setItem(ML_KEY, String(on)) } catch { /* ignore */ }
}
