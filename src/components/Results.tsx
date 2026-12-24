import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Photo } from '../analysis/types'
import type { Override, Result } from '../selection/select'
import type { SortOrder } from '../App'
import { IconCheck, IconClose, IconFullscreen, IconMarkMany } from './Icons'
import { reasonKeys, reasonText } from './reason'
import { Cards } from './Cards'
import { gridLayout, groupLayout } from './cardLayout'
import { Thumb } from './Thumb'
import { prepare } from './fullImages'
import { HOLD_MS, HOLD_PX, markRange, toggleMark } from './marking'
import { similarGroups, viewBase, viewList } from './viewList'

export type View = 'selected' | 'groups' | 'rest' | 'all'
const VIEWS: View[] = ['selected', 'groups', 'rest', 'all']
const NONE: Photo[] = []

interface Props {
  photos: Photo[]
  result: Result
  /** `result` still comes from the settings before: a spinner shows until the new one is there. */
  updating: boolean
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
  /** The photos marked to be added or taken out together; null while the user marks none. */
  marks: ReadonlySet<number> | null
  onMarks(marks: ReadonlySet<number> | null): void
  /** Puts the marked photos into the album (`add`) or takes them out; `byKey` when done with the keyboard. */
  onMove(photos: Photo[], add: boolean, byKey: boolean): void
}

