import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { exifInfo, isHeif, type ShotInfo } from '../analysis/exif'
import type { Photo } from '../analysis/types'
import { useStored } from '../settings'
import { openPhoto } from '../photoFile'

/** The camera name, without the maker twice ("Canon Canon EOS R6"). */
function camera(i: ShotInfo) {
  if (!i.model) return i.make
  return i.make && !i.model.toLowerCase().startsWith(i.make.toLowerCase().split(' ')[0]) ? `${i.make} ${i.model}` : i.model
}

/** Android removes the GPS position from every photo a browser gets (no ACCESS_MEDIA_LOCATION); the hint says so. */
const ANDROID = typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent)

const exposureText = (s: number) => (s >= 1 ? `${+s.toFixed(1)} s` : `1/${Math.round(1 / s)} s`)

/**
 * Capture details from the photo's EXIF block. The analysis reads them; for photos analysed by an older version they
 * are read here when opened. The map link sends the position to Google
 * only when clicked: nothing loads by itself.
 */
export function ShotDetails({ photo }: { photo: Photo }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useStored('shotDetails', false)
  const [read, setRead] = useState<{ photo: Photo; info: ShotInfo | null } | null>(null)
  // undefined while the details of this photo are still being read
  const info = photo.shot !== undefined ? photo.shot : read?.photo === photo ? read.info : undefined
  const cached = photo.shot !== undefined
  useEffect(() => {
    if (!open || cached) return
    let live = true
    void openPhoto(photo).then((file) => {
      // No file yet (the folder is still being read): the details wait for it.
      if (!file) return
      // HEIC can keep its EXIF block after the first 256 KB: then from the whole file.
      void file.slice(0, 262144).arrayBuffer()
        .then(async (b) => exifInfo(b) ?? (isHeif(b) ? exifInfo(await file.arrayBuffer()) : null))
        .catch(() => null)
        .then((i) => { photo.shot = i; if (live) setRead({ photo, info: i }) })
    })
    return () => { live = false }
  }, [photo, photo.file, open, cached])

  const n = (x: number, d = 1) => x.toLocaleString(i18n.language, { maximumFractionDigits: d })
  const rows: [string, string][] = []
  if (info) {
    const cam = camera(info)
    if (cam) rows.push([t('shot.camera'), cam])
    if (info.lens) rows.push([t('shot.lens'), info.lens])
    if (info.aperture) rows.push([t('shot.aperture'), `f/${n(info.aperture)}`])
    if (info.exposure) rows.push([t('shot.exposure'), exposureText(info.exposure)])
    if (info.iso) rows.push([t('shot.iso'), String(info.iso)])
    if (info.focal) rows.push([t('shot.focal'), `${n(info.focal, 0)} mm` + (info.focal35 && Math.abs(info.focal35 - info.focal) > 1 ? ` (${t('shot.equiv', { mm: info.focal35 })})` : '')])
  }
  const hasPlace = info?.lat !== undefined && info?.lon !== undefined

  return (
    <details className="parts shot-info" open={open} onToggle={(e) => { if (e.currentTarget.open !== open) setOpen(e.currentTarget.open) }}>
      <summary>{t('shot.title')}</summary>
      {open && info === undefined && <div className="small shot-wait">…</div>}
      {open && info !== undefined && !rows.length && !hasPlace && <div className="small">{t('shot.none')}</div>}
      {rows.map(([k, v]) => <div key={k} className="kv"><span>{k}</span><span>{v}</span></div>)}
      {hasPlace && (
        <div className="kv">
          <span>{t('shot.place')}</span>
          <a href={`https://www.google.com/maps/search/?api=1&query=${info!.lat!.toFixed(6)},${info!.lon!.toFixed(6)}`} target="_blank" rel="noopener noreferrer">
            {t('shot.map')}
          </a>
        </div>
      )}
      {hasPlace && <div className="small">{t('shot.mapNote')}</div>}
      {open && info !== undefined && !hasPlace && ANDROID && <div className="small">{t('shot.noPlaceAndroid')}</div>}
    </details>
  )
}
