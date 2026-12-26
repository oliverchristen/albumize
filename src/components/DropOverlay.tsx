import { useTranslation } from 'react-i18next'
import { IconDrop } from './Icons'
import type { DragState } from './usePageDrop'

interface Props {
  state: DragState
  /** What letting go does. */
  text: string
  /** The number of dropped files read so far; undefined when none are being read. */
  taking?: number
}

/** Lies over the page while files are dragged over it and until they are taken in, so it changes nothing below. */
export function DropOverlay({ state, text, taking }: Props) {
  const { t, i18n } = useTranslation()
  const reading = taking !== undefined
  if (!state && !reading) return null
  const over = !reading && state === 'over'
  return (
    <div className="drop-overlay" role="status">
      <div>
        {over ? <IconDrop /> : <span className="spinner" aria-hidden="true" />}
        <b>{over ? text : t(reading ? 'drop.taking' : 'drop.preparing')}</b>
        {/* Always there, so the lines above keep their place. */}
        <span className="more" aria-hidden="true">{reading ? (taking ? taking.toLocaleString(i18n.language) : '\u00a0') : over ? '\u00a0' : t('drop.preparingHint')}</span>
      </div>
    </div>
  )
}
