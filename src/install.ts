import { useSyncExternalStore } from 'react'

/**
 * The offer to install Albumize as an app, shown once an analysis is done.
 *
 * - `prompt`: Chrome and Edge on the computer, Chrome and Samsung Internet on Android. The browser fired
 *   `beforeinstallprompt`, so our own button opens its install dialog.
 * - `ios`: iPhone and iPad. No dialog exists; the user adds the app with "Share" → "Add to Home Screen".
 * - `mac-safari`: Safari on the Mac. "File" → "Add to Dock".
 * - `firefox`: Firefox on the computer. Installing and opening whole folders work in Chrome or Edge.
 * - `android-other`: Edge and Firefox on Android. Edge only adds a shortcut with the Edge icon; Chrome installs.
 * - `none`: already installed, or nothing useful to offer.
 */
export type InstallKind = 'none' | 'prompt' | 'ios' | 'mac-safari' | 'firefox' | 'android-other'

/** Picks the offer from the browser. `touch` is true on devices with a touch screen (iPadOS reports a Mac). */
export function installKind(ua: string, { prompt, standalone, touch }: { prompt: boolean; standalone: boolean; touch: boolean }): InstallKind {
  if (standalone) return 'none'
  if (prompt) return 'prompt'
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch)) return 'ios'
  if (/Android/.test(ua)) return /EdgA\/|Firefox\//.test(ua) ? 'android-other' : 'none'
  if (/Firefox\//.test(ua)) return 'firefox'
  if (/Macintosh/.test(ua) && /Version\/[\d.]+.*Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'mac-safari'
  return 'none'
}

interface PromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const KEY = 'albumize/install-dismissed'
let deferred: PromptEvent | null = null
let dismissed = (() => { try { return localStorage.getItem(KEY) === '1' } catch { return false } })()
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

// Listen from the start: the browser fires the event once, maybe before React renders.
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as PromptEvent
    notify()
  })
  addEventListener('appinstalled', () => { deferred = null; installed = true; notify() })
}

/** What the browser allows; the menu offers it also after the field was hidden. */
function possible(): InstallKind {
  if (installed) return 'none'
  const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
  return installKind(navigator.userAgent, { prompt: deferred !== null, standalone, touch: navigator.maxTouchPoints > 1 })
}

const current = (): InstallKind => (dismissed ? 'none' : possible())

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

/** Hides the offer for good. */
export function dismissInstall() {
  dismissed = true
  try { localStorage.setItem(KEY, '1') } catch { /* storage blocked: hidden until the next visit */ }
  notify()
}

/** Opens the browser's install dialog. If the user declines, the offer stays hidden. */
export async function install() {
  const e = deferred
  if (!e) return
  deferred = null
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'dismissed') dismissInstall()
  else notify()
}

/** The offer for the field after an analysis: none once the user hid it. */
export function useInstallKind(): InstallKind {
  return useSyncExternalStore(subscribe, current, () => 'none')
}

/** The offer for the menu entry: stays while the browser allows it, also after the field was hidden. */
export function useInstallMenuKind(): InstallKind {
  return useSyncExternalStore(subscribe, possible, () => 'none')
}
