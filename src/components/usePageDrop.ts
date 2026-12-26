import { useEffect, useRef, useState } from 'react'
import { readDrop, type Dropped } from './drop'

/** Without a `dragover` for this long, the drag has left the page: browsers repeat it at least every 350 ms. */
const GONE = 500

/**
 * Takes files dropped anywhere on the page; true while files are dragged over it. A file dropped beside the target would
 * otherwise open in the tab, in place of the app: so the page also catches files while it cannot take them (`onDrop`
 * undefined).
 */
export function usePageDrop(onDrop: ((dropped: Dropped) => void) | undefined): boolean {
  const [over, setOver] = useState(false)
  const take = useRef(onDrop)
  useEffect(() => { take.current = onDrop })
  useEffect(() => {
    let timer = 0
    // A picture of the page itself, dragged by accident, also counts as a file in some browsers.
    let own = false
    const files = (e: DragEvent) => !own && !!e.dataTransfer?.types.includes('Files')
    /** Not under an open dialog. */
    const ready = () => !!take.current && !document.querySelector('dialog[open]')
    const end = () => { window.clearTimeout(timer); setOver(false) }
    const start = () => { own = true }
    const stop = () => { own = false }
    const move = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault()
      const ok = ready()
      e.dataTransfer!.dropEffect = ok ? 'copy' : 'none'
      window.clearTimeout(timer)
      setOver(ok)
      timer = window.setTimeout(end, GONE)
    }
    const drop = (e: DragEvent) => {
      if (!files(e)) return
      e.preventDefault()
      end()
      if (ready()) take.current!(readDrop(e.dataTransfer!))
    }
    window.addEventListener('dragstart', start)
    window.addEventListener('dragend', stop)
    window.addEventListener('dragenter', move)
    window.addEventListener('dragover', move)
    window.addEventListener('drop', drop)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('dragstart', start)
      window.removeEventListener('dragend', stop)
      window.removeEventListener('dragenter', move)
      window.removeEventListener('dragover', move)
      window.removeEventListener('drop', drop)
    }
  }, [])
  return over
}
