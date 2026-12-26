import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { IconDrop } from './Icons'
import { isMac, isSafari, macMany } from './media'
import type { DragState } from './usePageDrop'

interface Props {
  state: DragState
  /** On the start page, which has the buttons that the notes for the Mac name. */
  start?: boolean
  /** What letting go does. */
  text: string
  /** The number of dropped files read so far; undefined when none are being read. */
  taking?: number
}

/** What the page knows while the browser prepares the photos: that it waits, and for how long. */
function Preparing({ start }: { start?: boolean }) {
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
      {start && <p>{t(!mac ? 'drop.preparingLong' : isSafari() ? 'drop.preparingLongMac' : 'drop.macManyOther')}</p>}
    </>
  )
}

/** Lies over the page while files are dragged over it and until they are taken in, so it changes nothing below. */
export function DropOverlay({ state, start, text, taking }: Props) {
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
        ) : state === 'preparing' ? <Preparing start={start} /> : state === 'noFiles' ? (
          <>
            <IconDrop /><b>{t('drop.noFiles')}</b>
            <p>{t(isMac() ? macMany() : 'drop.preparingLong')}</p>
          </>
        ) : (
          <>
            <IconDrop /><b>{text}</b>
            {/* Before letting go: afterwards the user already waits. */}
            {start && isMac() && <p>{t(macMany())}</p>}
          </>
        )}
      </div>
    </div>
  )
}
