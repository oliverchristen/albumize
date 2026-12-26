import { IconDrop } from './Icons'

/** Lies over the page while files are dragged over it, so it changes nothing below. */
export function DropOverlay({ text }: { text: string }) {
  return <div className="drop-overlay" aria-hidden="true"><div><IconDrop /><b>{text}</b></div></div>
}
