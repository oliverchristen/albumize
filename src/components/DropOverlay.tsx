import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconDrop } from './Icons'
import { isMac } from './media'
import type { DragState } from './usePageDrop'

/** After this many seconds without the photos, the note offers another way. */
const LONG = 10

interface Props {
  state: DragState
  /** What letting go does. */
  text: string
  /** The number of dropped files read so far; undefined when none are being read. */
  taking?: number
}

/** What the page knows while the browser prepares the photos: that it waits, and for how long. */
function Preparing() {
  const { t } = useTranslation()
  const [mac] = useState(() => isMac())
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const h = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000)
    return () => clearInterval(h)
  }, [])
  return (
    <>
      <span className="spinner" aria-hidden="true" />
      <b>{t('drop.preparing')}</b>
      <span className="more" aria-hidden="true">{seconds} s</span>
      <p>{t(mac ? 'drop.preparingHintMac' : 'drop.preparingHint')}</p>
      {/* Keeps its place from the start, so nothing moves when it shows. */}
      <p style={{ visibility: seconds >= LONG ? 'visible' : 'hidden' }}>{t(mac ? 'drop.preparingLongMac' : 'drop.preparingLong')}</p>
    </>
  )
}

/** Lies over the page while files are dragged over it and until they are taken in, so it changes nothing below. */
export function DropOverlay({ state, text, taking }: Props) {
  const { t, i18n } = useTranslation()
  const reading = taking !== undefined
  if (!state && !reading) return null
  return (
    <div className="drop-overlay" role="status">
      <div>
        {reading ? (
          <>
            <span className="spinner" aria-hidden="true" />
            <b>{t('drop.taking')}</b>
            {/* Always there, so the lines above keep their place. */}
            <span className="more" aria-hidden="true">{taking ? taking.toLocaleString(i18n.language) : '\u00a0'}</span>
          </>
        ) : state === 'preparing' ? <Preparing /> : <><IconDrop /><b>{text}</b></>}
      </div>
    </div>
  )
}
