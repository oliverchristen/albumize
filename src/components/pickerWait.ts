import { useRef, useState, type MouseEvent } from 'react'
import { touchSystem } from './media'

/** A selection cancelled sooner than this was closed by the user; after longer, photos may have failed to arrive. */
const LONG = 20_000

/** What to show when the picker reports `cancel` this long after the tap that opened it. */
export const afterCancel = (ms: number): 'help' | undefined => (ms >= LONG ? 'help' : undefined)

/**
 * Waiting for photos on iPhone and iPad. After "Add", iOS prepares every photo (up to iOS 17 it converts HEIC to JPEG)
 * and only then fires `change`: 60 photos can take two minutes (https://bugs.webkit.org/show_bug.cgi?id=254616).
 * Nothing tells the page when that starts, so it shows the wait from the tap on. If one photo fails, iOS drops the
 * whole selection and fires `cancel`, the same as when the user closes the picker; only the time tells them apart.
 */
export function usePickerWait() {
  const [ios] = useState(() => touchSystem() === 'ios')
  const [state, setState] = useState<'waiting' | 'help' | undefined>()
  const listener = useRef<AbortController>(undefined)
  const open = (e: MouseEvent<HTMLInputElement>) => {
    if (!ios) return
    listener.current?.abort()
    listener.current = new AbortController()
    const start = Date.now()
    setState('waiting')
    e.currentTarget.addEventListener('cancel', () => setState(afterCancel(Date.now() - start)), { once: true, signal: listener.current.signal })
  }
  /** The photos are here, also when they come after the user stopped waiting. */
  const arrived = () => { listener.current?.abort(); setState(undefined) }
  return { ios, state, open, arrived, help: () => setState('help'), close: () => setState(undefined) }
}
