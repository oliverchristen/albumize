import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { nearestStop, stepTarget, targetStops } from '../stepTarget'
import { NameInput } from './NameInput'

/** While the slider moves, the selection waits this long: with thousands of photos it is too slow for every step. */
const SETTLE_MS = 150

interface Props {
  value: number
  /** Number of photos there are. */
  max: number
  onChange(value: number): void
}

/** The album size: a field for the exact number, a slider for large changes, − and + for the next round number. */
export function AlbumSize({ value, max, onChange }: Props) {
  const { t } = useTranslation()
  // The number under the finger, until the slider rests.
  const [draft, setDraft] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latest = useRef(onChange)
  useEffect(() => { latest.current = onChange })
  useEffect(() => () => clearTimeout(timer.current), [])

  const shown = Math.min(draft ?? value, max)
  const commit = (n: number) => {
    clearTimeout(timer.current)
    setDraft(null)
    latest.current(n)
  }
  const slide = (n: number) => {
    clearTimeout(timer.current)
    setDraft(n)
    timer.current = setTimeout(() => commit(n), SETTLE_MS)
  }
  const type = (text: string) => {
    const digits = text.replace(/\D/g, '')
    if (digits) commit(Math.min(max, Math.max(1, Number(digits))))
  }

  const stops = targetStops(max)
  // Room for four digits from the start: the field stays in place while more photos arrive.
  const digits = Math.max(4, String(max).length)
  const of = t('settings.targetOf', { all: max })
  return (
    <div className="box form album">
      <div className="album-head">
        <label htmlFor="target">{t('settings.target')}</label>
        <NameInput id="target" inputMode="numeric" autoComplete="off" maxLength={digits} style={{ width: `calc(${digits}ch + 10px)` }}
          aria-describedby="target-of" value={String(shown)} onCommit={type} />
        <span id="target-of" className="of" style={{ paddingLeft: `${digits - String(max).length}ch` }}>{of}</span>
      </div>
      <div className="stepper">
        <button type="button" aria-label="−" disabled={shown <= 1} onClick={() => commit(stepTarget(shown, -1, max))}>−</button>
        <input type="range" min={0} max={stops.length - 1} value={nearestStop(stops, shown)} disabled={max <= 1}
          aria-label={t('settings.target')} aria-valuetext={`${shown} ${of}`} onChange={(e) => slide(stops[+e.target.value])} />
        <button type="button" aria-label="+" disabled={shown >= max} onClick={() => commit(stepTarget(shown, 1, max))}>+</button>
      </div>
    </div>
  )
}
