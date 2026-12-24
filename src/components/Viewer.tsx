import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isTouch, useWide } from './media'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import { reasonText } from './reason'
import { ZoomImage } from './ZoomImage'
import { EdgeArrow } from './EdgeArrow'
import { SimilarStrip } from './SimilarStrip'
import { ShotDetails } from './ShotDetails'
import { useStored } from '../settings'
import { isLang, LOCALE } from '../languages'
import { fullImageUrl, preload, readyImageUrl, screenImageUrl } from './fullImages'
import { startViewing } from '../priority'
import { Hint } from './Hint'
import { neighbour } from './viewing'
import { pastEndText } from './easterEggs'
import { hintSeen, hintShown, useHint } from '../hints'
import { IconArrowLeft, IconArrowRight, IconClose, IconFullscreen, IconFullscreenEnd } from './Icons'
import { useThumbUrl, warmThumbs } from '../thumbs'
import { openPhoto } from '../photoFile'

interface Props {
  list: Photo[]
  index: number
  result: Result
  overrides: Map<number, Override>
  onIndex(i: number): void
  onClose(): void
  onToggle(p: Photo): void
  onAutomatic(p: Photo): void
  /** Shows a similar photo of this one; paging then goes on in the same list. */
  onSimilar(p: Photo): void
  /** Shows the album to other people: only the photos, full screen. The end of full screen closes it. */
  show?: boolean
  /** The note on a new version; it takes the place of the hint. */
  note?: ReactNode
}

