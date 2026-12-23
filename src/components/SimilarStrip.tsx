import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../analysis/types'
import { useThumbUrl } from '../thumbs'
import { IconChevronLeft, IconChevronRight } from './Icons'
import { useSlippedTap } from './slippedTap'

interface Props {
  group: Photo[]
  photo: Photo
  selected: Set<number>
  onSimilar(p: Photo): void
}

function SmallThumb({ photo }: { photo: Photo }) {
  const url = useThumbUrl(photo)
  return url ? <img src={url} alt="" /> : null
}

/** The photos of the open photo's group: which one is open, of how many, and its neighbours on both sides. */
export function SimilarStrip({ group, photo, selected, onSimilar }: Props) {
  const { t } = useTranslation()
  const slippedTap = useSlippedTap()
  const strip = useRef<HTMLDivElement>(null)
  const at = group.findIndex((g) => g.id === photo.id)
  const all = group.length

  // The strip fades out on a side where more photos follow.
  const fade = () => {
    const el = strip.current
    if (!el) return
    el.toggleAttribute('data-before', el.scrollLeft > 4)
    el.toggleAttribute('data-after', el.scrollLeft < el.scrollWidth - el.clientWidth - 4)
  }
  // The open photo stands in the middle, so its neighbours show. Again when the strip gets another width (a turned
  // phone, back from full screen), but not on other renders: the user may have scrolled.
  useEffect(() => {
    const el = strip.current
    if (!el) return
    const centre = () => {
      const open = el.querySelector<HTMLElement>('[aria-current]')
      if (open) el.scrollLeft = open.offsetLeft - (el.clientWidth - open.offsetWidth) / 2
      fade()
    }
    centre()
    const watch = new ResizeObserver(centre)
    watch.observe(el)
    return () => watch.disconnect()
  }, [photo.id, at, all])

  const step = (dir: -1 | 1) => {
    const label = t(dir < 0 ? 'viewer.prevSimilar' : 'viewer.nextSimilar'), key = dir < 0 ? '↑' : '↓'
    const to = group[at + dir]
    return (
      <button
        type="button" className="step" aria-label={label} title={`${label} (${key})`} aria-keyshortcuts={dir < 0 ? 'ArrowUp' : 'ArrowDown'}
        disabled={!to} onClick={() => onSimilar(to)}
      >{dir < 0 ? <IconChevronLeft /> : <IconChevronRight />}</button>
    )
  }

  return (
    <div className="similar">
      <div className="head">
        <span className="small">{t('viewer.similar')}</span>
        {step(-1)}
        {/* The widest text keeps the place, so the arrows do not move from photo to photo. */}
        <span className="count">
          <span className="widest" aria-hidden="true">{t('viewer.similarPosition', { n: all, all })}</span>
          <span>{t('viewer.similarPosition', { n: at + 1, all })}</span>
        </span>
        {step(1)}
      </div>
      <div className="strip" ref={strip} onScroll={fade}>
        {group.map((g) => (
          <button
            key={g.id} type="button" aria-current={g.id === photo.id || undefined}
            aria-label={`${t('views.open', { name: g.name })}, ${selected.has(g.id) ? t('viewer.inAlbum') : t('viewer.notInAlbum')}`} onClick={() => onSimilar(g)}
            {...slippedTap(() => onSimilar(g))}
          >
            <SmallThumb photo={g} />
            {selected.has(g.id) && <span className="tick" aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
