import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { touchSystem } from './media'

/** A selection cancelled sooner than this was closed by the user; after longer, photos may have failed to arrive. */
const LONG = 20_000

/** What to show when the picker reports `cancel` this long after the tap that opened it. */
export const afterCancel = (ms: number): 'help' | undefined => (ms >= LONG ? 'help' : undefined)

/** In the session storage while a picker is open or its photos are awaited. */
const KEY = 'picking'
/** Remembers across a reload that photos are awaited. Without storage only the note after a reload is missing. */
export function markPicking(on: boolean) {
  try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY) } catch { /* storage is blocked */ }
}
/** True when the page was loaded again while photos were awaited: they are lost then. */
export function pickingLost(): boolean {
  try { return sessionStorage.getItem(KEY) !== null } catch { return false }
}

/**
 * Waiting for photos on phones and tablets. The page shows the wait from the tap on, as nothing tells it when the
 * system starts to prepare the photos, and without a time limit, as only `change` or `cancel` ends it.
 * - iPhone and iPad: after "Add", iOS prepares every photo (up to iOS 17 it converts HEIC to JPEG) and only then fires
 *   `change`: 60 photos can take two minutes (https://bugs.webkit.org/show_bug.cgi?id=254616). If one photo fails, iOS
 *   drops the whole selection.
 * - Android: photos from the cloud can take minutes too. When the app that has them fails, Chrome gets no selection.
 *   Android may also close the page behind the picker to free memory, and load it again afterwards.
 * A failure fires `cancel`, the same as when the user closes the picker; only the time tells them apart.
 * `restore`: tells after a reload that the photos were lost. Only one place on the page may do so.
 */
export function usePickerWait(restore = false) {
  const [active] = useState(() => touchSystem() !== 'other')
  const [state, setState] = useState<'waiting' | 'help' | undefined>(() => (restore && pickingLost() ? 'help' : undefined))
  useEffect(() => { if (restore) markPicking(false) }, [restore])
  const listener = useRef<AbortController>(undefined)
  const open = (e: MouseEvent<HTMLInputElement>) => {
    if (!active) return
    listener.current?.abort()
    listener.current = new AbortController()
    const start = Date.now()
    setState('waiting')
    markPicking(true)
    e.currentTarget.addEventListener('cancel', () => {
      markPicking(false)
      setState(afterCancel(Date.now() - start))
    }, { once: true, signal: listener.current.signal })
  }
  /** The picker handed over `count` photos, also when they come after the user stopped waiting. */
  const arrived = (count: number) => {
    listener.current?.abort()
    markPicking(false)
    setState(active && !count ? 'help' : undefined)
  }
  const show = (next?: 'help') => { markPicking(false); setState(next) }
  return { active, state, open, arrived, help: () => show('help'), close: () => show() }
}
