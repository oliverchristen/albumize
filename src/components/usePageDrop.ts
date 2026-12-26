import { useEffect, useRef, useState } from 'react'
import { readDrop, type Dropped } from './drop'

/** Without a `dragover` for this long, the drag is over: browsers repeat it at least every 350 ms. */
const GONE = 500

/**
 * `over`: files are dragged over the page. `preparing`: they were let go, but the browser has not handed them over yet.
 * It can export photos dragged from a photo app first; the page gets no event for that, only the `dragover` events end
 * without a `dragleave`.
 * `noFiles`: something from another app is dragged, but the browser offers neither files nor text, as Chrome can do with
 * photos from the Photos app of a Mac. The note stays after letting go, else nothing at all would seem to happen.
 */
export type DragState = '' | 'over' | 'preparing' | 'noFiles'

/**
 * Takes files dropped anywhere on the page. A file dropped beside the target would
 * otherwise open in the tab, in place of the app: so the page also catches files while it cannot take them (`onDrop`
 * undefined). Only one may be `active` at a time: a second one that takes nothing would refuse the drop for both.
 */
export function usePageDrop(onDrop: ((dropped: Dropped) => void) | undefined, active = true): DragState {
  const [over, setOver] = useState<DragState>('')
  const take = useRef(onDrop)
  useEffect(() => { take.current = onDrop })
  useEffect(() => {
    if (!active) return
    let timer = 0
    // A picture of the page itself, dragged by accident, also counts as a file in some browsers.
    let own = false
    const files = (e: DragEvent) => !own && !!e.dataTransfer?.types.includes('Files')
    const empty = (e: DragEvent) => !own && !e.dataTransfer?.types.some((x) => x === 'Files' || x.startsWith('text/'))
    /** Not under an open dialog. */
    const ready = () => !!take.current && !document.querySelector('dialog[open]')
    const end = () => { window.clearTimeout(timer); setOver('') }
    const start = () => { own = true }
    const stop = () => { own = false }
    const move = (e: DragEvent) => {
      if (empty(e) && ready()) {
        e.preventDefault()
        window.clearTimeout(timer)
        setOver('noFiles')
        return
      }
      if (!files(e)) return
      e.preventDefault()
      const ok = ready()
      e.dataTransfer!.dropEffect = ok ? 'copy' : 'none'
      window.clearTimeout(timer)
      setOver(ok ? 'over' : '')
      timer = window.setTimeout(ok ? prepare : end, GONE)
    }
    // No time limit: how long another app takes to hand its photos over is not known.
    const prepare = () => setOver('preparing')
    // Also when the drag only moves on to another element: then the next `dragover` follows at once.
    // Some browsers name no files in this event.
    const leave = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(end, GONE)
    }
    const drop = (e: DragEvent) => {
      if (empty(e)) e.preventDefault()
      if (!files(e)) return
      e.preventDefault()
      end()
      if (ready()) take.current!(readDrop(e.dataTransfer!))
    }
    window.addEventListener('dragstart', start)
    window.addEventListener('dragend', stop)
    window.addEventListener('dragenter', move)
    window.addEventListener('dragover', move)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    // A click or a key takes the note away; photos that still arrive are taken in all the same.
    window.addEventListener('pointerdown', end)
    window.addEventListener('keydown', end)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('dragstart', start)
      window.removeEventListener('dragend', stop)
      window.removeEventListener('dragenter', move)
      window.removeEventListener('dragover', move)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
      window.removeEventListener('pointerdown', end)
      window.removeEventListener('keydown', end)
    }
  }, [active])
  return over
}

/** Resolves once the page has been drawn, so a note shows before long work starts (at once enough in a hidden tab). */
export const drawn = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => setTimeout(resolve))
  setTimeout(resolve, 200)
})