export function Results({ photos, result, updating, overrides, view, onView, sort, onSort, onOpen, onToggle, onClearOverrides, cause, onCause, onShow, marks, onMarks, onMove }: Props) {
  const { t } = useTranslation()
  // Sorting thousands of photos takes time: only when the result changed, which it does whenever the photos did.
  // Not when only something else on the page did, such as a note that comes or goes.
  const okCount = result.ratings.size
  const groups = useMemo(() => similarGroups(result), [result])
  const flat = useMemo(() => groups.flat(), [groups])
  const base = useMemo(() => (view === 'groups' ? NONE : viewBase(photos, result, view)), [photos, result, view])
  const list = useMemo(() => (view === 'groups' ? flat : viewList(photos, result, { view, sort, cause })), [photos, result, view, sort, cause, flat])
  /** How many photos each reason left out, largest first. */
  const causes = useMemo(() => {
    const counts = new Map<string, number>()
    if (view === 'rest') for (const p of base) for (const k of reasonKeys(result.ratings.get(p.id)?.reason)) counts.set(k, (counts.get(k) ?? 0) + 1)
    return [...counts].sort((a, b) => Number(b[0] === 'views.flagged') - Number(a[0] === 'views.flagged') || b[1] - a[1])
  }, [base, result, view])
  const keys = useMemo(() => (view === 'groups' ? groups.map((g) => g[0].id) : list.map((p) => p.id)), [view, groups, list])
  const layout = useCallback(
    (width: number, narrow: boolean) => (view === 'groups' ? groupLayout(groups.map((g) => g.length), width, narrow) : gridLayout(keys.length, width, narrow)),
    [view, groups, keys],
  )
  const find = useCallback((id: number) => (view === 'groups' ? groups.findIndex((g) => g.some((p) => p.id === id)) : keys.indexOf(id)), [view, groups, keys])
  const box = useRef<HTMLDivElement>(null)
  // A photo whose tick was just used can leave this view, and the focus with it: the photo now in its place takes over.
  const ticked = useRef<{ id: number; index: number; byKey: boolean } | null>(null)
  useLayoutEffect(() => {
    const last = ticked.current
    ticked.current = null
    if (!last || !box.current || document.activeElement !== document.body || box.current.querySelector(`[data-photo="${last.id}"]`)) return
    const next = box.current.querySelector<HTMLElement>(`[data-index="${Math.min(last.index, list.length - 1)}"] .tick`) ?? box.current.querySelector<HTMLElement>('[aria-selected="true"]')
    next?.focus({ preventScroll: !last.byKey })
  })
  // Marking works where one action fits every photo: in the album and among the photos left out.
  const canMark = view === 'selected' || view === 'rest'
  const marking = canMark && marks !== null
  // A photo that left this view meanwhile, as the analysis goes on, no longer counts.
  const marked = useMemo(() => (marking ? base.filter((p) => marks.has(p.id)) : NONE), [marking, marks, base])
  /** The photo marked or unmarked last: Shift+click marks from here. */
  const anchor = useRef<number | null>(null)
  const mark = (id: number, range = false) => {
    const now = marks ?? new Set<number>()
    onMarks(range ? markRange(now, keys, marking ? anchor.current : null, id) : toggleMark(now, id))
    anchor.current = id
  }
  // A finger that rests on a photo starts marking. The click that follows when it lifts must not do anything more.
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null)
  const held = useRef(false)
  const letGo = () => { if (hold.current) clearTimeout(hold.current.timer); hold.current = null }
  useEffect(() => letGo, [])
  const holdProps = (id: number) => canMark && {
    onPointerDown: (e: PointerEvent) => {
      letGo()
      held.current = false
      if (e.pointerType === 'mouse' || !e.isPrimary) return
      hold.current = { x: e.clientX, y: e.clientY, timer: setTimeout(() => { held.current = true; if (!marks?.has(id)) mark(id) }, HOLD_MS) }
    },
    onPointerMove: (e: PointerEvent) => { const h = hold.current; if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > HOLD_PX) letGo() },
    onPointerUp: letGo,
    onPointerCancel: letGo,
    onPointerLeave: letGo,
    // The menu for the picture, which Android opens for a resting finger.
    onContextMenu: (e: MouseEvent) => { if (hold.current || held.current) e.preventDefault() },
    onClickCapture: (e: MouseEvent) => { if (held.current) { held.current = false; e.preventDefault(); e.stopPropagation() } },
    // Shift+click would select the text of the page.
    onMouseDown: (e: MouseEvent) => { if (e.shiftKey) e.preventDefault() },
  }
  const focusTab = () => box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
  // Every count gets room for as many digits as the number of photos, so the tabs do not move while they count.
  const digits = String(photos.length).length
  const counts: Record<View, number> = {
    selected: result.selected.size,
    groups: groups.length,
    rest: okCount - result.selected.size,
    all: okCount,
  }

  const card = (p: Photo, list: Photo[], i: number, style?: CSSProperties) => {
    const r = result.ratings.get(p.id)
    const inAlbum = result.selected.has(p.id)
    const o = overrides.get(p.id)
    const name = p.file?.name ?? p.name
    const score = Math.round((r?.total ?? 0) * 100)
    const pin = o && t(o === 'out' ? 'views.pinOut' : 'views.pinIn')
    const isMarked = marking && marks.has(p.id)
    const why = reasonText(t, r?.reason)
    return (
      <div key={p.id} data-key={p.id} data-photo={p.id} data-index={i} style={style} className={'photo' + (inAlbum ? ' in' : ' out') + (marking ? ' marking' : '') + (isMarked ? ' marked' : '')} {...holdProps(p.id)}>
        <button
          type="button" className="open" onClick={(e) => { if (marking || (canMark && e.shiftKey)) mark(p.id, e.shiftKey); else onOpen(list, i) }} aria-label={[t('views.open', { name }), `${t('views.byScore')} ${score}`, pin, why].filter(Boolean).join(', ')}
          onPointerEnter={(e) => void prepare(p, e.pointerType === 'mouse' ? 80 : 0)} onFocus={() => void prepare(p)}
        >
          <Thumb photo={p} index={i} />
          <span className="score">{score}</span>
          {pin && <span className="pin">{pin}</span>}
          {why && <span className="meta">{why}</span>}
        </button>
        <button
          type="button" className="tick" aria-pressed={marking ? isMarked : inAlbum}
          // The click of a key has no click count.
          onClick={(e) => { if (marking || (canMark && e.shiftKey)) { mark(p.id, e.shiftKey); return } const byKey = e.detail === 0; ticked.current = { id: p.id, index: i, byKey }; onToggle(p, byKey) }}
          // The pressed state tells whether the photo is in the album, so the label stays the same.
          aria-label={`${t(marking ? 'views.mark' : 'viewer.inAlbum')}: ${name}`} title={marking ? t('views.mark') : inAlbum ? t('viewer.remove') : t('viewer.add')}
        >
          <IconCheck />
        </button>
      </div>
    )
  }

  let body
  if (view === 'groups') {
    const starts: number[] = []
    groups.reduce((n, g) => { starts.push(n); return n + g.length }, 0)
    body = groups.length
      ? <Cards key="groups" keys={keys} layout={layout} find={find} item={(gi, style) => {
        const g = groups[gi]
        return (
          <section key={g[0].id} data-key={g[0].id} className="group" style={style}>
            <h3>{t('views.groupTitle', { count: g.length })}</h3>
            <div className="grid small">{g.map((p, i) => card(p, flat, starts[gi] + i))}</div>
          </section>
        )
      }} />
      : <div className="empty">{t('views.noGroups')}</div>
  } else {
    let summary = null
    if (view === 'rest' && base.length) {
      // A tap on a reason shows only those photos.
      const active = causes.some(([k]) => k === cause) ? cause : ''
      summary = (
        <div className="causes" role="group" aria-label={t('views.causes')}>
          <button type="button" aria-pressed={!active} onClick={() => onCause('')}>{t('views.allCauses')} <b>{base.length}</b></button>
          {causes.map(([k, n]) => (
            <button key={k} type="button" aria-pressed={active === k} onClick={() => onCause(active === k ? '' : k)}>
              {t(k)} <b>{n}</b>
            </button>
          ))}
        </div>
      )
    }
    body = (
      <>
        {summary}
        {list.length
          ? <Cards key={`${view} ${sort} ${cause}`} keys={keys} layout={layout} find={find} item={(i, style) => card(list[i], list, i, style)} />
          : <div className="empty">{photos.length && !okCount ? t('views.analysing') : t('views.empty')}</div>}
      </>
    )
  }

  return (
    <div ref={box} aria-busy={updating}>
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
            focusTab()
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
        {canMark && (
          <button type="button" className="mark" aria-pressed={marking} aria-label={t('views.markMany')} title={t('views.markMany')} disabled={!base.length && !marking} onClick={() => { anchor.current = null; onMarks(marking ? null : new Set()) }}>
            <IconMarkMany /><span>{t('views.markMany')}</span>
          </button>
        )}
        <button type="button" className="show" disabled={!result.selected.size} onClick={onShow}><IconFullscreen />{t('views.show')}</button>
      </div>
      {/* Always there and without height: it lies over the photos, in the middle of the window, and moves nothing. */}
      <div className="updating-place" role="status">
        {updating && <div className="updating"><span className="spinner" aria-hidden="true" />{t('views.updating')}</div>}
      </div>
      {body}
      {marking && (
        <div className="markbar" role="group" aria-label={t('views.markMany')}>
          <button type="button" className="end" aria-label={t('views.markEnd')} title={t('views.markEnd')} onClick={() => { focusTab(); onMarks(null) }}><IconClose /></button>
          <span role="status">{t('views.marked', { count: marked.length })}</span>
          <button type="button" className="primary" disabled={!marked.length} onClick={(e) => { focusTab(); onMove(marked, view === 'rest', e.detail === 0) }}>
            {t(view === 'rest' ? 'views.addMarked' : 'viewer.remove')}
          </button>
        </div>
      )}
    </div>
  )
}
