import { useState } from 'react'
import { DEFAULT_SETTINGS, type Settings } from './selection/select'

const KEY = 'albumize/settings'

/**
 * The settings from before each album had its own (see `Folder.settings`): one set for all, no longer written. Albums
 * from that time open with them.
 */
export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return DEFAULT_SETTINGS
  }
}

/** Saved settings, each checked: a missing, old or damaged value gets its default. */
export function parseSettings(raw: unknown): Settings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>
  const d = DEFAULT_SETTINGS
  const num = (x: unknown, min: number, max: number, def: number) =>
    typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : def
  const bool = (x: unknown, def: boolean) => (typeof x === 'boolean' ? x : def)
  return {
    target: num(v.target, 0, 100_000, d.target),
    weight: num(v.weight, 0, 100, d.weight),
    similarity: num(v.similarity, 1, 5, d.similarity),
    blur: num(v.blur, 0, 4, d.blur),
    eyes: bool(v.eyes, d.eyes),
    docs: bool(v.docs, d.docs),
    spread: bool(v.spread, d.spread),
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

/**
 * A choice of the interface (sort order, view, open sections) kept in the browser, so it is the same on the next visit.
 * `valid` guards against old or damaged values.
 */
export function useStored<T>(key: string, initial: T, valid: (v: unknown) => v is T = (v): v is T => typeof v === typeof initial) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem('albumize/ui/' + key)
      if (raw !== null) { const v: unknown = JSON.parse(raw); if (valid(v)) return v }
    } catch { /* storage blocked or damaged */ }
    return initial
  })
  const set = (v: T) => {
    setValue(v)
    try { localStorage.setItem('albumize/ui/' + key, JSON.stringify(v)) } catch { /* storage blocked */ }
  }
  return [value, set] as const
}
