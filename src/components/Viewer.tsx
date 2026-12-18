import { useEffect, useRef } from 'react'
import { useWide } from './media'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import { reasonText } from './reason'

/** Object URLs of the last few full-size images; older ones are released. */
const urls = new Map<File, string>()
function fullImageUrl(file: File): string {
  let u = urls.get(file)
  if (!u) {
    u = URL.createObjectURL(file)
    urls.set(file, u)
    if (urls.size > 4) {
      const [oldFile, oldUrl] = urls.entries().next().value!
      URL.revokeObjectURL(oldUrl)
      urls.delete(oldFile)
    }
  }
  return u
}

interface Props {
  list: Photo[]
  index: number
  result: Result
  overrides: Map<number, Override>
  onIndex(i: number): void
  onClose(): void
  onToggle(p: Photo): void
  onAutomatic(p: Photo): void
}

export function Viewer({ list, index, result, overrides, onIndex, onClose, onToggle, onAutomatic }: Props) {
  const { t, i18n } = useTranslation()
  const p = list[index]
  const url = p ? fullImageUrl(p.file) : ''
  const closeRef = useRef<HTMLButtonElement>(null)
  const touchX = useRef<number | null>(null)
  const wide = useWide()
  useEffect(() => { closeRef.current?.focus() }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1)
      else if (e.key === 'ArrowRight' && index < list.length - 1) onIndex(index + 1)
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [index, list.length, onClose, onIndex])

  if (!p) return null
  const r = result.ratings.get(p.id)
  const inAlbum = result.selected.has(p.id)
  const pct = (x: number) => Math.round(x * 100)
  const when = p.hasExifTime ? new Date(p.time).toLocaleString(i18n.language === 'de' ? 'de-CH' : 'en-GB') : t('viewer.noTime')
  const why = reasonText(t, r?.reason)

  const prev = () => { if (index > 0) onIndex(index - 1) }
  const next = () => { if (index < list.length - 1) onIndex(index + 1) }

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={t('viewer.label')}>
      <figure
        onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX }}
        onTouchEnd={(e) => {
          const start = touchX.current
          touchX.current = null
          if (start === null) return
          const dx = e.changedTouches[0].clientX - start
          if (dx > 50) prev()
          else if (dx < -50) next()
        }}
      >
        {url && <img src={url} alt="" />}
      </figure>
      <div className="side">
        <div>
          <div className="file">{p.file.name}</div>
          <div className="small">{p.width} × {p.height} px · {when}</div>
        </div>
        <div>{inAlbum ? t('viewer.inAlbum') : t('viewer.notInAlbum')}{why && `: ${why}`}</div>
        <button type="button" className="primary" onClick={() => onToggle(p)}>{inAlbum ? t('viewer.remove') : t('viewer.add')}</button>
        {overrides.has(p.id) && <button type="button" onClick={() => onAutomatic(p)}>{t('viewer.auto')}</button>}
        <div className="nav">
          <button type="button" aria-label={t('viewer.prev')} disabled={index === 0} onClick={prev}>←</button>
          <button type="button" aria-label={t('viewer.next')} disabled={index >= list.length - 1} onClick={next}>→</button>
          <button type="button" ref={closeRef} onClick={onClose}>{t('viewer.close')}</button>
        </div>
        {r && (
          <details className="parts" open={wide}>
            <summary>{t('viewer.details')}</summary>
            <div className="small">{t('viewer.summary', { total: pct(r.total), q: pct(r.quality), a: pct(r.attractiveness) })}</div>
            {Object.entries(r.parts).map(([k, v]) => (
              <div key={k} className="part"><span>{t(`part.${k}`)}</span><span className="meter"><i style={{ width: pct(v) + '%' }} /></span><span>{pct(v)}</span></div>
            ))}
          </details>
        )}
      </div>
    </div>
  )
}
