import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { hasResult, type Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import type { SortOrder } from '../App'
import { IconCheck, IconFullscreen } from './Icons'
import { reasonKeys, reasonText } from './reason'
import { Thumb } from './Thumb'
import { prepare } from './fullImages'
import { similarGroups, viewBase, viewList } from './viewList'

export type View = 'selected' | 'groups' | 'rest' | 'all'
const VIEWS: View[] = ['selected', 'groups', 'rest', 'all']

interface Props {
  photos: Photo[]
  result: Result
  overrides: Map<number, Override>
  view: View
  onView(v: View): void
  sort: SortOrder
  onSort(s: SortOrder): void
  onOpen(list: Photo[], index: number): void
  /** Puts a photo into the album or takes it out; `byKey` when done with the keyboard. */
  onToggle(p: Photo, byKey: boolean): void
  /** Lets the selection decide again for every photo changed by hand. */
  onClearOverrides(): void
  /** Reason filter in the left-out view (a key from `reasonKeys`), or '' for all. */
  cause: string
  onCause(cause: string): void
  /** Shows the album to other people, full screen. */
  onShow(): void
}

export function Results({ photos, result, overrides, view, onView, sort, onSort, onOpen, onToggle, onClearOverrides, cause, onCause, onShow }: Props) {
  const { t } = useTranslation()
  const ok = photos.filter(hasResult)
  const box = useRef<HTMLDivElement>(null)
  // A photo whose tick was just used can leave this view, and the focus with it: the photo now in its place takes over.
  const ticked = useRef<{ id: number; index: number; byKey: boolean } | null>(null)
  useLayoutEffect(() => {
    const last = ticked.current
    ticked.current = null
    if (!last || !box.current || document.activeElement !== document.body || box.current.querySelector(`[data-photo="${last.id}"]`)) return
    const ticks = box.current.querySelectorAll<HTMLElement>('.photo .tick')
    const next = ticks[Math.min(last.index, ticks.length - 1)] ?? box.current.querySelector<HTMLElement>('[aria-selected="true"]')
    next?.focus({ preventScroll: !last.byKey })
  })
  // Every count gets room for as many digits as the number of photos, so the tabs do not move while they count.
  const digits = String(photos.length).length
  const counts: Record<View, number> = {
    selected: result.selected.size,
    groups: result.groups.filter((g) => g.length > 1).length,
    rest: ok.length - result.selected.size,
    all: ok.length,
  }

  const card = (p: Photo, list: Photo[], i: number) => {
    const r = result.ratings.get(p.id)
    const inAlbum = result.selected.has(p.id)
    const o = overrides.get(p.id)
    const name = p.file?.name ?? p.name
    const score = Math.round((r?.total ?? 0) * 100)
    const pin = o && t(o === 'in' ? 'views.pinIn' : 'views.pinOut')
    const why = reasonText(t, r?.reason)
    return (
      <div key={p.id} data-photo={p.id} className={'photo' + (inAlbum ? ' in' : ' out')}>
        <button
          type="button" className="open" onClick={() => onOpen(list, i)} aria-label={[t('views.open', { name }), `${t('views.byScore')} ${score}`, pin, why].filter(Boolean).join(', ')}
          onPointerEnter={(e) => void prepare(p, e.pointerType === 'mouse' ? 80 : 0)} onFocus={() => void prepare(p)}
        >
          <Thumb photo={p} index={i} />
          <span className="score">{score}</span>
          {pin && <span className="pin">{pin}</span>}
          {why && <span className="meta">{why}</span>}
        </button>
        <button
          type="button" className="tick" aria-pressed={inAlbum}
          // The click of a key has no click count.
          onClick={(e) => { const byKey = e.detail === 0; ticked.current = { id: p.id, index: i, byKey }; onToggle(p, byKey) }}
          // The pressed state tells whether the photo is in the album, so the label stays the same.
          aria-label={`${t('viewer.inAlbum')}: ${name}`} title={inAlbum ? t('viewer.remove') : t('viewer.add')}
        >
          <IconCheck />
        </button>
      </div>
    )
  }

  let body
  if (view === 'groups') {
    const groups = similarGroups(result)
    const flat = groups.flat()
    const starts: number[] = []
    groups.reduce((n, g) => { starts.push(n); return n + g.length }, 0)
    body = groups.length
      ? <div className="group-list">{groups.map((g, gi) => {
        const start = starts[gi]
        return (
          <section key={g[0].id} className="group" style={{ '--n': g.length } as CSSProperties}>
            <h3>{t('views.groupTitle', { count: g.length })}</h3>
            <div className="grid small">{g.map((p, i) => card(p, flat, start + i))}</div>
          </section>
        )
      })}</div>
      : <div className="empty">{t('views.noGroups')}</div>
  } else {
    const base = viewBase(photos, result, view)
    let summary = null
    if (view === 'rest' && base.length) {
      // How many photos each reason left out, largest first; a tap shows only those photos.
      const counts = new Map<string, number>()
      for (const p of base) for (const k of reasonKeys(result.ratings.get(p.id)?.reason)) counts.set(k, (counts.get(k) ?? 0) + 1)
      const active = counts.has(cause) ? cause : ''
      summary = (
        <div className="causes" role="group" aria-label={t('views.causes')}>
          <button type="button" aria-pressed={!active} onClick={() => onCause('')}>{t('views.allCauses')} <b>{base.length}</b></button>
          {[...counts].sort((a, b) => Number(b[0] === 'views.flagged') - Number(a[0] === 'views.flagged') || b[1] - a[1]).map(([k, n]) => (
            <button key={k} type="button" aria-pressed={active === k} onClick={() => onCause(active === k ? '' : k)}>
              {t(k)} <b>{n}</b>
            </button>
          ))}
        </div>
      )
    }
    const list = viewList(photos, result, { view, sort, cause })
    body = (
      <>
        {summary}
        {list.length
          ? <div className="grid">{list.map((p, i) => card(p, list, i))}</div>
          : <div className="empty">{photos.length && !ok.length ? t('views.analysing') : t('views.empty')}</div>}
      </>
    )
  }

  return (
    <div ref={box}>
      <div className="tabs" role="tablist" id="views">
        {VIEWS.map((v) => (
          <button key={v} type="button" role="tab" className={v} aria-selected={view === v} onClick={() => onView(v)}>
            {t(`views.${v}`)} <span className="count" style={{ minWidth: digits + 'ch' }}>{counts[v]}</span>
          </button>
        ))}
      </div>
      {overrides.size > 0 && (
        <div className="manual" role="status">
          <span>{t('views.manual', { count: overrides.size })}</span>
          <button type="button" onClick={() => {
            // This line goes away now.
            box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
            onClearOverrides()
          }}>{t('export.clear')}</button>
        </div>
      )}
      <div className="toolbar">
        <div className="sort" role="radiogroup" aria-label={t('views.sort')}>
          {(['time', 'score'] as const).map((s) => (
            <label key={s} className={sort === s ? 'on' : ''}>
              <input type="radio" name="sort" value={s} checked={sort === s} onChange={() => onSort(s)} />
              {t(s === 'time' ? 'views.byTime' : 'views.byScore')}
            </label>
          ))}
        </div>
        <button type="button" className="show" disabled={!result.selected.size} onClick={onShow}><IconFullscreen />{t('views.show')}</button>
      </div>
      {body}
    </div>
  )
}
