import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { inPeriod, takenTimes, type Period } from '../period'
import { Modal } from './Modal'

interface Props<T> {
  photos: T[]
  /** When a photo was taken. Must stay the same function while the dialog is open. */
  timeOf(photo: T): Promise<number>
  hint: string
  onOpen(photos: T[], period: Period): void
  onCancel(): void
}

/** Asks which period of a large folder to open. Without dates it opens all photos. */
export function PeriodPicker<T>({ photos, timeOf, hint, onOpen, onCancel }: Props<T>) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [read, setRead] = useState(0)
  const [times, setTimes] = useState<number[]>()
  useEffect(() => {
    let live = true
    void takenTimes(photos, (n) => { if (live) setRead(n) }, () => live, timeOf).then((all) => { if (live) setTimes(all) })
    return () => { live = false }
  }, [photos, timeOf])
  const all = !from && !to
  const chosen = useMemo(() => (all ? photos : times ? photos.filter((_, i) => inPeriod(times[i], from, to)) : undefined), [photos, times, all, from, to])
  const span = useMemo(() => {
    if (!times) return undefined
    let min = Infinity, max = -Infinity
    for (const x of times) { if (x < min) min = x; if (x > max) max = x }
    const day = (x: number) => new Date(x).toLocaleDateString(lang)
    return { from: day(min), to: day(max) }
  }, [times, lang])
  const n = (x: number) => x.toLocaleString(lang)
  return (
    <Modal title={t('period.title')} className="period" onCancel={onCancel}>
      <p className="state">{span ? t('period.span', span) : t('period.reading', { done: n(read), all: n(photos.length) })}</p>
      <div className="dates">
        <label>{t('period.from')}<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>{t('period.to')}<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {/* The number has its place from the start. */}
      <p className="state" role="status">{t('period.chosen')} <b>{chosen ? n(chosen.length) : '…'}</b></p>
      <p className="hint">{hint}</p>
      <div className="confirm">
        <button type="button" onClick={onCancel}>{t('period.cancel')}</button>
        <button type="button" className="primary" disabled={!chosen?.length} onClick={() => chosen && onOpen(chosen, { from, to })}>{t('period.open')}</button>
      </div>
    </Modal>
  )
}