export function Viewer({ list, index, result, overrides, onIndex, onClose, onToggle, onAutomatic, onSimilar, show = false, note }: Props) {
  const { t, i18n } = useTranslation()
  const p = list[index]
  // The screen copy shows; the original only once the user zooms in.
  const [shown, setShown] = useState<{ file: File; url: string } | null>(null)
  // A photo shown from storage opens its file now; its thumbnail shows until then.
  useEffect(() => {
    if (!p) return
    let live = true
    void openPhoto(p).then(async (f) => {
      const url = f && await screenImageUrl(f)
      if (live && f && url) setShown({ file: f, url })
    })
    return () => { live = false }
  }, [p, p?.file, p?.source])
  const file = p?.file
  // A copy made ahead shows from the first render on.
  const url = file ? readyImageUrl(file) ?? (shown?.file === file ? shown.url : '') : ''
  const closeRef = useRef<HTMLButtonElement>(null)
  const wide = useWide()
  // Touch screens page by swipe, close by a swipe down and show the photo alone by tap: the row of buttons is not there. Small arrows and a
  // cross on the photo stay, for people who cannot swipe, use a screen reader or have no back button.
  const touch = isTouch()
  const small = useThumbUrl(list[index])
  useEffect(() => warmThumbs([list[index + 1], list[index - 1], list[index + 2]]), [list, index])
  // Open or closed as last time; at first open on wide screens.
  const [rating, setRating] = useStored<boolean | null>('ratingDetails', null, (v): v is boolean | null => v === null || typeof v === 'boolean')
  useEffect(() => { closeRef.current?.focus() }, [])
  // A button that goes away while it has the focus (↺, the hint, the controls of the album) must not take the focus
  // out of the viewer.
  useEffect(() => { if (document.activeElement === document.body) root.current?.focus({ preventScroll: true }) })
  // The analysis goes slower while the viewer is open.
  useEffect(() => startViewing(), [])
  const root = useRef<HTMLDivElement>(null)
  // Only the photo, on black. On all devices; the browser's full screen comes on top where it exists (not on the iPhone).
  const [alone, setImmersive] = useState(false)
  const immersive = alone || show
  // While the album is shown: the cross and the arrows. They go with the first swipe or arrow key; a tap or Tab brings them back.
  const [controls, setControls] = useState(true)
  // Tab brings them back too, with the focus on the cross.
  const byTab = useRef(false)
  useEffect(() => {
    if (controls && byTab.current) closeRef.current?.focus()
    byTab.current = false
  }, [controls])
  const [fullscreen, setFullscreen] = useState(false)
  // The hint on paging shows the first time there is more than one photo; paging or closing the viewer counts as seen.
  const hintId = show ? 'show' : 'viewer'
  const showHint = useHint(hintId) && (show || !alone) && list.length > 1 && !note
  useEffect(() => { if (showHint) hintShown(hintId) }, [showHint, hintId])
  const firstIndex = useRef(index)
  useEffect(() => { if (index !== firstIndex.current) hintSeen(hintId) }, [index, hintId])
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled
  // Escape that ends the browser's full screen can also reach the page; it must not close the viewer too.
  const fullscreenEnd = useRef(0)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    const el = root.current
    const change = () => {
      const on = !!el && document.fullscreenElement === el
      setFullscreen(on)
      if (on) setImmersive(true)
      else {
        setImmersive(false)
        fullscreenEnd.current = performance.now()
        // Escape, or the back gesture on Android: one step leads back to the overview.
        if (show) close.current()
      }
    }
    document.addEventListener('fullscreenchange', change)
    // The tap on "Show album" still counts as the user's permission. Without full screen (iPhone, after a reload) the photo
    // fills the page.
    if (show && el && document.fullscreenEnabled) void el.requestFullscreen().catch(() => {})
    return () => {
      document.removeEventListener('fullscreenchange', change)
      if (el && document.fullscreenElement === el) void document.exitFullscreen().catch(() => {})
    }
  }, [show])
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void root.current?.requestFullscreen().catch(() => setImmersive(true))
  }
  // On phones and tablets a tap also hides the system bars, where the browser can. On computers F and the button do.
  const tapPhoto = () => {
    if (show) setControls((v) => !v)
    else if (immersive) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => setImmersive(false))
      else setImmersive(false)
    } else if (canFullscreen && isTouch()) toggleFullscreen()
    else setImmersive(true)
  }
  // The bars of the system and of an installed app take the viewer's colour, black when the photo is alone.
  useEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')]
    const before = metas.map((m) => m.content)
    for (const m of metas) m.content = immersive ? '#000000' : '#12111a'
    return () => metas.forEach((m, i) => { m.content = before[i] })
  }, [immersive])
  // The similar photos: the strip beside the photo shows them.
  const group = result.groups.find((g) => g.length > 1 && g.some((x) => x.id === p?.id))
  // Paging direction and speed, for loading ahead.
  const pace = useRef({ index, at: 0, dir: 1 as 1 | -1, fast: false })
  useEffect(() => {
    const now = performance.now(), last = pace.current
    if (index !== last.index) pace.current = { index, at: now, dir: index > last.index ? 1 : -1, fast: now - last.at < 700 }
    const { dir, fast } = pace.current
    // The shown photo loads first, then its neighbours and all similar photos; the analysis waits meanwhile.
    void preload(list, index, dir, fast, show ? undefined : group)
    // After a reload the photo shows before its place in the folder is known: load again then.
  }, [list, index, p?.source, group, show])
  const prev = () => { if (index > 0) onIndex(index - 1) }
  // A step past the last photo says so for a moment. Gone at once when the photo changes or the analysis adds more.
  // Further steps on the same photo get other answers.
  const [pastEnd, setPastEnd] = useState<{ id: number; step: number } | null>(null)
  const steps = useRef(0)
  useEffect(() => { steps.current = 0 }, [index])
  useEffect(() => {
    if (!pastEnd) return
    const h = setTimeout(() => setPastEnd(null), 2500)
    return () => clearTimeout(h)
  }, [pastEnd])
  const atEnd = index >= list.length - 1
  /** `held`: the key is held down, which is one step only. */
  const next = (held = false) => {
    if (!atEnd) { onIndex(index + 1); return }
    if (!held || !steps.current) steps.current++
    if (p) setPastEnd({ id: p.id, step: steps.current })
  }
  const similar = (dir: -1 | 1) => { const to = group && neighbour(group, p, dir); if (to) onSimilar(to) }
  const page = (dir: -1 | 1) => (dir < 0 ? prev() : next())
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (performance.now() - fullscreenEnd.current < 500) return
        if (alone && !show) setImmersive(false)
        else onClose()
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) {
        if (canFullscreen) toggleFullscreen()
        else if (!show) setImmersive((v) => !v)
      }
      else if (e.key === 'Tab' && show && !controls) { e.preventDefault(); byTab.current = true; setControls(true) }
      // Left and right go on past the group, up and down stay in it.
      else if (group && !show && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        e.preventDefault()
        similar(e.key === 'ArrowUp' ? -1 : 1)
      }
      else if (e.key === 'ArrowLeft') { setControls(false); prev() }
      else if (e.key === 'ArrowRight') { setControls(false); next(e.repeat) }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })

  if (!p) return null
  const r = result.ratings.get(p.id)
  const inAlbum = result.selected.has(p.id)
  const pct = (x: number) => Math.round(x * 100)
  const when = p.hasExifTime ? new Date(p.time).toLocaleString(isLang(i18n.language) ? LOCALE[i18n.language] : undefined) : t('viewer.noTime')
  const why = reasonText(t, r?.reason)

  const name = file?.name ?? p.name
  // Said when the photo changes, as paging leaves the focus where it is.
  const announce = [t('viewer.position', { n: index + 1, all: list.length }), name, when, !show && (inAlbum ? t('viewer.inAlbum') : t('viewer.notInAlbum')), !show && why, !show && group && `${t('viewer.similar')}: ${t('viewer.similarPosition', { n: group.indexOf(p) + 1, all: group.length })}`].filter(Boolean).join(', ')
  const edges = show ? controls : touch && !immersive

  // The page behind shows through while the photo is pulled down (see --pull in index.css). Set on the element, so the
  // viewer does not render again for each move of the finger.
  const pull = (k: number | null) => {
    root.current?.toggleAttribute('data-pulling', k !== null)
    root.current?.style.setProperty('--pull', String(k ?? 0))
  }

  return (
    <div ref={root} tabIndex={-1} className={['viewer', immersive && 'immersive', touch && 'touch'].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-label={t(show ? 'views.show' : 'viewer.label')}>
      <p className="sr-only" role="status">{announce}</p>
      {/* Alone on black, the space beside the photo shows the photo itself, blurred and dark, instead of black bars. */}
      {immersive && small && <div className="backdrop" aria-hidden="true" style={{ backgroundImage: `url(${JSON.stringify(small)})` }} />}
      {p && (
        <ZoomImage
          key={p.id} alt={`${name}, ${when}`} src={url} full={file && fullImageUrl(file)} placeholder={small} ratio={p.width / p.height || 1.5} onSwipe={(dir) => { setControls(false); page(dir) }}
          onPull={pull} onPullClose={onClose}
          // A tap on the photo shows it alone; any tap brings the buttons back; a tap beside the photo closes.
          onTap={(onPhoto) => (immersive || onPhoto ? tapPhoto() : onClose())}
        />
      )}
      {edges && (
        <button type="button" className="edge cross" ref={closeRef} aria-label={t('viewer.close')} onClick={onClose}><span><IconClose /></span></button>
      )}
      {edges && list.length > 1 && (
        <>
          <EdgeArrow dir={-1} label={t('viewer.prev')} disabled={index === 0} onPage={page} onClose={onClose} />
          <EdgeArrow dir={1} label={t('viewer.next')} disabled={index >= list.length - 1} onPage={page} onClose={onClose} />
        </>
      )}
      {/* Always there, so that screen readers announce the text. At the top, clear of the hint and the note at the bottom. */}
      <div className="past-end" role="status">{atEnd && pastEnd?.id === p.id && <span className="tip">{t(pastEndText(pastEnd.step))}</span>}</div>
      {note}
      {showHint && <Hint id={hintId} className="on-photo" text={t(`hint.${hintId}${touch ? 'Touch' : 'Keys'}`)} />}
      <div className="side">
        {/* Buttons first, in rows of fixed height, so they stay in place from photo to photo. */}
        {!touch && (
          <div className="nav">
            <button type="button" aria-label={t('viewer.prev')} disabled={index === 0} onClick={prev}><IconArrowLeft /></button>
            <button type="button" aria-label={t('viewer.next')} disabled={index >= list.length - 1} onClick={() => next()}><IconArrowRight /></button>
            {canFullscreen && (
              <button
                type="button" className="full" aria-keyshortcuts="F" onClick={toggleFullscreen}
                aria-label={t(fullscreen ? 'viewer.fullscreenEnd' : 'viewer.fullscreen')} title={t(fullscreen ? 'viewer.fullscreenEnd' : 'viewer.fullscreen') + ' (F)'}
              >{fullscreen ? <IconFullscreenEnd /> : <IconFullscreen />}</button>
            )}
            <button type="button" ref={edges ? undefined : closeRef} onClick={onClose}>{t('viewer.close')}</button>
          </div>
        )}
        {/* The main button spans the row like the buttons above; ↺ takes its place at the end only when the user decided. */}
        <div className="act">
          <button type="button" className="primary" onClick={() => onToggle(p)}>{inAlbum ? t('viewer.remove') : t('viewer.add')}</button>
          {overrides.has(p.id) && (
            <button type="button" className="auto" aria-label={t('viewer.auto')} title={t('viewer.auto')} onClick={() => onAutomatic(p)}>↺</button>
          )}
        </div>
        {/* Above the texts, whose number of lines changes: the strip stays in place while the user goes through it. */}
        {group && <SimilarStrip group={group} photo={p} selected={result.selected} onSimilar={onSimilar} />}
        <div>
          <div className="file" title={file?.name ?? p.name}>{file?.name ?? p.name}</div>
          <div className="small">{p.width} × {p.height} px · {when}</div>
        </div>
        <div>{inAlbum ? t('viewer.inAlbum') : t('viewer.notInAlbum')}{why && `: ${why}`}</div>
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
