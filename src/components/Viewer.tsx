import { useEffect, useRef } from 'react'
import { useWide } from './media'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import { reasonText } from './reason'
import { ZoomImage } from './ZoomImage'
import { ShotDetails } from './ShotDetails'

/**
 * Object URLs of the last few full-size images, each with a decoded copy so the browser keeps the pixels ready.
 * Older ones are released.
 */
const KEEP = 8
const urls = new Map<File, { url: string; img: HTMLImageElement }>()
function fullImageUrl(file: File): string {
  let e = urls.get(file)
  if (e) { urls.delete(file); urls.set(file, e); return e.url } // most recently used last
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.decoding = 'async'
  img.src = url
  void img.decode().catch(() => {})
  e = { url, img }
  urls.set(file, e)
  while (urls.size > KEEP) {
    const [oldFile, old] = urls.entries().next().value!
    old.img.src = ''
    URL.revokeObjectURL(old.url)
    urls.delete(oldFile)
  }
  return url
}

/** Loads and decodes the photos next to the shown one, so paging through shows them at once. */
function preload(list: Photo[], index: number) {
  for (const d of [1, -1, 2, -2, 3]) {
    const q = list[index + d]
    if (q) fullImageUrl(q.file)
  }
  // The shown photo stays the most recent, so it is never released first.
  if (list[index]) fullImageUrl(list[index].file)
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
  /** Shows another list in the viewer, such as the similar photos of this one. */
  onOpen(list: Photo[], index: number): void
}

export function Viewer({ list, index, result, overrides, onIndex, onClose, onToggle, onAutomatic, onOpen }: Props) {
  const { t, i18n } = useTranslation()
  const p = list[index]
  const url = p ? fullImageUrl(p.file) : ''
  const closeRef = useRef<HTMLButtonElement>(null)
  const wide = useWide()
  useEffect(() => { closeRef.current?.focus() }, [])
  // After the shown photo had a moment to load, so the neighbours do not slow it down.
  useEffect(() => {
    const h = setTimeout(() => preload(list, index), 150)
    return () => clearTimeout(h)
  }, [list, index])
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
  const group = result.groups.find((g) => g.length > 1 && g.some((x) => x.id === p.id))

  const prev = () => { if (index > 0) onIndex(index - 1) }
  const next = () => { if (index < list.length - 1) onIndex(index + 1) }

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={t('viewer.label')}>
      {url && <ZoomImage key={p.id} src={url} placeholder={p.thumbUrl} onSwipe={(d) => (d < 0 ? prev() : next())} onBackground={onClose} />}
      <div className="side">
        {/* Buttons first, in rows of fixed height, so they stay in place from photo to photo. */}
        <div className="nav">
          <button type="button" aria-label={t('viewer.prev')} disabled={index === 0} onClick={prev}>←</button>
          <button type="button" aria-label={t('viewer.next')} disabled={index >= list.length - 1} onClick={next}>→</button>
          <button type="button" ref={closeRef} onClick={onClose}>{t('viewer.close')}</button>
        </div>
        <div className="act">
          <button type="button" className="primary" onClick={() => onToggle(p)}>{inAlbum ? t('viewer.remove') : t('viewer.add')}</button>
          <button
            type="button" className="auto" aria-label={t('viewer.auto')} title={t('viewer.auto')}
            style={{ visibility: overrides.has(p.id) ? 'visible' : 'hidden' }} onClick={() => onAutomatic(p)}
          >↺</button>
        </div>
        <div>
          <div className="file" title={p.file.name}>{p.file.name}</div>
          <div className="small">{p.width} × {p.height} px · {when}</div>
        </div>
        <div>{inAlbum ? t('viewer.inAlbum') : t('viewer.notInAlbum')}{why && `: ${why}`}</div>
        {group && (
          <div className="similar">
            <div className="small">{t('viewer.similar', { count: group.length })}</div>
            <div className="strip">
              {group.map((g, i) => (
                <button
                  key={g.id} type="button" aria-current={g.id === p.id || undefined}
                  aria-label={t('views.open', { name: g.name })} onClick={() => onOpen(group, i)}
                >
                  {g.thumbUrl && <img src={g.thumbUrl} alt="" />}
                  {result.selected.has(g.id) && <span className="tick" aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
          </div>
        )}
        {r && (
          <details className="parts" open={wide}>
            <summary>{t('viewer.details')}</summary>
            <div className="small">{t('viewer.summary', { total: pct(r.total), q: pct(r.quality), a: pct(r.attractiveness) })}</div>
            {Object.entries(r.parts).map(([k, v]) => (
              <div key={k} className="part"><span>{t(`part.${k}`)}</span><span className="meter"><i style={{ width: pct(v) + '%' }} /></span><span>{pct(v)}</span></div>
            ))}
          </details>
        )}
        <ShotDetails file={p.file} />
      </div>
    </div>
  )
}
