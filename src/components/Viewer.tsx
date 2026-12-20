import { useEffect, useRef } from 'react'
import { useWide } from './media'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import { reasonText } from './reason'
import { ZoomImage } from './ZoomImage'
import { ShotDetails } from './ShotDetails'
import { useStored } from '../settings'
import { isLang, LOCALE } from '../languages'

/** Phones have less memory: they keep fewer decoded photos ready. */
const SMALL = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches
/** Photos loaded ahead in the direction of paging; more when paging fast. */
const AHEAD = SMALL ? 3 : 5, AHEAD_FAST = SMALL ? 6 : 12, BEHIND = 2
const KEEP = AHEAD_FAST + BEHIND + 2

/**
 * Object URLs of the last full-size photos, each with a decoded copy so the browser keeps the pixels ready.
 * The least recently used are released, so memory stays bounded.
 */
const urls = new Map<File, { url: string; img: HTMLImageElement }>()
function entry(file: File) {
  let e = urls.get(file)
  if (e) { urls.delete(file); urls.set(file, e); return e } // most recently used last
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.decoding = 'async'
  e = { url, img }
  urls.set(file, e)
  while (urls.size > KEEP) {
    const [oldFile, old] = urls.entries().next().value!
    old.img.src = ''
    URL.revokeObjectURL(old.url)
    urls.delete(oldFile)
  }
  return e
}
const fullImageUrl = (file: File) => entry(file).url

/** Each new preload round cancels the previous one, so only the photos around the shown one load. */
let round = 0
/**
 * Loads and decodes the photos around the shown one, nearest first and one at a time, so paging shows them at once.
 * `dir` is the paging direction, `fast` whether the user pages quickly.
 */
async function preload(list: Photo[], index: number, dir: 1 | -1, fast: boolean) {
  const me = ++round
  const ahead = fast ? AHEAD_FAST : AHEAD
  const order: number[] = []
  for (let d = 1; d <= ahead; d++) { order.push(index + dir * d); if (d <= BEHIND) order.push(index - dir * d) }
  for (const i of order) {
    if (me !== round) return
    const q = list[i]
    if (!q) continue
    const e = entry(q.file)
    if (!e.img.src) { e.img.src = e.url; await e.img.decode().catch(() => {}) }
  }
  // The shown photo stays the most recent, so it is never released first.
  if (list[index]) entry(list[index].file)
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
  // Open or closed as last time; at first open on wide screens.
  const [rating, setRating] = useStored<boolean | null>('ratingDetails', null, (v): v is boolean | null => v === null || typeof v === 'boolean')
  useEffect(() => { closeRef.current?.focus() }, [])
  // Paging direction and speed, for loading ahead.
  const pace = useRef({ index, at: 0, dir: 1 as 1 | -1, fast: false })
  useEffect(() => {
    const now = performance.now(), last = pace.current
    if (index !== last.index) pace.current = { index, at: now, dir: index > last.index ? 1 : -1, fast: now - last.at < 700 }
    const { dir, fast } = pace.current
    // After the shown photo had a moment to load, so the neighbours do not slow it down.
    const h = setTimeout(() => void preload(list, index, dir, fast), fast ? 0 : 120)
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
  const when = p.hasExifTime ? new Date(p.time).toLocaleString(isLang(i18n.language) ? LOCALE[i18n.language] : undefined) : t('viewer.noTime')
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
          <details className="parts" open={rating ?? wide} onToggle={(e) => { if (e.currentTarget.open !== (rating ?? wide)) setRating(e.currentTarget.open) }}>
            <summary>{t('viewer.details')}</summary>
            <div className="small">{t('viewer.summary', { total: pct(r.total), q: pct(r.quality), a: pct(r.attractiveness) })}</div>
            {Object.entries(r.parts).map(([k, v]) => (
              <div key={k} className="part"><span>{t(`part.${k}`)}</span><span className="meter"><i style={{ width: pct(v) + '%' }} /></span><span>{pct(v)}</span></div>
            ))}
          </details>
        )}
        <ShotDetails photo={p} />
      </div>
    </div>
  )
}
